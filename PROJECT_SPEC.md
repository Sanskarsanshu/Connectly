# Private Audio & Video Calling Platform — Project Specification

> **Instruction for Antigravity:** Build this as a complete, working, secure full-stack application. Do not stop at a static UI, mock data, or a frontend-only prototype. Inspect the existing workspace first, then implement, run, test, and document the project. Make sensible decisions without repeatedly asking the user questions. If credentials are unavailable, provide a clear setup path and use local development configuration; never fake successful calls.

## 1. Product vision

Build a polished web application that allows registered users to make private one-to-one and group audio/video calls with people they are explicitly permitted to contact.

The experience should feel like a modern communication product: fast, intuitive, responsive, accessible, and visually refined. The application must support real-time media, call invitations, presence, access control, and reliable call lifecycle handling.

**Working project name:** Connectly (keep the name easy to change).

### Core requirements

- User registration, login, logout, and persistent authenticated sessions.
- User directory/search with privacy-conscious profile information.
- Explicit contact/friend request and approval workflow.
- Only approved contacts may initiate or receive direct calls.
- One-to-one audio calls and video calls.
- Group audio/video rooms with invited or approved participants.
- Incoming call UI with accept and decline actions.
- Outgoing call/ringing state, busy state, missed call handling, and call end.
- Camera and microphone permission handling.
- Mute/unmute microphone, camera on/off, device selection where supported, speaker/audio output selection where supported, and screen sharing where supported.
- Participant list, connection status, and clear call status indicators.
- Responsive layout for desktop, tablet, and mobile.
- Persistent call history (metadata only; do not record media).
- Notifications while the app is open; browser notifications only after permission is granted.
- Graceful handling of network interruption, refresh, device denial, and participant departure.

## 2. Recommended architecture and technology

Use a maintainable TypeScript monorepo unless the existing workspace strongly suggests another structure.

### Frontend

- React with TypeScript.
- Vite for development/build tooling.
- React Router for navigation.
- Tailwind CSS for styling, with a small reusable component system.
- Accessible UI primitives (for example, shadcn/ui where useful).
- LiveKit React components/SDK for room media and call controls.
- Socket.IO client for signaling events such as incoming-call invitations and presence, if needed alongside LiveKit.
- TanStack Query for server-state fetching/caching.
- Zustand or React Context for lightweight client state; do not duplicate server state unnecessarily.
- React Hook Form and Zod for forms and validation.

### Backend

- Node.js with TypeScript.
- Express API.
- Socket.IO for authenticated real-time events, invitations, and presence.
- MongoDB with Mongoose (MongoDB Atlas free tier may be used) or an equivalent database if the workspace already has one.
- JWT access authentication using secure, HTTP-only cookies where deployment architecture permits; use refresh/session rotation if implementing refresh tokens.
- Password hashing with Argon2id or bcrypt using a suitably strong work factor.
- Zod for request validation.
- LiveKit server SDK to create rooms and generate short-lived participant access tokens.

### Real-time media

**Preferred implementation: LiveKit.**

- Use LiveKit Cloud free allowance for development and small demonstrations where currently available, or a self-hosted LiveKit server for users who can operate the infrastructure.
- Check current provider limits and pricing before claiming that a deployment is permanently free.
- Never expose LiveKit API secrets in browser code.
- The backend must authorize the user and validate room membership before issuing a token.
- Use a unique room per call/session.
- Use a server-side participant identity derived from the authenticated user, not a client-supplied identity.
- Set participant permissions deliberately (publish/subscribe/data permissions as appropriate).
- Use LiveKit webhooks or server-side lifecycle events to reconcile room state and call history where practical.
- Do not implement media transport through Socket.IO. Socket.IO is for app signaling/presence; LiveKit/WebRTC handles audio/video media.

**Fallback:** If LiveKit Cloud credentials are not configured, the app should still run in a clearly labelled development/demo mode for non-media features. Do not show a fake connected call. Provide setup instructions for adding LiveKit credentials. A direct peer-to-peer WebRTC fallback is optional and must include signaling plus a documented STUN/TURN strategy; do not pretend STUN alone guarantees connectivity across all networks.

## 3. Free-tier and cost principles

The project should minimize recurring cost, but must be honest about infrastructure expenses.

- Prefer free/open-source libraries and free tiers.
- Frontend may be deployed to a free static hosting tier such as Vercel or Cloudflare Pages.
- Backend may be deployed to a free/low-cost Node-compatible host, subject to its current sleep, bandwidth, and runtime limits.
- Database may use a free MongoDB Atlas tier, subject to current storage and connection limits.
- LiveKit Cloud may be used within its current free allowance, if available for the account and region.
- Self-hosted media infrastructure is not automatically free: a public server, bandwidth, TURN relay, monitoring, and domain may cost money.
- TURN relay traffic can create material bandwidth costs. Document this clearly.
- Do not promise unlimited users, unlimited call minutes, or guaranteed zero cost.
- Add a `COSTS_AND_LIMITS.md` explaining the chosen services, free-tier constraints, likely cost triggers, and how to replace each provider.

## 4. User roles and permissions

### Roles

- `user`: normal registered account.
- `admin`: optional administrative role for basic user moderation and support.

### Contact relationship

Implement a relationship state machine:

- `none`
- `pending_outgoing`
- `pending_incoming`
- `accepted`
- `blocked`

Rules:
- A user may send a contact request to another user.
- The recipient may accept or reject it.
- Either user may remove an accepted contact.
- A user may block another user.
- Blocked users cannot send contact requests, invite each other, or call each other.
- Prevent duplicate requests and self-requests.
- Enforce all rules on the backend, not only by hiding buttons in the UI.

### Call authorization

Before creating a direct call or issuing a LiveKit token, verify:
1. The caller is authenticated and active.
2. The recipient exists and is active.
3. The two users have an accepted contact relationship.
4. Neither user has blocked the other.
5. The recipient is not already in an incompatible active call, unless product logic explicitly supports call waiting.
6. The call type and requested room membership are valid.

For group calls:
- Only the group creator or an authorized participant can invite members, according to the chosen room policy.
- Invitees must be authenticated and authorized.
- Group room tokens must only be issued to approved invitees.
- Enforce maximum participant limits using a configurable server-side setting.
- Do not rely on an unguessable room name as authorization.

## 5. Main application pages

### 5.1 Authentication

- Sign up: name, email, password, confirm password.
- Sign in: email and password.
- Forgot/reset password flow may be implemented if a reliable email provider is configured; otherwise document it as an optional deployment integration.
- Validate inputs on both client and server.
- Show useful error states without revealing whether an arbitrary email address has an account.
- Include loading, disabled, and success states.
- Add logout and session expiry handling.

### 5.2 Dashboard

- Sidebar/navigation: Home, Contacts, Calls, Profile, Settings.
- Main panel: recent contacts, online contacts, recent calls, and a clear “Start a call” action.
- Search users by name or exact email, with privacy-conscious result limits.
- Empty states for new accounts.
- Presence indicators must be labelled as approximate/online status, not proof of availability.

### 5.3 Contacts

- Search/discover users.
- Send request, cancel outgoing request, accept/reject incoming request.
- List accepted contacts.
- Remove contact and block/unblock users.
- Confirm destructive actions.
- Make contact status obvious.

### 5.4 Incoming call

- Show caller name/avatar and call type (audio/video).
- Provide Accept and Decline.
- Do not automatically access camera/microphone before user action.
- Handle timeout, caller cancellation, caller busy, and caller disconnect.
- Avoid exposing private information to unauthorized users.

### 5.5 Call screen

Create a polished, dedicated call experience.

**Video mode**
- Main speaker/active-speaker layout with participant tiles.
- Local preview with mirror option.
- Participant names and mute/camera indicators.
- Responsive grid for group calls.
- Optional active-speaker highlighting.
- Screen share tile when sharing is active.

**Audio-only mode**
- Participant avatars/initials.
- Speaking indicator if available.
- Clear connection state and call duration.
- No camera permission request for audio-only calls.

**Controls**
- Microphone toggle.
- Camera toggle (video calls only).
- Screen-share toggle where supported.
- Device settings where supported.
- Leave call.
- End call for everyone only for room owner/authorized host, if that feature is implemented.
- Participant panel.
- Copy/invite link only if link-based invitations are implemented securely.

**Important UX**
- Ask for camera/microphone permission only when needed.
- Explain permission denial and provide browser-settings guidance.
- Display “Connecting…”, “Reconnecting…”, “Poor connection”, and “Call ended” states when relevant.
- Confirm before ending a group call for everyone.
- Prevent accidental double-clicks from creating duplicate calls.
- On mobile, ensure controls are reachable and video tiles fit the viewport.

### 5.6 Call history

Store metadata only:
- Call ID.
- Caller and participant IDs.
- Direct/group type.
- Audio/video type.
- Start/end timestamps.
- Final status: completed, missed, declined, cancelled, failed.
- Duration where known.

Do not store audio/video recordings, transcripts, or media streams. Make retention configurable and document deletion behavior.

### 5.7 Settings and profile

- Edit display name and avatar (optional).
- Online status/privacy preference.
- Notification preference.
- Camera/microphone device selection if supported.
- Sign out.
- Account deletion flow with confirmation and server-side deletion/anonymization policy.

## 6. UI and visual design direction

Create a premium, contemporary communication interface. Avoid a generic admin dashboard look.

### Visual style

- Clean, modern, calm, and professional.
- Deep navy/charcoal foundation with a bright blue or violet accent and restrained gradients.
- High contrast text and crisp edges.
- Subtle borders, soft shadows, and consistent spacing.
- Rounded cards and controls, but avoid excessive pill shapes.
- Strong typography hierarchy.
- Use icons consistently (Lucide or equivalent).
- Use motion sparingly for transitions, incoming-call emphasis, and connection state.
- Support light and dark themes if time allows; dark theme should be polished, not merely inverted colors.

### Layout

- Desktop: compact left navigation, central content, optional right-side contact/details panel.
- Mobile: bottom navigation or collapsible menu, full-width content, call controls anchored safely above device insets.
- Call screen should prioritize the media area over decorative UI.
- Use skeletons for loading and meaningful empty/error states.
- Ensure buttons have visible hover, focus, pressed, disabled, and loading states.

### Accessibility

- Semantic HTML and accessible labels.
- Keyboard navigation and visible focus rings.
- Dialog focus management.
- Sufficient contrast.
- Do not communicate status by color alone.
- Respect reduced-motion preferences.
- Controls must have accessible names and touch targets.

## 7. Data model

Design schemas with indexes and timestamps.

### User

- `_id`
- `name`
- `email` (normalized, unique index)
- `passwordHash`
- `avatarUrl` (optional)
- `role`
- `status` (active/suspended/deleted)
- `lastSeenAt`
- `privacySettings`
- `notificationSettings`
- `createdAt`
- `updatedAt`

Never return `passwordHash` or secrets in API responses.

### ContactRequest / Relationship

A relationship collection or equivalent:
- `_id`
- `requesterId`
- `recipientId`
- `status`
- `createdAt`
- `updatedAt`

Use a canonical pair ordering or unique compound index to prevent duplicate relationships. Document how direction is represented.

### Call

- `_id`
- `roomName` (unique, random, non-guessable; never sufficient for authorization)
- `createdBy`
- `callType` (`audio` or `video`)
- `scope` (`direct` or `group`)
- `participantIds`
- `status`
- `startedAt`
- `endedAt`
- `durationSeconds`
- `createdAt`
- `updatedAt`

### CallParticipant (optional separate collection)

- `callId`
- `userId`
- `inviteStatus`
- `joinedAt`
- `leftAt`
- `finalStatus`

Add indexes for frequently queried user, relationship, and call fields.

## 8. Backend API design

Use a versioned `/api/v1` prefix, consistent response envelopes, validation, and centralized error handling.

Suggested endpoints:

### Authentication
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/me`
- `POST /api/v1/auth/refresh` (only if refresh-token flow is implemented)
- `POST /api/v1/auth/forgot-password` and `/reset-password` only when email delivery is configured.

### Users and contacts
- `GET /api/v1/users/search?q=`
- `GET /api/v1/contacts`
- `GET /api/v1/contacts/requests`
- `POST /api/v1/contacts/requests`
- `PATCH /api/v1/contacts/requests/:id`
- `DELETE /api/v1/contacts/:userId`
- `POST /api/v1/blocks/:userId`
- `DELETE /api/v1/blocks/:userId`

### Calls
- `POST /api/v1/calls` — create a call after authorization checks.
- `GET /api/v1/calls` — list current user's call history.
- `GET /api/v1/calls/:callId` — return only if the user is a participant or authorized host.
- `POST /api/v1/calls/:callId/accept`
- `POST /api/v1/calls/:callId/decline`
- `POST /api/v1/calls/:callId/cancel`
- `POST /api/v1/calls/:callId/end`
- `POST /api/v1/calls/:callId/token` — issue a short-lived LiveKit token only after authorization.

### Health and operations
- `GET /api/v1/health`
- Structured server logs with request IDs.
- Do not log passwords, access tokens, LiveKit tokens, cookies, or private call content.

All endpoints must:
- Authenticate and authorize as applicable.
- Validate path, query, and body data.
- Return appropriate HTTP status codes.
- Avoid leaking stack traces or sensitive internals in production.
- Apply rate limits to authentication, search, contact requests, call creation, and token issuance.

## 9. Socket.IO event design

Authenticate the Socket.IO connection using the same secure session/auth mechanism as the API. Never trust a user ID supplied in an event payload.

Suggested server-to-client events:
- `presence:update`
- `contact:request`
- `contact:updated`
- `call:incoming`
- `call:ringing`
- `call:accepted`
- `call:declined`
- `call:cancelled`
- `call:ended`
- `call:participant-joined`
- `call:participant-left`
- `notification:new`

Suggested client-to-server events:
- `presence:set-visibility`
- `call:invite`
- `call:respond`
- `call:cancel`
- `call:leave`

The server must derive the sender from the authenticated socket. Validate all event payloads and confirm call/contact permissions. Do not use socket rooms as the only security boundary.

Presence should use heartbeats and disconnect cleanup. Handle multiple browser tabs/devices for one user; one tab disconnecting must not incorrectly mark the user offline if another authenticated session remains connected.

## 10. Security requirements

Security is mandatory, not optional polish.

- HTTPS in production; secure cookies in production.
- Strong password hashing.
- Input validation and output shaping.
- Authentication and server-side authorization on every protected operation.
- CORS restricted to configured trusted origins.
- CSRF protection if cookie-based authentication is used cross-site.
- Rate limiting and abuse protection.
- Secure HTTP headers (Helmet or equivalent).
- Avoid MongoDB operator injection; never pass raw user objects directly into queries.
- Prevent IDOR: users may only access their own profile-sensitive data, calls, and authorized rooms.
- Prevent unauthorized LiveKit token issuance.
- Short-lived media tokens with only required permissions.
- Do not expose API keys or secrets in frontend environment variables.
- Do not store authentication tokens in localStorage if an HTTP-only cookie architecture is practical.
- Validate uploaded avatar type/size if uploads are implemented.
- Add account blocking and report/abuse hooks if appropriate.
- Do not record calls by default.
- Add a clear privacy notice explaining camera/microphone usage and metadata stored.
- Keep `.env` out of version control and provide `.env.example` with placeholders only.

## 11. Error handling and edge cases

Implement and test:
- User rejects camera or microphone permission.
- Device has no camera or microphone.
- Device is already in use by another application.
- Recipient is offline.
- Recipient declines or does not answer.
- Recipient is busy.
- Caller cancels before answer.
- Caller disconnects during ringing.
- Participant refreshes the page.
- Network drops and reconnects.
- LiveKit service is unavailable.
- Token expires.
- User tries to call a non-contact.
- A blocked user attempts to call.
- User tries to join a room without an invitation.
- Group room reaches participant limit.
- User opens multiple tabs.
- Duplicate invitation or repeated accept/decline.
- Call ends while another participant is joining.

Every failure should show a useful message and leave the UI in a consistent state.

## 12. Testing requirements

Use:
- Vitest for frontend/unit tests.
- Supertest for API integration tests.
- Playwright for core browser flows where feasible.

Minimum acceptance tests:
1. A user can register, log in, and log out.
2. User A can search for User B.
3. User A can send a contact request to User B.
4. User B can accept the request.
5. An accepted contact can initiate an audio call.
6. An accepted contact can initiate a video call.
7. Recipient sees an incoming call and can accept or decline.
8. Two real browser sessions can exchange audio/video when valid LiveKit credentials and network access are configured.
9. A non-contact cannot create a direct call or obtain a room token.
10. A blocked user cannot call or join.
11. Unauthorized users cannot read call history or join private rooms.
12. Group participants can join only after invitation/authorization.
13. Mute, camera toggle, leave, and end-call controls work.
14. Refresh/disconnect does not leave stale call state indefinitely.
15. No secrets appear in built frontend assets or logs.

Do not mark media tests as passed unless they were actually run with real credentials and two or more browser sessions/devices. Clearly separate automated tests from manual tests that require credentials or physical devices.

## 13. Environment variables

Create `.env.example` files for frontend and backend. Example backend variables:

```env
NODE_ENV=development
PORT=4000
CLIENT_ORIGIN=http://localhost:5173
MONGODB_URI=mongodb://127.0.0.1:27017/connectly
SESSION_SECRET=replace_with_long_random_secret
JWT_ACCESS_SECRET=replace_with_long_random_secret

LIVEKIT_URL=wss://your-livekit-host
LIVEKIT_API_KEY=your_livekit_api_key
LIVEKIT_API_SECRET=your_livekit_api_secret

# Optional, only if email delivery is implemented
EMAIL_FROM=
EMAIL_PROVIDER_API_KEY=
```

Frontend variables should contain only public values, for example:

```env
VITE_API_BASE_URL=http://localhost:4000/api/v1
VITE_SOCKET_URL=http://localhost:4000
VITE_LIVEKIT_URL=wss://your-livekit-host
```

Do not place `LIVEKIT_API_SECRET`, database credentials, session secrets, or private keys in frontend variables. The backend must generate LiveKit access tokens.

## 14. Suggested project structure

```text
connectly/
├── apps/
│   ├── web/
│   │   ├── public/
│   │   └── src/
│   │       ├── app/
│   │       ├── components/
│   │       ├── features/
│   │       │   ├── auth/
│   │       │   ├── contacts/
│   │       │   ├── calls/
│   │       │   ├── presence/
│   │       │   └── settings/
│   │       ├── hooks/
│   │       ├── lib/
│   │       ├── pages/
│   │       ├── styles/
│   │       └── main.tsx
│   └── api/
│       └── src/
│           ├── config/
│           ├── middleware/
│           ├── models/
│           ├── modules/
│           │   ├── auth/
│           │   ├── users/
│           │   ├── contacts/
│           │   ├── calls/
│           │   └── presence/
│           ├── realtime/
│           ├── services/
│           ├── utils/
│           └── server.ts
├── packages/
│   └── shared/
│       └── src/
├── docs/
├── .env.example
├── .gitignore
├── package.json
├── README.md
├── COSTS_AND_LIMITS.md
└── PROJECT_SPEC.md
```

Adapt this structure if a simpler layout is more maintainable. Avoid unnecessary abstraction and duplicated code.

## 15. Implementation phases

Work in small, verifiable phases. Keep the application runnable after each phase.

### Phase 1 — Workspace inspection and foundation
- Inspect existing files and identify the current stack.
- Do not overwrite useful existing work without understanding it.
- Set up TypeScript, linting, formatting, scripts, environment handling, and shared types.
- Create the responsive app shell and design tokens.

### Phase 2 — Authentication and database
- Connect the database.
- Implement registration, login, logout, session restoration, and protected routes.
- Add validation and secure password handling.
- Add seed/demo instructions without hardcoded production credentials.

### Phase 3 — Contacts and permissions
- Implement user search.
- Implement contact request lifecycle.
- Implement accept, reject, remove, and block.
- Add server-side authorization tests.

### Phase 4 — Realtime and presence
- Add authenticated Socket.IO.
- Implement presence and notifications.
- Handle multiple tabs and stale sessions.

### Phase 5 — One-to-one calling
- Integrate LiveKit server and client SDK.
- Implement authorized room creation and token generation.
- Implement outgoing/incoming call states.
- Test audio and video between two real browser sessions.

### Phase 6 — Group calling
- Add room invitations and participant authorization.
- Add group layout, participant list, and host controls.
- Test join/leave and participant limits.

### Phase 7 — Call history and polish
- Store call metadata.
- Finish responsive layouts, loading states, errors, accessibility, and settings.
- Add privacy and cost documentation.

### Phase 8 — Verification and deployment
- Run lint, typecheck, tests, and production builds.
- Fix all errors.
- Verify environment configuration.
- Deploy frontend, backend, database, and media service using selected providers.
- Provide exact deployment steps and a post-deployment smoke-test checklist.
- If credentials or provider access are unavailable, explain exactly what the user must configure; do not claim deployment is complete.

## 16. Required documentation and deliverables

Produce:
- Complete working source code.
- `README.md` with prerequisites, installation, local development, scripts, environment setup, and troubleshooting.
- `PROJECT_SPEC.md` (this specification).
- `COSTS_AND_LIMITS.md`.
- `.env.example` with placeholders only.
- Database setup/seed instructions.
- API endpoint documentation (OpenAPI/Swagger preferred).
- Testing instructions and test results.
- Deployment guide for the chosen free-tier-compatible services.
- A manual two-user call test guide.
- A concise list of what is implemented, what is not implemented, and any remaining credentials or manual steps.

## 17. Definition of done

The project is complete only when:

- The app starts locally using documented commands.
- A user can register and authenticate.
- Users can discover one another and establish approved contact relationships.
- Backend rules prevent unauthorized calls and room access.
- Audio and video calls work between real authenticated users when media credentials are configured.
- Group calls work for invited participants.
- Call controls operate correctly.
- Call history records metadata accurately.
- The UI is responsive and accessible.
- No secrets are exposed in the frontend.
- Linting, type checking, tests, and production builds pass, or any failures are explicitly documented.
- Setup, deployment, cost limits, and manual test instructions are documented.

## 18. Instructions for Antigravity execution

1. Start by inspecting the current workspace and report the existing files/stack briefly.
2. Create a short implementation checklist and then begin coding; do not stop after writing a plan.
3. Implement the smallest complete vertical slice first: authentication → approved contacts → one-to-one call → group call.
4. Run the app and tests frequently. Fix errors rather than merely describing them.
5. Use real SDKs and real backend endpoints. Do not use fake call timers, mock video tiles, hardcoded online users, or simulated “connected” states in the finished app.
6. Keep secrets in server-side environment variables.
7. If an external service requires credentials, create the integration and `.env.example`, then explain how to obtain/configure the credentials.
8. Verify current pricing/free-tier terms from official provider documentation before choosing a deployment combination. Do not assume free tiers are permanent.
9. Do not add call recording. Do not request camera/microphone access until the user starts or accepts a relevant call.
10. At the end, provide exact commands to install, run, test, and build the application, plus a checklist for testing with two separate accounts and devices.

**Final priority:** A secure, genuinely working audio/video calling product is more important than adding many decorative features. Build the real functionality first, then polish the experience.
