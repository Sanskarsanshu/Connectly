# Costs, Free-Tier Allowances, and Infrastructure Limits

Connectly is designed to minimize recurring expenses by using open-source libraries and free-tier-compatible managed services where available. However, real-time audio/video infrastructure is never unconditionally free. This document outlines the verified limits of the recommended stack, what triggers paid usage, and how to replace each provider.

> **Important:** Free-tier quotas and pricing change frequently. Always verify current provider terms before deploying a production workload. Never assume free tiers are permanent or unlimited.

---

## 1. Selected Stack & Verified Free-Tier Constraints

| Component | Recommended Provider | Free-Tier Plan | Key Verified Limits | Primary Cost Triggers |
| :--- | :--- | :--- | :--- | :--- |
| **Frontend Static Hosting** | **Vercel** (or Cloudflare Pages) | Hobby ($0/mo) | Non-commercial/personal use only; ~100 GB Fast Data Transfer/mo; 1M CDN requests/mo; hard pause when quota is hit | Commercial use (requires Pro), exceeding bandwidth/transfer quotas |
| **Backend API & Socket.IO** | **Render** (or Railway / Fly.io) | Free Web Service ($0/mo) | 512 MB RAM, shared CPU; **spins down after 15 minutes of inactivity** (30–60s cold start); 750 instance hours/mo; 5 GB workspace bandwidth/mo | Always-on uptime (eliminating cold starts), >512 MB RAM, >5 GB/mo egress |
| **Database** | **MongoDB Atlas** | Free / M0 Cluster ($0/mo) | **512 MB storage** (shared across uncompressed BSON documents **plus indexes**); shared CPU/RAM; max 1 free cluster per project; **no automated cloud backups**; throttled throughput | Exceeding 512 MB data + indexes, automated backups, dedicated RAM/IOPS |
| **Real-Time WebRTC Media** | **LiveKit Cloud** | Build Plan ($0/mo) | Hard-capped free allowance (operations fail once quota is reached rather than billing overage); baseline WebRTC participant minutes & bandwidth (~5,000 connection min / ~50 GB transfer prototyping scale; 5 concurrent agent sessions / 1,000 agent min) | Concurrent video participants, high-bitrate HD video/screen sharing, exceeding monthly participant minutes or egress bandwidth |

---

## 2. Bandwidth & TURN Relay Costs (Critical Reality Check)

Audio and video calls transfer significantly more data than standard REST APIs:

- **Audio-only call (Opus ~32–64 kbps):** ~15–30 MB per participant per hour.
- **1-to-1 HD Video call (720p ~1.0–1.5 Mbps):** ~450–675 MB per participant per hour (~0.9–1.35 GB/hr total across two participants).
- **Group Video call (4 participants):** Selective Forwarding Unit (SFU) bandwidth scales with the number of downstream subscriptions (each participant receives up to 3 video streams).

### TURN Relay Traffic
When users are behind strict corporate firewalls, symmetric NATs, or restrictive mobile networks, direct peer-to-peer UDP fails and media must be relayed over **TURN** (TCP/TLS on port 443) or LiveKit's SFU edge servers:
- Every relayed byte flows **in and out** of the media/TURN server, creating **material outbound bandwidth costs** if you self-host or exceed managed free allowances.
- Even if your application logic is free and open-source, **public server bandwidth is not free**.

---

## 3. Built-in Controls in Connectly to Reduce Cost & Abuse

1. **Configurable Group Participant Cap (`MAX_GROUP_PARTICIPANTS`, default `8`):** Limits exponential SFU fan-out bandwidth.
2. **Short-Lived Media Tokens (10-minute TTL):** Prevents unauthorized lingering room sessions.
3. **Server-Side Ring Timeout (`CALL_RING_TIMEOUT_MS`, default `45000`):** Automatically closes unanswered calls.
4. **Offline Recipient Short-Circuit:** Direct calls to offline recipients immediately record a `missed` attempt without creating an open LiveKit room.
5. **Metadata-Only Call History + TTL (`CALL_HISTORY_RETENTION_DAYS`, default `90`):** No audio/video recording storage; call records auto-expire via MongoDB TTL index to help stay within the Atlas M0 512 MB limit.
6. **Rate Limiting:** Protects auth, search, contact requests, call creation, and token issuance from abuse.

---

## 4. How to Replace Each Provider

Connectly avoids hard lock-in where possible:

- **Replace Vercel (Frontend):**
  - Build static assets with `pnpm --filter @connectly/web build` (`apps/web/dist`).
  - Deploy `apps/web/dist` to **Cloudflare Pages**, **Netlify**, **GitHub Pages**, or any Nginx/S3 static host.
  - Ensure `CLIENT_ORIGIN` on the backend matches the new frontend URL.
- **Replace Render (Backend):**
  - `apps/api` is a standard Node.js + Express + Socket.IO server (`node dist/server.js`).
  - Deploy to **Fly.io**, **Railway**, **DigitalOcean App Platform**, or any VPS / container with sticky/WebSocket support.
  - Note: If scaling to >1 backend instance, add the `@socket.io/redis-adapter` and move `PresenceManager` state to Redis.
- **Replace MongoDB Atlas:**
  - Point `MONGODB_URI` to a self-hosted MongoDB instance (Docker/VPS) or another MongoDB-compatible provider.
  - Or migrate the 5 Mongoose models (`User`, `Session`, `Relationship`, `Call`, `CallParticipant`) to PostgreSQL/Prisma if preferred.
- **Replace LiveKit Cloud:**
  - **Self-hosted LiveKit + coturn:** Run the open-source Apache-2.0 `livekit-server` and `coturn` on a VPS with a domain and TLS certificate, then update `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET`. Remember to budget for VPS compute and egress bandwidth.
  - **Alternative media provider:** All token issuance and room cleanup is isolated in `apps/api/src/services/livekitService.ts` and media UI in `apps/web/src/pages/CallRoomPage.tsx`.
