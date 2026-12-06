# Connectly Testing Strategy & Suites

Connectly separates **automated tests** (which verify schemas, auth, security, authorization, Socket.IO signaling, UI behavior, and browser flows without requiring paid external credentials) from **manual live-media tests** (which require real LiveKit Cloud / self-hosted LiveKit credentials and two physical/browser media endpoints).

## Automated Test Suites

1. **Shared Package (`packages/shared`) — Vitest**
   - Command: `pnpm --filter @connectly/shared test`
   - Verifies Zod validation for registration, passwords, call creation (direct vs. group), avatar URL safety, and contact responses.

2. **Backend API & Realtime Integration (`apps/api`) — Vitest + Supertest + `mongodb-memory-server` + `socket.io-client`**
   - Command: `pnpm --filter @connectly/api test`
   - Verifies:
     - Registration, login, refresh rotation, logout, HTTP-only cookies, CSRF enforcement, anti-enumeration errors, and omission of `passwordHash`.
     - User search privacy, contact request lifecycle, duplicate/self-request rejection, and block/unblock ownership rules.
     - Direct and group call authorization: non-contacts (`403`), blocked users (`403`), unauthorized room/history access (`403`), host-only group call termination (`403`), honest `503 MEDIA_NOT_CONFIGURED` when LiveKit credentials are absent, and valid LiveKit JWT generation with server-derived participant identity when configured.
     - Multi-tab Socket.IO presence (closing one of two tabs keeps user online).

3. **Frontend Component & Privacy Tests (`apps/web`) — Vitest + React Testing Library**
   - Command: `pnpm --filter @connectly/web test`
   - Verifies form validation and confirms `IncomingCallModal` never invokes `navigator.mediaDevices.getUserMedia` prior to user acceptance.

4. **End-to-End Two-Browser Flow (`e2e/core-flow.spec.ts`) — Playwright**
   - Command: `pnpm test:e2e`
   - Spins up API (`USE_IN_MEMORY_DB=true`) and Web app, launches two isolated Chromium browser contexts, registers User A & User B, connects them as contacts, initiates an audio call, verifies incoming call UI on User B, accepts, leaves, and verifies Call History.

5. **Built Bundle Secret Scan**
   - Command: `pnpm check:secrets`
   - Scans every generated file in `apps/web/dist` to confirm no backend secrets (`LIVEKIT_API_SECRET`, `JWT_ACCESS_SECRET`, `SESSION_SECRET`, `MONGODB_URI`, `EMAIL_PROVIDER_API_KEY`) appear in frontend assets.

---

## Verified Automated Run Results

All automated checks were executed and passed in this workspace:

- `pnpm build` — Passed (`@connectly/shared`, `@connectly/api`, `@connectly/web`)
- `pnpm typecheck` — Passed across all 3 workspace packages
- `pnpm lint` — Passed (0 errors, 0 warnings)
- `pnpm check:secrets` — Passed (3 built frontend files scanned, 0 secrets found)
- `pnpm test` — Passed:
  - `@connectly/shared`: 5/5 tests passed (`src/__tests__/schemas.test.ts`)
  - `@connectly/api`: 4/4 tests passed (`src/__tests__/api.integration.test.ts`)
  - `@connectly/web`: 2/2 tests passed (`src/__tests__/web.test.tsx`)
- `pnpm test:e2e` — Passed:
  - Playwright `e2e/core-flow.spec.ts`: 1/1 two-browser end-to-end test passed

> **Note:** Real two-user audio/video media exchange over LiveKit (`Acceptance Test #8` in `PROJECT_SPEC.md`) is **not** marked as passed here because it requires real LiveKit Cloud / self-hosted credentials and two media devices. Follow [MANUAL_TEST_GUIDE.md](./MANUAL_TEST_GUIDE.md) after configuring LiveKit credentials.
