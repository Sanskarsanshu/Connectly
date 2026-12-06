# Connectly — Private Audio & Video Calling Platform

Connectly is a full-stack private communication web application that enables registered users to place one-to-one and group audio/video calls strictly with people who have mutually accepted contact permissions.

---

## Key Features Implemented

- **Authentication & Sessions:** Registration, sign-in, sign-out, HTTP-only `connectly_access` & `connectly_refresh` cookies, refresh token rotation with reuse detection, double-submit CSRF protection, and account deletion/anonymization.
- **Contacts & Privacy Permissions:** User search by display name or exact email (respecting `searchableByName`), contact request workflow (send, cancel, accept, decline), contact removal, and bidirectional blocking enforced server-side.
- **Realtime Signaling & Presence:** Authenticated Socket.IO connections with multi-tab presence tracking (`presenceManager`), heartbeats, approximate online status indicators, and real-time contact/call notifications.
- **One-to-One & Group Calling (LiveKit):**
  - Server-side authorization before creating rooms or issuing short-lived (10 min) LiveKit JWTs with server-derived participant identities.
  - Honest offline detection (records `missed` instead of fake ringing) and honest unconfigured-media mode (`503 MEDIA_NOT_CONFIGURED` with setup instructions — never simulates fake audio/video calls).
  - Audio-only mode never requests camera permissions; camera/mic permissions are never requested before initiating or accepting a call.
  - Responsive Call Room with mic/camera toggles, screen sharing, device selector (mic, camera, speaker output where supported), local mirror toggle, participant drawer, group invites, and host-only "End for all" with confirmation.
- **Call History (Metadata Only):** Paginated, filterable metadata history (participants, timestamps, duration, final status) with configurable TTL retention. Audio/video is never recorded.
- **Accessibility & Theming:** Dark-first interface with light-mode toggle, keyboard navigation, dialog focus handling, reduced-motion support, and status indicators paired with text/icons.

### Optional / Not Implemented by Design
- **Forgot / Reset Password Email Flow:** Not implemented because no SMTP/email provider is configured by default; documented as an optional integration via `EMAIL_FROM` / `EMAIL_PROVIDER_API_KEY`.
- **Admin Moderation Console:** `role: 'admin'` is modeled in the database schema, while UI pages focus on user-facing calling workflows.
- **Call Recording:** Intentionally excluded per privacy requirements.

---

## Prerequisites

- **Node.js** >= 20 (tested on Node `v24.11.0`)
- **pnpm** >= 10 (`pnpm 10.28.0`)
- **MongoDB** (local `mongod` OR MongoDB Atlas M0 URI — or use `pnpm dev:memory` for zero-setup ephemeral testing)
- **LiveKit Cloud** account (free Build tier) or self-hosted `livekit-server` for live audio/video media

---

## Installation & Environment Setup

1. Install workspace dependencies:
   ```powershell
   pnpm install
   ```

2. Create environment files from the templates:
   ```powershell
   Copy-Item apps/api/.env.example apps/api/.env
   Copy-Item apps/web/.env.example apps/web/.env
   ```

3. Edit `apps/api/.env`:
   - Set strong random values for `SESSION_SECRET` and `JWT_ACCESS_SECRET`.
   - Set `MONGODB_URI` to your local MongoDB or MongoDB Atlas connection string.
   - To enable real-time audio and video calls, set `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET`. (Leave them blank to run in non-media development mode.)

4. Edit `apps/web/.env` (public variables only — **never** add `LIVEKIT_API_SECRET` here):
   - `VITE_API_BASE_URL=http://localhost:4000/api/v1`
   - `VITE_SOCKET_URL=http://localhost:4000`
   - `VITE_LIVEKIT_URL=` (optional public host URL)

---

## Local Development Commands

- **Standard local development (requires `MONGODB_URI` database running):**
  ```powershell
  pnpm dev
  ```
- **Zero-setup ephemeral in-memory MongoDB development mode (data resets on exit):**
  ```powershell
  pnpm dev:memory
  ```
- **Seed sample local users (`Alice`, `Bob`, `Charlie`) into your configured MongoDB:**
  ```powershell
  pnpm seed
  ```
  *(Generates a random demo password and prints it to stdout unless `SEED_DEMO_PASSWORD` is set.)*

- **URLs:**
  - Frontend: `http://localhost:5173`
  - Backend API: `http://localhost:4000/api/v1/health`
  - Swagger API Docs: `http://localhost:4000/api/docs`

---

## Build, Lint, Typecheck & Test Commands

```powershell
pnpm build          # Build shared package, API, and frontend production bundle
pnpm build:prod     # Build everything and run secret scan on frontend bundle
pnpm start          # Start built API server (also serves web/dist if SERVE_WEB_DIST=true)
pnpm typecheck      # Typecheck all workspace packages
pnpm lint           # Run ESLint across the monorepo
pnpm test           # Run Vitest unit & Supertest API integration suites
pnpm check:secrets  # Verify zero backend secrets exist in apps/web/dist
pnpm test:e2e       # Run Playwright two-user browser E2E suite
```

---

## Project Structure

```text
├── apps/
│   ├── api/                 # Express + Mongoose + Socket.IO + LiveKit server SDK
│   └── web/                 # React + Vite + Tailwind + TanStack Query + LiveKit React
├── packages/
│   └── shared/              # Zod schemas & shared TypeScript DTOs/event types
├── docs/                    # OpenAPI spec, deployment, testing, and manual media guide
├── e2e/                     # Playwright two-browser E2E tests
├── scripts/                 # Build secret scanner & memory-DB dev launcher
├── render.yaml              # Render single-origin free-tier Blueprint
├── vercel.json              # Vercel monorepo frontend config
├── Dockerfile               # Production container image (multi-stage)
├── COSTS_AND_LIMITS.md      # Provider free-tier limits, TURN/bandwidth cost analysis
└── PROJECT_SPEC.md          # Original project specification
```

---

## Additional Documentation

- [COSTS_AND_LIMITS.md](./COSTS_AND_LIMITS.md) — Verified free-tier limits, TURN bandwidth cost triggers, and provider alternatives.
- [docs/API.md](./docs/API.md) & [docs/openapi.yaml](./docs/openapi.yaml) — REST API & authentication specification.
- [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) — Vercel + Render + MongoDB Atlas + LiveKit Cloud deployment steps & smoke checklist.
- [docs/MANUAL_TEST_GUIDE.md](./docs/MANUAL_TEST_GUIDE.md) — Two-user manual live audio/video testing checklist.
- [docs/TESTING.md](./docs/TESTING.md) — Automated vs. manual test coverage overview.

---

## Troubleshooting

- **MongoDB connection failed on `pnpm dev`:** Either start a local MongoDB instance / configure an Atlas M0 `MONGODB_URI` in `apps/api/.env`, or use `pnpm dev:memory` for ephemeral testing.
- **Calls show "LiveKit Media Server Not Configured":** Add `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` to `apps/api/.env` and restart the API server.
- **Browser blocks camera/mic:** Ensure the app is served over `http://localhost` or `https://`, then check site permissions in the browser address bar.
