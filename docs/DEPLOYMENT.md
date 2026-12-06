# Connectly Deployment Guide

Connectly supports three production deployment topologies:

- **Path A (Recommended for Free-Tier Testing): All-in-One Render Web Service (`render.yaml`)** + MongoDB Atlas M0 + LiveKit Cloud.  
  *Why this is best:* Express serves both the API (`/api/v1/*`), Socket.IO, and the built React SPA (`apps/web/dist`) on a **single HTTPS origin**. Authentication cookies (`SameSite=Lax`) are 1st-party and work on every browser (including Safari/iOS and mobile browsers that block third-party cookies), and there is only one service to deploy.
- **Path B: Split Vercel (Frontend) + Render (Backend)** + MongoDB Atlas M0 + LiveKit Cloud.  
  *Includes cross-origin cookie (`SameSite=None; Secure; Partitioned`) and short-lived in-memory Socket.IO handshake token fallback.*
- **Path C: Docker Container** (`Dockerfile`) for Fly.io, Railway, DigitalOcean, or a VPS.

> Review [COSTS_AND_LIMITS.md](../COSTS_AND_LIMITS.md) for current free-tier constraints (including Render 15-minute idle spin-down and Atlas M0 512 MB limits) before deploying.

---

## Step 1: Provision MongoDB Atlas (M0 Free Cluster)

1. Sign in to [MongoDB Atlas](https://www.mongodb.com/atlas) and create a free **M0** cluster.
2. Under **Database Access**, create a user with read/write permissions.
3. Under **Network Access**, allow access from your hosting provider (`0.0.0.0/0` for Render/serverless hosts, with a strong generated DB password).
4. Copy the driver connection string (`mongodb+srv://<user>:<password>@<cluster>.mongodb.net/connectly?retryWrites=true&w=majority`).

## Step 2: Provision & Rotate LiveKit Cloud Keys

1. In [LiveKit Cloud](https://cloud.livekit.io/), open **Settings → Keys**.
2. Generate a **fresh production API key & secret** (never reuse keys shared in chat or test logs).
3. Copy:
   - `LIVEKIT_URL` (`wss://<your-project>.livekit.cloud`)
   - `LIVEKIT_API_KEY`
   - `LIVEKIT_API_SECRET` *(backend only — never place in frontend env vars)*
4. *(Optional)* Under **Webhooks**, add `https://<your-deployed-domain>/api/v1/webhooks/livekit` so abrupt disconnects reconcile call records automatically.

---

## Path A (Recommended): Deploy All-in-One on Render via Blueprint

The repository includes [render.yaml](../render.yaml) configured for single-origin production (`SERVE_WEB_DIST=true`).

1. Push this repository to **GitHub** (verify `git status` shows **no** `.env` or `.tmp-mongo/` files).
2. In [Render](https://dashboard.render.com/), click **New → Blueprint** and connect your GitHub repository.
3. Render automatically detects `render.yaml`, generates `SESSION_SECRET` and `JWT_ACCESS_SECRET`, and prompts you for:
   - `MONGODB_URI` (your Atlas M0 SRV string)
   - `LIVEKIT_URL`
   - `LIVEKIT_API_KEY`
   - `LIVEKIT_API_SECRET`
4. Click **Apply** and wait for the build (`pnpm install --frozen-lockfile && pnpm build && pnpm check:secrets`).
5. Once live at `https://<your-service>.onrender.com`, visit:
   - `https://<your-service>.onrender.com/api/v1/health` → expect `"status": "ok"`, `"database": "connected"`, `"mediaConfigured": true`.
   - `https://<your-service>.onrender.com` → opens the Connectly web app.

*(Note: Render automatically injects `RENDER_EXTERNAL_URL`, which Connectly adds to `allowedOrigins` automatically. If you attach a custom domain, add it to `CLIENT_ORIGIN`.)*

---

## Path B: Split Deployment (Vercel Frontend + Render Backend)

### 1. Deploy Backend on Render
Create a Render Web Service with:
- **Root Directory:** `.`
- **Build Command:** `pnpm install --frozen-lockfile && pnpm --filter @connectly/shared build && pnpm --filter @connectly/api build`
- **Start Command:** `pnpm --filter @connectly/api start`
- **Health Check Path:** `/api/v1/health`
- **Environment Variables:**
  - `NODE_ENV=production`
  - `SERVE_WEB_DIST=false`
  - `COOKIE_SAME_SITE=none`
  - `CLIENT_ORIGIN=https://<your-vercel-app>.vercel.app`
  - `MONGODB_URI=<your-atlas-uri>`
  - `SESSION_SECRET=<64-char-random-hex>`
  - `JWT_ACCESS_SECRET=<64-char-random-hex>`
  - `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`

### 2. Deploy Frontend on Vercel
The repository includes [vercel.json](../vercel.json) (and [apps/web/vercel.json](../apps/web/vercel.json)) with SPA rewrites and `Permissions-Policy` headers for camera/mic/screen-share.

1. Import the GitHub repository into [Vercel](https://vercel.com/) with **Root Directory** `.` (uses root `vercel.json`).
2. Add **only public** Frontend Environment Variables:
   - `VITE_API_BASE_URL=https://<your-render-api>.onrender.com/api/v1`
   - `VITE_SOCKET_URL=https://<your-render-api>.onrender.com`
   - `VITE_LIVEKIT_URL=wss://<your-project>.livekit.cloud`
3. Deploy and verify `CLIENT_ORIGIN` on Render matches the final Vercel URL (`https://...` with no trailing slash).

---

## Path C: Docker Container Deployment

Build and run the self-contained single-origin production image using [Dockerfile](../Dockerfile):

```powershell
docker build -t connectly:latest .
docker run -p 4000:4000 `
  -e NODE_ENV=production `
  -e SERVE_WEB_DIST=true `
  -e CLIENT_ORIGIN=https://your-domain.example `
  -e MONGODB_URI="mongodb+srv://..." `
  -e SESSION_SECRET="replace_with_64_char_random_hex" `
  -e JWT_ACCESS_SECRET="replace_with_64_char_random_hex" `
  -e LIVEKIT_URL="wss://your-project.livekit.cloud" `
  -e LIVEKIT_API_KEY="your_key" `
  -e LIVEKIT_API_SECRET="your_secret" `
  connectly:latest
```

---

## Post-Deployment Smoke-Test Checklist

- [ ] `GET /api/v1/health` returns `database: "connected"` and `mediaConfigured: true`.
- [ ] Register two separate accounts over HTTPS from two devices (e.g., laptop + phone over cellular/Wi-Fi).
- [ ] Verify session persists across a full page refresh.
- [ ] Search for the second account, send a contact request, and accept it.
- [ ] Place an **Audio call** and a **Video call**; confirm real two-way audio/video works across different networks.
- [ ] Test **Mute**, **Stop video**, **Share screen**, and **Leave call**.
- [ ] Confirm **Call History** displays metadata accurately (and no audio/video recordings are stored).
- [ ] Confirm `pnpm check:secrets` passes on the built bundle.
