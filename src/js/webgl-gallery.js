/**
 * OGL WebGL Editorial Gallery (inspired by tarasyareha.com)
 * Mirrors DOM .gallery__figure elements onto a fixed full-viewport WebGL canvas
 * with custom GLSL scroll-velocity bend distortion, crisp object-cover UVs,
 * subtle hover zoom, and smooth viewport fade-in.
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
    // Subtle vertical wave/bend driven by Lenis scroll velocity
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
    // True CSS object-fit: cover UV calculation
    vec2 ratio = vec2(
      min((uPlaneSizes.x / uPlaneSizes.y) / (uImageSizes.x / uImageSizes.y), 1.0),
      min((uPlaneSizes.y / uPlaneSizes.x) / (uImageSizes.y / uImageSizes.x), 1.0)
    );

    vec2 uv = vec2(
      vUv.x * ratio.x + (1.0 - ratio.x) * 0.5,
      vUv.y * ratio.y + (1.0 - ratio.y) * 0.5
    );

    // Subtle editorial hover zoom (3.5%)
    uv = (uv - 0.5) / (1.0 + uHover * 0.035) + 0.5;

    vec4 color = texture2D(tMap, uv);
    gl_FragColor = vec4(color.rgb, uAlpha);
  }
`;

export function createWebGLGallery() {
  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const figures = Array.from(document.querySelectorAll('[data-webgl-figure]'));
  if (prefersReduced || !figures.length) {
    return { setVelocity() {}, resize() {} };
  }

  let renderer;
  try {
    renderer = new Renderer({
      alpha: true,
      antialias: true,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
    });
  } catch {
    return { setVelocity() {}, resize() {} };
  }

  const gl = renderer.gl;
  gl.canvas.classList.add('webgl-canvas');
  gl.canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(gl.canvas);

  const camera = new Camera(gl, { fov: 45 });
  camera.position.z = 5;

  const scene = new Transform();
  const geometry = new Plane(gl, { widthSegments: 16, heightSegments: 24 });

  const screen = { width: window.innerWidth, height: window.innerHeight };
  const viewport = { width: 1, height: 1 };

  function updateViewport() {
    screen.width = window.innerWidth;
    screen.height = window.innerHeight;
    renderer.setSize(screen.width, screen.height);
    camera.perspective({ aspect: screen.width / screen.height });
    const fov = (camera.fov * Math.PI) / 180;
    viewport.height = 2 * Math.tan(fov / 2) * camera.position.z;
    viewport.width = viewport.height * camera.aspect;
  }

  updateViewport();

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

    let targetHover = 0;
    let loaded = false;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = imgEl.currentSrc || imgEl.src;
    img.onload = () => {
      texture.image = img;
      program.uniforms.uImageSizes.value = [img.naturalWidth || 900, img.naturalHeight || 1200];
      loaded = true;
    };

    figure.addEventListener('pointerenter', () => {
      targetHover = 1;
    });
    figure.addEventListener('pointerleave', () => {
      targetHover = 0;
    });

    return {
      figure,
      mesh,
      program,
      get loaded() {
        return loaded;
      },
      get targetHover() {
        return targetHover;
      },
    };
  });

  // Mark HTML as WebGL-active only after context + planes initialized cleanly
  document.documentElement.classList.add('has-webgl');

  let targetStrength = 0;
  let currentStrength = 0;

  function syncPlanes() {
    items.forEach((item) => {
      const rect = item.figure.getBoundingClientRect();
      const inView = rect.bottom > -200 && rect.top < screen.height + 200;

      const scaleX = (rect.width / screen.width) * viewport.width;
      const scaleY = (rect.height / screen.height) * viewport.height;
      item.mesh.scale.set(scaleX, scaleY, 1);

      const x =
        ((rect.left + rect.width * 0.5) / screen.width) * viewport.width - viewport.width * 0.5;
      const y =
        viewport.height * 0.5 - ((rect.top + rect.height * 0.5) / screen.height) * viewport.height;
      item.mesh.position.set(x, y, 0);

      item.program.uniforms.uPlaneSizes.value = [scaleX, scaleY];
      item.program.uniforms.uViewportSizes.value = [viewport.width, viewport.height];
      item.program.uniforms.uStrength.value = currentStrength;

      // Smooth fade-in once loaded and in viewport
      const targetAlpha = item.loaded && inView ? 1 : 0;
      item.program.uniforms.uAlpha.value += (targetAlpha - item.program.uniforms.uAlpha.value) * 0.1;

      // Smooth hover zoom
      item.program.uniforms.uHover.value +=
        (item.targetHover - item.program.uniforms.uHover.value) * 0.12;
    });
  }

  let rafId = 0;
  function tick() {
    currentStrength += (targetStrength - currentStrength) * 0.1;
    targetStrength *= 0.9;
    syncPlanes();
    renderer.render({ scene, camera });
    rafId = requestAnimationFrame(tick);
  }
  rafId = requestAnimationFrame(tick);

  window.addEventListener('resize', updateViewport);

  return {
    setVelocity(v) {
      targetStrength = Math.max(-2.2, Math.min(2.2, v * 0.045));
    },
    resize: updateViewport,
    destroy() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updateViewport);
    },
  };
}
