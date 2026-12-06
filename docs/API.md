# Connectly API Reference

Interactive Swagger UI is available when running the backend locally at:

- `GET http://localhost:4000/api/docs`
- OpenAPI 3.0 specification: [openapi.yaml](./openapi.yaml)

## Authentication & CSRF Model

- **HTTP-only cookies:**
  - `connectly_access`: Short-lived (15 min) signed JWT access cookie.
  - `connectly_refresh`: 7-day opaque refresh token (SHA-256 hashed in MongoDB `sessions` collection, rotated on every refresh, with reuse detection).
- **CSRF protection:**
  - All state-changing requests (`POST`, `PATCH`, `PUT`, `DELETE`, except `/api/v1/webhooks/livekit`) require the `X-CSRF-Token` header matching the `connectly_csrf` cookie, plus `Origin` validation against `CLIENT_ORIGIN`.
  - Fetch a token via `GET /api/v1/auth/csrf` or from the response of `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/me`.

## Response Envelopes

Success:
```json
{
  "success": true,
  "data": { ... },
  "requestId": "uuid"
}
```

Error:
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable message",
    "details": {}
  },
  "requestId": "uuid"
}
```
