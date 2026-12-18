# Sarmad Nadeem — Coded Editorial Portfolio (`sarmadnadeem.com`)

Awwwards-inspired editorial 1-page wedding post-production portfolio built with **HTML + Vite + OGL WebGL + Lenis Smooth Scroll + GSAP**, ready for zero-config deployment on **Vercel**.

---

## 1. Preview Locally Right Now (No Node Required)

Double-click **`preview.html`** in this folder to view and interact with the full design (staggered editorial gallery, fullscreen dark RAW/Edited lightbox, sticky-split Before & After sliders, category filters, USD/GBP/CAD currency switcher, FAQ accordion, and Free Test Edit form).

If you have Node.js (`v18+`) installed, run the full Vite + WebGL + Lenis dev server:
```bash
npm install
npm run dev
```

---

## 2. Deploy to Vercel (`sarmadnadeem.com`) in 3 Minutes

### Option A — Deploy via GitHub (Recommended)
1. Push this `sarmadnadeem-web` folder to a new GitHub repository.
2. Log in to [vercel.com](https://vercel.com) → **Add New Project** → import your repo.
3. Vercel automatically detects **Vite** (`vercel.json` is already configured) and deploys in ~30 seconds.
4. Go to **Project Settings → Domains** → add `sarmadnadeem.com` and `www.sarmadnadeem.com`, then update your DNS records at your domain registrar as instructed by Vercel.

### Option B — Deploy via Vercel CLI
```bash
npm install
npx vercel --prod
```

---

## 3. Enable Free Test Edit Email Delivery (`/api/test-edit`)

The Free Test Edit form posts to the included Vercel Serverless Function at `api/test-edit.js`.

1. Create a free account at [resend.com](https://resend.com) (3,000 emails/month free) and create an API key.
2. In Vercel → **Project Settings → Environment Variables**, add:
   - `RESEND_API_KEY` = your Resend API key
   - `RECIPIENT_EMAIL` = `hello@sarmadnadeem.com` (or your preferred inbox)
   - `FROM_EMAIL` = `Sarmad Nadeem Portfolio <onboarding@resend.dev>` (or your verified `sarmadnadeem.com` sender address once domain DNS is verified in Resend)
3. Redeploy once so the environment variables take effect.

---

## 4. Swapping In Your Real Before/After Photos

Replace any `-before.jpg` and `-after.jpg` pair inside `public/images/` using the exact same filename (or update paths in `index.html`):
- **Portrait gallery frames (`3:4`)**: export both `Before` (SOOC RAW) and `After` (Edited) at `900 × 1200` px JPEG, identical crop.
- **Landscape Before & After showcase (`3:2`)**: export both `Before` and `After` at `1350 × 900` px JPEG, identical crop.
