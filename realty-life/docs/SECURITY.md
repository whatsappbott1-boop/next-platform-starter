# Security

Assume the client is hostile: anyone can call the API directly, and a modified game build can send anything.

## In place, and tested

| Threat | Defence | Test |
| --- | --- | --- |
| Stolen database | Argon2id passwords (19 MiB, 2 passes). Refresh secrets are 256 random bits, stored as SHA-256 | `auth.spec.ts` |
| Forged or altered tokens | HS256 only, with issuer, audience and expiry checked. Secret of at least 32 characters or the API does not start | `auth.spec.ts`, `env.spec.ts` |
| Stolen refresh token | Rotation with replay detection, below | `auth.spec.ts` |
| Access after sign-out | Session checked on every request | `auth.spec.ts` |
| Password guessing | 10 tries per account and address in 15 minutes, 100 per account from anywhere, 60 logins per address per minute | `auth.spec.ts` |
| Finding out who has an account by logging in | Same answer either way, and a hash is computed either way | `auth.spec.ts` (the answer, not the timing) |
| Spoofed address to dodge limits | `X-Forwarded-For` ignored unless `TRUST_PROXY_HOPS` says how many proxies exist | `http.spec.ts` |
| Client changing what it does not own | Strict schemas reject unknown fields; the user id comes from the token only | `profile.spec.ts` |
| Rewriting history | `audit_logs` rejects update, delete and truncate | `migrations.spec.ts` |
| Endpoint left open by mistake | Authentication and rate limits are global; routes opt out | |

### Refresh token replay

The server keeps hashes of the current secret and the one before it.

- The current secret rotates normally.
- The previous secret is accepted too, because mobile networks lose responses and the client then has nothing else to
  send. It replaces the current secret, which was never used.
- Anything else ends the session and is logged.

If a thief uses the previous secret, the owner's token no longer matches either hash, and the owner's next refresh ends the
session for both.

## Known gaps

| Gap | Needed by |
| --- | --- |
| No email verification, password reset or password change. Needs an email provider | Closed test |
| No account deletion. Apple and Google both require it, and audit records must be reconciled with privacy law | Store submission |
| Registration reveals whether an email is taken. Fixing it needs email verification | Closed test |
| Client keeps tokens in memory only, so players sign in at each launch. Needs iOS Keychain and Android Keystore | Closed test |
| Look-alike display names across scripts, and offensive names | Chat (Phase 3) |
| A targeted player can be kept out by 100 failed logins per 15 minutes from many addresses | Open beta |
| Expired sessions and old audit rows (which contain IP addresses) are never deleted | Open beta |
| No TLS termination configured. Shipping clients refuse `http://` | First deployment |
| Age rating and regional rules on simulated finance and trading not reviewed | Store submission |

## Rules for contributors

- Secrets come from the environment. `.env` is ignored by Git; `.env.example` holds no secret.
- Never log request bodies, tokens or passwords. The client follows the same rule.
- An admin endpoint needs a role check and an audit record in the same transaction.
- A migration is not finished until its down section works.

`package.json` overrides `glob` and `minimatch` to versions without known advisories. Both are used only by command-line
tools. Remove the overrides once `node-pg-migrate` and `@nestjs/cli` depend on fixed versions.
