# Roadmap

A phase starts when the one before it meets its exit test. "Done" means built and tested, not written.

## Phase 0: foundation (current)

| Item | State |
| --- | --- |
| Backend, migrations, health checks, container image | **Done** |
| Registration, login, token rotation, sign-out | **Done** |
| Save and reload the player profile | **Done** in the backend |
| Apartment plan: every room reachable, doors clear, no way out | **Done**, tested without the engine |
| Unreal project: character, cameras, touch input, doors, lights, login, HUD | **Written, never compiled** |
| Client against the backend | **Not run** |
| Android and iOS builds | **Not started** |
| Settings screen for camera sensitivity (the backend stores it, the client applies it) | Not started |
| Skeletal mesh and animation instead of a cylinder | Not started |

**Exit test:** on a real Android phone and a real iPhone, a new player creates an account, walks through all six rooms,
opens every door, switches a light, changes outfit, closes the game, signs in again and sees the same outfit, at a steady
30 FPS.

**Next:** compile the client ([BUILD_GUIDE.md](BUILD_GUIDE.md)). Nothing in Phase 1 should start before it runs: every
further system would rest on unproven code.

## Phase 1: the core loop

One district, ten properties, listings, NPC customers, purchase and sale. The ledger and idempotency from
[DATABASE.md](DATABASE.md) come first, because purchases depend on them.

Settle first: property scarcity ([GDD.md](GDD.md)).

**Exit test:** the critical financial tests pass, including concurrent ones, and five people who did not build the game
choose to do a third showing without being asked.

## Phase 2: money with consequences

Banking, loans, credit score, renovation, rentals, career, offices.

**Exit test:** a simulation of 1,000 players over 90 game days shows no runaway inflation and no loop that prints money.

## Phase 3: online

Dedicated servers (these need an Unreal source build or a build with server targets), shared district, private instances,
chat with moderation, friends, trading, showing properties to other players.

**Exit test:** the critical multiplayer tests pass, and measured cost per concurrent player is known and affordable.

## Phase 4: breadth

More districts, companies, vehicles, construction, cosmetics shop, admin panel beyond the moderation tools of Phase 3.

## Phase 5: release

Security audit by someone outside the team, load tests, store requirements including account deletion, release candidate.
