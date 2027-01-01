# API

Base address: `https://<PSE_DOMAIN>`. JSON in and out. A running server also describes itself at `/openapi.json` and `/docs` on the local port
(not reachable from the internet).

Errors look like `{"detail": "invalid_code"}`. `401` token missing or expired, `403` not allowed, `404` unknown, `422` input refused for good,
`429` too many requests, `503` try later (with `Retry-After` where known).

## Signing in

There is no registration. The phone makes a random secret (at least 32 characters), keeps it, and trades it for tokens. The server stores only its hash.

| Call | Limit | Does |
| --- | --- | --- |
| `POST /v1/auth/guest` `{device_secret, platform, app_version}` | 60 per 10 min and address | Signs in, creates the player on first use |
| `POST /v1/auth/refresh` `{refresh_token}` | 60 per 10 min and address | New tokens. Using an old refresh token again signs the player out everywhere |
| `POST /v1/auth/transfer-code` | 5 per hour | One-time code to move the shop to another phone |
| `POST /v1/auth/redeem-transfer-code` `{code, device_secret, platform}` | 10 per hour and address | Connects the new phone |
| `GET /v1/auth/sign-in` | 60 per minute | `{available, linked}`: which of `google` and `apple` the server offers, and which this player uses |
| `POST /v1/auth/sign-in/start` `{provider}` | 20 per hour | `{url, ticket}`. The game opens `url` in the phone's browser |
| `GET /v1/auth/sign-in/callback` (open) | 60 per 10 min and address | Google or Apple sends the browser here. The page shows a six-character code |
| `POST /v1/auth/sign-in/finish` `{ticket, code, device_secret, platform, take_over}` | 30 per hour | `linked`; `found` with level and day when this account already has a shop; with `take_over` then `restored` and its tokens |
| `DELETE /v1/auth/sign-in/{provider}` | 20 per hour | Removes the link |

The code on the page is there on purpose: without it, somebody could send their own sign-in link to a stranger and walk into the stranger's shop.
A ticket lives for 15 minutes and allows five tries.

`platform` is `android`, `ios` or `editor`. The answer holds `player_id`, `access_token` (60 minutes), `refresh_token` (180 days) and `created`.
All other calls need `Authorization: Bearer <access_token>`, unless marked open.

## Playing

**`POST /v1/sync`** (60 per minute) uploads operations made offline and returns the true state.

```json
{
  "config_version": 1,
  "base_revision": 4,
  "ops": [{"id": "0b4c...", "type": "buy", "ts": 1798400000, "uid": "a1", "product_id": "phone_basic",
           "condition": 71, "rarity": "common", "authentic": true, "defects": ["deep_scratches"], "price": 65}],
  "client_blob": "..."
}
```

- At most 500 operations. Each is applied once per player, however often it arrives. Unknown fields are refused.
- `results` answers each operation with `applied`, `duplicate` or `rejected` plus a reason such as `insufficient_cash`, `level_too_low`, `daily_cap`.
- `client_blob` keeps things without influence on money (current customer, display order). An outdated phone cannot overwrite a newer one.
- The reply also has `revision`, `state`, `config_version`, `server_time` and `min_app_version` (`PSE_MIN_APP_VERSION`; an older app asks its player to update).

**`GET /v1/save`** returns the same state without uploading, for a new phone.

**`GET /v1/config?have=<version>`** (open, 120 per minute) returns prices and limits, or `304` if the phone is up to date.

## Buying

**`POST /v1/purchases/verify`** (30 per minute) `{store: "google" | "apple", product_id, transaction_id, receipt}`

The server asks Google or Apple itself. `receipt` is Unity's unified receipt for Google; for Apple the transaction id is enough.

| Answer | Meaning for the phone |
| --- | --- |
| `granted` | Credited now. Take over `state`, then finish the purchase at the store |
| `already_granted` | Was credited before. Finish the purchase |
| `pending` | Payment is not complete. Ask again later |
| `422` | Refused for good (forged, other app, refunded, used by another player). Finish and tell the player |
| `503` | Store cannot be reached or credentials are not set up. Keep the purchase open, nothing is lost |

`GET /v1/purchases/history` lists purchases, `GET /v1/purchases/transactions` the last changes to the balance.

## Ads

**`GET /v1/ads/ssv`** (open) is called by AdMob, not by the phone. The signature is checked with Google's public keys. `user_id` is the player
number, `custom_data` the one-time number of the reward. An operation that claims gems for a video counts only with a matching callback.

## Statistics, privacy, state of health

| Call | Does |
| --- | --- |
| `POST /v1/analytics/events` `{events: [{id, name, ts, session, props}]}` | Up to 100 events. Sent only if the player agreed. Repeats are ignored |
| `GET /v1/me/export` | Everything stored about the player (3 per hour) |
| `DELETE /v1/me` | Deletes the player at once. Purchase records stay without a link to a person |
| `GET /healthz`, `GET /readyz` | Process is up; database, migrations and Redis are usable. Open |
| `GET /privacy`, `/terms`, `/delete-account`, `/app-ads.txt` | Public pages, `?lang=en\|de\|tr`. `503` until the operator's details are in `.env` |

Events used by the game: `tutorial_started`, `tutorial_completed`, `customer_interaction`, `product_purchased`, `product_sold`, `fake_exposed`,
`deal_voided`, `tool_bought`, `shop_upgrade`, `level_up`, `day_ended`, `rewarded_ad_completed`, `interstitial_shown`, `iap_initiated`,
`iap_completed`, `iap_rejected`, `session_start`, `session_end`, `crash`.

## Dashboard

`/admin/` in a browser, user and password from `.env` (Basic auth over HTTPS, 5 tries per second at most). It shows players, returning players, income, the tutorial
funnel, negotiations, ads, crashes and flagged accounts.

| Call | Does |
| --- | --- |
| `GET /admin/config` | Current game settings |
| `PUT /admin/config` `{config, note}` | Checks and activates new settings |
| `POST /admin/config/{version}/activate` | Goes back to an older version |
