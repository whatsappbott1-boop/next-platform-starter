# Architecture

## The short version

The rules of the game live in one place as plain C# without Unity. The phone uses them directly, and the server has an exact Python copy.
Every change to money or goods is a small, numbered **operation**. The phone applies it at once, so the game works offline, and sends it
later. The server replays the same operation with the same rules and decides what is true.

```
 Phone                                                        VPS (Docker Compose)
 ┌──────────────────────────────────────────┐                 ┌────────────────────────────────┐
 │ UI (UI Toolkit)   World (3D, customers)  │                 │ nginx: TLS, rate limits        │
 │        │  IPlatform        │ IWorld      │     HTTPS       │   │                            │
 │        └────── App.cs ─────┘             │  /v1/sync ────▶ │ FastAPI: same rules in Python  │
 │                 │                        │                 │   │            │               │
 │ Core: Ledger, Negotiation, Encounter,    │ ◀── state ───── │ PostgreSQL    Redis            │
 │       SyncEngine, SaveStore (no Unity)   │                 │ (truth)       (limits, codes)  │
 └──────────────────────────────────────────┘                 └────────────────────────────────┘
          │ AdMob, UMP consent                                  ▲ Google Play / App Store receipts
          │ Unity IAP                                           ▲ AdMob reward callbacks
```

## Assemblies

| Assembly | Folder | Depends on | Job |
| --- | --- | --- | --- |
| `PawnShopEmpire.Core` | `Core/` | nothing but Newtonsoft.Json | Rules, saves, sync, API client. `noEngineReferences` keeps Unity out |
| `PawnShopEmpire.UI` | `Runtime/UI/` | Core | All pages. Reaches the 3D shop through `IWorld` and the device through `IPlatform` |
| `PawnShopEmpire.Game` | `Runtime/` | Core, UI, URP, Addressables, IAP, AdMob | `App.cs`, 3D world, ads, store, sound, network |
| `PawnShopEmpire.Editor` | `Editor/` | all | Imports, materials, prefabs, scene, player settings, builds |

`UI` and `Core` run outside Unity as well. That is how the tests and page previews work without a licence.

## Economy

- `Ledger.Apply(config, state, operation)` is the only code that changes money, goods, level or missions. It uses whole numbers only, so
  C# and Python cannot round differently. `core-tests/vectors` holds recorded games that both versions must reproduce exactly.
- An operation has a UUID. The server stores it with a unique key, so a repeated upload never counts twice.
- The phone keeps confirmed state and open operations apart. After a sync it takes the server's state and applies what is still open on top.
- The server rejects what the rules forbid (too expensive, wrong level, deals faster than a person can play, rewards claimed twice). The phone
  then drops that operation, and the player sees the corrected balance.
- **Gems and paid goods never come from an operation of the phone.** Purchases are granted only by `/v1/purchases/verify` after the server has
  asked Google or Apple. Gems from ads need AdMob's signed callback to the server (`ads.require_ssv`).
- Offline play is accepted for 30 days (`PSE_OFFLINE_GRACE_DAYS`).

What a hacked phone can still do: invent plausible trades within the speed limits. That yields in-game cash, never gems or paid goods.
Closing this too would need every customer generated on the server, which would end offline play. Suspicious accounts are flagged in the dashboard.

## Settings from the server

`Resources/Config/economy.json` holds every price, chance and limit and ships with the app. The server stores versions of the same file.
The dashboard activates a new one, phones fetch it at the next start, and operations made under the previous version stay valid for 14 days.

## 3D shop

- One generated shop mesh set, ten camera positions with a portrait and a landscape framing each. Views of the shelves are computed from the
  places of the goods: one piece of furniture at a time in portrait, a whole row in landscape. The camera is composed for the part of
  the screen that the panels leave free, by shifting the projection instead of cropping.
- Upgrades are extra objects that switch on per level.
- **Light is baked by our own script** (`asset-pipeline/bake.py`, Cycles), not in the Unity editor. Reason: build servers have no graphics
  card. Unity gets two HDR lightmaps, one ambient probe per camera position and two reflection cubes; `BakedLight.cs` applies them. A single
  lamp stays live for highlights and the shadows of people and goods.
- Customers and goods come from Addressables through `PrefabPool`; both have two detail levels.
- `QualityService` picks Low or High from memory, GPU and processor, and lowers the render resolution (to 60 % at most) while the frame rate is too low.

## Interface

UI Toolkit, built in C# and styled by `Game.uss`. Two layouts, not one stretched: portrait puts panels at the bottom, landscape at the side.
Text comes only from the language tables. Pages are checked in 11 shapes from 4:3 tablets to 21:9 phones, with notches and in all languages.

## Decisions worth knowing

| Decision | Why |
| --- | --- |
| Guest account with a device secret, no login page | Fewest hurdles at first start and no email to protect. A transfer code moves the shop to a new phone; Google or Apple can be linked for the same purpose |
| JWT for an hour plus rotating refresh tokens | A stolen refresh token stops working once it has been used |
| Purchases stay *pending* at the store until the server has credited them | A crash or dead connection cannot eat a purchase; the store repeats it at the next start |
| Two database users | The API account cannot change tables; only the migration container can |
| Redis holds no lasting data | It can be wiped at any time |
| Everything visible is generated by scripts | No licence questions, one consistent scale and style, small changes stay cheap |
