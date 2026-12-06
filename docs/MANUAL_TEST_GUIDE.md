# Manual Two-User & Live Media Test Guide

Because automated unit/API/Playwright tests do not use real LiveKit Cloud credentials or physical cameras/microphones, use this guide to verify end-to-end audio/video calling across two separate accounts and devices (or two separate browser profiles).

---

## Prerequisites

1. MongoDB running locally (or MongoDB Atlas M0 URI in `apps/api/.env`).
2. Valid LiveKit credentials configured in `apps/api/.env`:
   - `LIVEKIT_URL`
   - `LIVEKIT_API_KEY`
   - `LIVEKIT_API_SECRET`
3. Start the app:
   ```powershell
   pnpm dev
   ```
4. Confirm `http://localhost:4000/api/v1/health` returns `"mediaConfigured": true`.

---

## Two-User Verification Checklist

### 1. Account Setup & Contacts
- [ ] **Browser A** (e.g., Chrome normal profile): Open `http://localhost:5173`, register **User A** (`alice@example.com`).
- [ ] **Browser B** (e.g., Chrome Incognito or a second device on the network): Register **User B** (`bob@example.com`).
- [ ] On **Browser A → Contacts**, search for `Bob` and click **Add contact**.
- [ ] On **Browser B → Contacts → Requests**, confirm User A's incoming request appears in real time and click **Accept**.
- [ ] Confirm both users appear in each other's **Contacts** list with approximate online status.

### 2. Permission Pre-Check (Privacy Rule)
- [ ] Confirm neither browser prompted for camera or microphone access during login, contact acceptance, or while displaying the incoming call dialog.

### 3. One-to-One Audio Call
- [ ] On **Browser A**, click the **Audio call** button next to User B.
- [ ] Confirm Browser A shows the outgoing ringing banner, and Browser B shows the **Incoming audio call** dialog.
- [ ] On **Browser B**, click **Accept**.
- [ ] Confirm **only microphone** permission is requested (no camera prompt).
- [ ] Speak into Device A and verify audio is heard on Device B, and vice versa.
- [ ] Test **Mute / Unmute** and **Devices** (microphone / speaker output selection where supported).
- [ ] Click **Leave call** on one browser and verify both browsers return to a clean ended/dashboard state.

### 4. One-to-One Video Call & Screen Share
- [ ] On **Browser A**, initiate a **Video call** to User B; User B clicks **Accept**.
- [ ] Confirm both camera and microphone permissions are requested and live video tiles appear.
- [ ] Toggle **Stop video / Start video**, **Mute / Unmute**, and **Mirror local preview** in **Devices**.
- [ ] Click **Share screen** on Browser A and confirm Browser B displays the shared screen spotlight tile.
- [ ] Click **Leave call** and verify **Calls** history lists both calls with accurate durations and statuses.

### 5. Group Call & Host Controls (3rd Browser/Account Optional)
- [ ] Register **User C** in a third browser profile and become contacts with User A.
- [ ] On **Browser A → Start a call → Group Room**, invite User B and User C.
- [ ] Confirm User B and User C both receive incoming call prompts and can join the grid.
- [ ] Confirm User B does **not** see **End for all**, while host User A **does** see **End for all** (with a confirmation dialog).
- [ ] Host clicks **End for all** and confirms all participants are disconnected cleanly.

### 6. Edge Cases
- [ ] Deny camera/mic permission in browser site settings and verify Connectly displays clear recovery instructions instead of crashing.
- [ ] Refresh a tab mid-call and verify active call restoration / graceful reconnection.
- [ ] Block User B from **Contacts**, then verify User B cannot search for or call User A.
