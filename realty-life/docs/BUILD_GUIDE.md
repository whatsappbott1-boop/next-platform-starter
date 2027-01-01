# Build guide

## Backend

Needs Node 22 and Docker. From `realty-life/`:

```bash
docker compose -f infra/docker-compose.yml up -d     # PostgreSQL and Redis
cd backend
cp .env.example .env                                 # then set JWT_SECRET; the file says how
npm ci
npm run migrate up
npm run start:dev                                    # http://localhost:3000
```

| Command | Does |
| --- | --- |
| `npm test` | All tests, against real PostgreSQL and Redis. Recreates the databases `realty_life_test` and `realty_life_test_migrations`; other databases are not touched |
| `npm run typecheck`, `npm run lint`, `npm run format:check` | Static checks |
| `npm run migrate down` | Reverts the latest migration |

To run the API in a container as well, with its migrations:

```bash
JWT_SECRET=… docker compose -f infra/docker-compose.yml --profile api up -d --build
```

## Client tests without Unreal

Needs CMake and a C++20 compiler with sanitizers. From `realty-life/client/Tests/Native`:

```bash
cmake -S . -B build && cmake --build build && ctest --test-dir build --output-on-failure
```

## Unreal client

> **The client has never been compiled.** It was written without access to Unreal Engine or Epic's documentation site, so
> expect some errors on the first build. The checks below say where they are most likely.

Needs Unreal Engine 5.8 with its C++ toolchain (Visual Studio 2022, Xcode, or the Linux toolchain).

1. Right-click `client/RealtyLife.uproject`, choose *Generate project files*, and build *Development Editor*.
2. Start the backend, open the project, press *Play*.

There are no content files. `ARealtyGameMode` builds the test apartment in code on an empty engine map.

### First-run checklist

| Check | If it fails |
| --- | --- |
| Target files accept `BuildSettingsVersion.V6` | Use the version the build tool suggests |
| `/Engine/Maps/Entry` loads, and the apartment appears | Save an empty map and set it in `DefaultEngine.ini` |
| Walls and furniture have different colours | `BasicShapeMaterial` may no longer have a `Color` parameter |
| Looking up looks up, and speed feels right | `bEnableLegacyInputScales`, `MouseDegrees`, `StickDegreesPerSecond` |
| On a phone, sticks appear and HUD buttons respond while a stick is held | Input mode in `ARealtyPlayerController::ShowGame`, and `DefaultTouchInterface` |
| Doors open away from you from both sides | `ARealtyDoor::Interact_Implementation` |
| An outfit change survives signing out and in | Log category `LogRealtyLife` |
| Materials and the touch interface still work in a packaged build | Engine assets may be missing from the cook |

### Android

Install the SDK through *Platforms > SDK Management > Android* (Turnkey). Connect a phone with USB debugging and run
`adb reverse tcp:3000 tcp:3000`, so that the phone's `127.0.0.1:3000` is your computer. Then package from *Platforms >
Android*.

Before any store upload, replace the placeholder package name in `DefaultEngine.ini`; it is permanent. Also check the
target SDK that Google Play currently requires.

### iOS

Needs a Mac with Xcode, and an Apple developer account. An iPhone cannot reach `127.0.0.1` on the Mac, and iOS blocks
plain HTTP, so point `ApiBaseUrl` in `DefaultGame.ini` at an HTTPS address. Replace the placeholder bundle identifier.

### Compiling in a container or CI

Epic publishes Linux build images at `ghcr.io/epicgames/unreal-engine`. They are licensed: link your GitHub account to your
Epic account, accept the invitation to the EpicGames organisation, create an access token that can read packages, and
`docker login ghcr.io`. Then, from `realty-life/`:

```bash
docker run --rm -v "$PWD/client:/project" ghcr.io/epicgames/unreal-engine:dev-slim-5.8.4 \
  /home/ue4/UnrealEngine/Engine/Build/BatchFiles/Linux/Build.sh \
  RealtyLifeEditor Linux Development -project=/project/RealtyLife.uproject
```

This command is untested. Check which tags exist, and avoid `dev-slim-5.8.1`, which has been
[reported](https://forums.unrealengine.com/t/5-8-1-dev-slim-container-includes-a-uba-file-that-decompresses-to-1tb-file-on-disk/2742819)
to unpack to about 1 TB. It proves that the code compiles, not that it plays; that needs a screen and a phone.
