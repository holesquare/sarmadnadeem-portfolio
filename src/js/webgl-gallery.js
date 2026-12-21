/**
 * Optimized OGL WebGL Editorial Gallery (inspired by tarasyareha.com)
 * - Desktop-only (> 900px, fine pointer): mobile uses native GPU-composited <img> for zero lag
 * - Reuses DOM <img> directly (ZERO duplicate network downloads!)
 * - Caches layout rects on resize (ZERO getBoundingClientRect() inside rAF!)
 * - Auto-pauses rAF when off-screen or idle (ZERO wasted GPU/battery!)
 */
import { Renderer, Camera, Transform, Plane, Program, Mesh, Texture } from 'ogl';

const vertexShader = /* glsl */ `
  precision highp float;

  attribute vec3 position;
  attribute vec2 uv;

  uniform mat4 modelViewMatrix;
  uniform mat4 projectionMatrix;
  uniform vec2 uViewportSizes;
  uniform float uStrength;

  varying vec2 vUv;

  void main() {
    vec4 newPosition = modelViewMatrix * vec4(position, 1.0);
    float wave = sin(newPosition.y / uViewportSizes.y * 3.14159265 + 1.5707963);
    newPosition.z += wave * -abs(uStrength) * 0.22;
    newPosition.y += wave * uStrength * 0.08;
    vUv = uv;
    gl_Position = projectionMatrix * newPosition;
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D tMap;
  uniform vec2 uImageSizes;
  uniform vec2 uPlaneSizes;
  uniform float uAlpha;
  uniform float uHover;

  varying vec2 vUv;

  void main() {
    vec2 ratio = vec2(
      min((uPlaneSizes.x / uPlaneSizes.y) / (uImageSizes.x / uImageSizes.y), 1.0),
      min((uPlaneSizes.y / uPlaneSizes.x) / (uImageSizes.y / uImageSizes.x), 1.0)
    );

    vec2 uv = vec2(
      vUv.x * ratio.x + (1.0 - ratio.x) * 0.5,
      vUv.y * ratio.y + (1.0 - ratio.y) * 0.5
    );

    uv = (uv - 0.5) / (1.0 + uHover * 0.035) + 0.5;

    vec4 color = texture2D(tMap, uv);
    gl_FragColor = vec4(color.rgb, uAlpha);
  }
`;

export function createWebGLGallery() {
  const noop = { setVelocity() {}, onScroll() {}, resize() {}, destroy() {} };

  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouchOrSmall =
    window.innerWidth <= 900 ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const figures = Array.from(document.querySelectorAll('[data-webgl-figure]'));

  if (prefersReduced || isTouchOrSmall || !figures.length) {
    return noop;
  }

  let renderer;
  try {
    renderer = new Renderer({
      alpha: true,
      antialias: true,
      dpr: Math.min(window.devicePixelRatio || 1, 1.5),
    });
  } catch {
    return noop;
  }

  const gl = renderer.gl;
  gl.canvas.classList.add('webgl-canvas');
  gl.canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(gl.canvas);

  const camera = new Camera(gl, { fov: 45 });
  camera.position.z = 5;

  const scene = new Transform();
  // 8x12 gives an identical smooth wave bend at 1/4 the triangle count
  const geometry = new Plane(gl, { widthSegments: 8, heightSegments: 12 });

  const screen = { width: window.innerWidth, height: window.innerHeight };
  const viewport = { width: 1, height: 1 };
  let galleryMinTop = Infinity;
  let galleryMaxBottom = 0;

  let targetStrength = 0;
  let currentStrength = 0;
  let scrollY = window.scrollY || 0;
  let rafId = 0;
  let running = false;

  const items = figures.map((figure) => {
    const imgEl = figure.querySelector('img');
    const texture = new Texture(gl, { generateMipmaps: false });
    const program = new Program(gl, {
      vertex: vertexShader,
      fragment: fragmentShader,
      transparent: true,
      uniforms: {
        tMap: { value: texture },
        uImageSizes: { value: [900, 1200] },
        uPlaneSizes: { value: [1, 1] },
        uViewportSizes: { value: [viewport.width, viewport.height] },
        uStrength: { value: 0 },
        uAlpha: { value: 0 },
        uHover: { value: 0 },
      },
    });

    const mesh = new Mesh(gl, { geometry, program });
    mesh.setParent(scene);

    const state = {
      figure,
      imgEl,
      mesh,
      program,
      loaded: false,
      targetHover: 0,
      bounds: { left: 0, top: 0, width: 1, height: 1 },
    };

    // Reuse the ALREADY-LOADED same-origin DOM <img> directly (zero duplicate fetch!)
    function bindTexture() {
      if (state.loaded || !imgEl.naturalWidth) return;
      texture.image = imgEl;
      program.uniforms.uImageSizes.value = [imgEl.naturalWidth, imgEl.naturalHeight];
      state.loaded = true;
      wake();
    }

    if (imgEl.complete && imgEl.naturalWidth > 0) {
      bindTexture();
    } else {
      imgEl.addEventListener('load', bindTexture, { once: true });
    }

    figure.addEventListener('pointerenter', () => {
      state.targetHover = 1;
      wake();
    });
    figure.addEventListener('pointerleave', () => {
      state.targetHover = 0;
      wake();
    });

    return state;
  });

  function measureBounds() {
    const sy = window.scrollY || 0;
    scrollY = sy;
    galleryMinTop = Infinity;
    galleryMaxBottom = 0;

    items.forEach((item) => {
      const r = item.figure.getBoundingClientRect();
      const docTop = r.top + sy;
      item.bounds = {
        left: r.left,
        top: docTop,
        width: r.width,
        height: r.height,
      };
      if (docTop < galleryMinTop) galleryMinTop = docTop;
      if (docTop + r.height > galleryMaxBottom) galleryMaxBottom = docTop + r.height;
    });
  }

  function updateViewport() {
    screen.width = window.innerWidth;
    screen.height = window.innerHeight;
    renderer.setSize(screen.width, screen.height);
    camera.perspective({ aspect: screen.width / screen.height });
    const fov = (camera.fov * Math.PI) / 180;
    viewport.height = 2 * Math.tan(fov / 2) * camera.position.z;
    viewport.width = viewport.height * camera.aspect;
    measureBounds();
    wake();
  }

  function syncPlanes() {
    let needsMoreFrames = Math.abs(currentStrength) > 0.002 || Math.abs(targetStrength) > 0.002;
    const anyGalleryInView =
      galleryMaxBottom - scrollY > -220 && galleryMinTop - scrollY < screen.height + 220;

    if (!anyGalleryInView) {
      gl.canvas.style.visibility = 'hidden';
      return false;
    }

    gl.canvas.style.visibility = 'visible';

    items.forEach((item) => {
      const b = item.bounds;
      const top = b.top - scrollY;
      const inView = top + b.height > -200 && top < screen.height + 200;

      const scaleX = (b.width / screen.width) * viewport.width;
      const scaleY = (b.height / screen.height) * viewport.height;
      item.mesh.scale.set(scaleX, scaleY, 1);

      const x = ((b.left + b.width * 0.5) / screen.width) * viewport.width - viewport.width * 0.5;
      const y = viewport.height * 0.5 - ((top + b.height * 0.5) / screen.height) * viewport.height;
      item.mesh.position.set(x, y, 0);

      item.program.uniforms.uPlaneSizes.value = [scaleX, scaleY];
      item.program.uniforms.uViewportSizes.value = [viewport.width, viewport.height];
      item.program.uniforms.uStrength.value = currentStrength;

      const targetAlpha = item.loaded && inView ? 1 : 0;
      const alphaDiff = targetAlpha - item.program.uniforms.uAlpha.value;
      if (Math.abs(alphaDiff) > 0.004) {
        item.program.uniforms.uAlpha.value += alphaDiff * 0.14;
        needsMoreFrames = true;
      } else {
        item.program.uniforms.uAlpha.value = targetAlpha;
      }

      const hoverDiff = item.targetHover - item.program.uniforms.uHover.value;
      if (Math.abs(hoverDiff) > 0.004) {
        item.program.uniforms.uHover.value += hoverDiff * 0.14;
        needsMoreFrames = true;
      } else {
        item.program.uniforms.uHover.value = item.targetHover;
      }
    });

    renderer.render({ scene, camera });
    return needsMoreFrames;
  }

  function tick() {
    currentStrength += (targetStrength - currentStrength) * 0.12;
    targetStrength *= 0.88;
    if (Math.abs(currentStrength) < 0.002) currentStrength = 0;
    if (Math.abs(targetStrength) < 0.002) targetStrength = 0;

    const keepGoing = syncPlanes();
    if (keepGoing) {
      rafId = requestAnimationFrame(tick);
    } else {
      running = false;
    }
  }

  function wake() {
    if (!running) {
      running = true;
      rafId = requestAnimationFrame(tick);
    }
  }

  // Mark HTML as WebGL-active only after context + planes initialized cleanly
  document.documentElement.classList.add('has-webgl');
  updateViewport();

  // Re-measure cleanly once fonts load or window resizes
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(measureBounds);
  }
  let resizeTimer = 0;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(updateViewport, 120);
  };
  const onNativeScroll = () => {
    scrollY = window.scrollY || 0;
    wake();
  };

  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('scroll', onNativeScroll, { passive: true });

  return {
    setVelocity(v) {
      targetStrength = Math.max(-2.0, Math.min(2.0, v * 0.042));
      scrollY = window.scrollY || 0;
      wake();
    },
    onScroll(sy) {
      scrollY = typeof sy === 'number' ? sy : window.scrollY || 0;
      wake();
    },
    resize: updateViewport,
    destroy() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onNativeScroll);
    },
  };
}
