# Architecture

```
 Unreal client ──HTTPS──▶  API (NestJS modular monolith) ──▶ PostgreSQL   source of truth
      │                          ▲          └──────────────▶ Redis        rate limits; later presence, pub/sub
      │ UDP (Phase 3)            │ service credentials (Phase 3)
      └────────────────▶  Unreal dedicated servers
```

Solid today: client code, API, PostgreSQL, Redis. Dedicated servers, WebSockets, the Next.js admin panel, object storage,
Nginx and monitoring arrive in the phase that needs them ([ROADMAP.md](ROADMAP.md)).

## Rules that everything follows

1. **The backend decides.** The client sends intentions ("save this outfit", later "buy this property") and shows what the
   backend confirmed. It never sends a balance, a price or an owner.
2. **PostgreSQL is the only source of truth.** Losing Redis must lose nothing that matters.
3. **Game rules are data.** Code says how a rule works; configuration says how much.
4. **One deployable until measurements say otherwise.** Modules talk through services inside one process.

## Backend

| Module        | Responsibility                                                                   |
| ------------- | -------------------------------------------------------------------------------- |
| `config`      | Validates the environment at startup; the process refuses to start if it is wrong |
| `auth`        | Registration, login, token rotation. Its guard protects every route not marked `@Public()` |
| `rate-limit`  | Limits every route per network address unless it opts out                        |
| `profile`     | Display name, appearance, settings                                               |
| `audit`       | Append-only security log, written in the same transaction as the action          |
| `common`      | One error format, one validation pipe                                            |

Protection is opt-out: a forgotten decorator leaves an endpoint closed, not open.

### Decisions

| Decision | Why |
| --- | --- |
| Hand-written SQL migrations with Kysely, not Prisma | The ledger will need deferred constraint triggers, `SELECT … FOR UPDATE` and append-only triggers. SQL expresses these directly; Kysely still type-checks queries. |
| Short-lived JWT **and** a session lookup on each request | The lookup is one primary-key read and makes sign-out and bans immediate. The JWT lets dedicated servers verify players later without a shared database. |
| Optimistic version number on the profile | Two devices can be signed in. The second save is refused and given the current state, so nothing is silently overwritten. |
| Rate limiting fails closed | Without Redis there is no brute-force protection, so requests are refused rather than left unprotected. |

## Client

One Unreal module, C++ first. Blueprints subclass and configure.

| Folder        | Responsibility                                                                     |
| ------------- | ---------------------------------------------------------------------------------- |
| `World`       | Test apartment, doors, lights. `ApartmentLayout` is free of engine types           |
| `Interaction` | `IRealtyInteractable` and the component that finds and uses it                     |
| `Character`   | Movement, cameras, input                                                           |
| `Online`      | `URealtyApiClient`, the only code that talks to the backend                        |
| `UI`          | Login screen and HUD                                                               |

**Adding an interactable object:** implement the four functions of `IRealtyInteractable` on an actor with WorldDynamic
collision. Nothing else changes. Doors and light switches are the two examples.

**Why `ApartmentLayout` has no engine types:** its tests run in seconds on any machine. They flood-fill the plan with the
player's real capsule and prove that every room can be entered, whichever way the doors stand.

**Not networked yet.** Interaction goes through `URealtyInteractionComponent::Interact()` alone, so Phase 3 has one place
to add a server call and its checks.

## Repository layout

`realty-life/` shares a repository with an unrelated Netlify starter and depends on nothing in it. It should move to its
own repository before binary assets arrive: Unreal content needs Git LFS, and a web deployment should not clone it.
`git subtree split --prefix=realty-life` keeps its history.
