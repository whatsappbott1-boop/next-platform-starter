# API

JSON over HTTPS. Routes are under `/v1` except health checks. Unknown request fields are rejected.

Send `Authorization: Bearer <accessToken>` except where marked public.

| Method and path             | Auth   | Purpose                                         | Success |
| --------------------------- | ------ | ----------------------------------------------- | ------- |
| `POST /v1/auth/register`    | public | Create an account and sign in                   | 201 tokens |
| `POST /v1/auth/login`       | public | Sign in on this device                          | 200 tokens |
| `POST /v1/auth/refresh`     | public | Exchange a refresh token for new tokens         | 200 tokens |
| `POST /v1/auth/logout`      | yes    | End this device's session                       | 204 |
| `GET /v1/profile`           | yes    | The signed-in player's profile                  | 200 profile |
| `PATCH /v1/profile`         | yes    | Change parts of it                              | 200 profile |
| `GET /v1/character-catalog` | public | Appearance options and defaults                 | 200 |
| `GET /health/live`          | public | The process is running                          | 200 |
| `GET /health/ready`         | public | PostgreSQL and Redis are reachable              | 200, else 503 |

## Bodies

```jsonc
// POST /v1/auth/register. Login takes email and password only.
{ "email": "a@example.com", "password": "at least 10 characters", "displayName": "Ada" }

// Tokens
{ "accessToken": "…", "accessTokenExpiresIn": 900, "refreshToken": "…" }

// Profile
{
  "userId": "…", "version": 3, "displayName": "Ada",
  "settings": { "cameraSensitivity": 100, "cameraInvertY": false },
  "character": { "bodyType": "body_a", "skinTone": "tone_3", "hairStyle": "short", "outfit": "casual" }
}

// PATCH /v1/profile. version is required; send only what changes.
{ "version": 3, "character": { "outfit": "business" } }
```

Display names have 3 to 20 letters or digits of any script, with single spaces, hyphens or underscores between them.
`cameraSensitivity` is a percentage from 10 to 300.

## Errors

```json
{ "error": { "code": "VALIDATION_FAILED", "message": "…", "details": [{ "field": "email", "message": "…" }] } }
```

Branch on `code`. `message` is for people and may change.

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `BAD_REQUEST` | Malformed JSON |
| 401 | `UNAUTHENTICATED` | Access token missing, expired or its session ended: refresh once, then retry |
| 401 | `INVALID_CREDENTIALS` | Wrong email or password; deliberately does not say which |
| 401 | `INVALID_REFRESH_TOKEN` | The session is over: sign in again |
| 409 | `EMAIL_TAKEN`, `DISPLAY_NAME_TAKEN` | |
| 409 | `PROFILE_VERSION_CONFLICT` | Changed elsewhere; `details` is the current profile |
| 413 | `PAYLOAD_TOO_LARGE` | Over 32 kB |
| 422 | `VALIDATION_FAILED` | `details` lists the fields |
| 429 | `RATE_LIMITED` | Wait `details.retryAfterSeconds` |
| 503 | `SERVICE_UNAVAILABLE`, `NOT_READY` | A dependency is down; try again later |

## Refreshing correctly

Each refresh returns a new refresh token and retires the old one. Clients must

- **send one refresh at a time.** Parallel refreshes succeed, but only the last token survives, and presenting one of the
  others ends the session;
- **retry with the same token if the response is lost.** The token before the current one still works until the current
  one has been used.
