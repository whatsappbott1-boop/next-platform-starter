# Database

PostgreSQL 17. The definition is `backend/app/models.py`, changes go through Alembic (`backend/alembic/versions`).
Two users: `pse_owner` changes tables (migration container only), `pse_app` reads and writes rows (API).

| Table | Key | Holds |
| --- | --- | --- |
| `users` | `id` (uuid) | Player number, first and last visit, `banned` |
| `user_devices` | `id`; `secret_hash` unique | Phones of a player. Only the hash of the secret |
| `user_identities` | `provider, subject_hash` | Google or Apple account that leads to this player. Only a hash of the provider's number, no name or email. For Apple also the token that ends the connection when the account is deleted |
| `refresh_tokens` | `id`; `token_hash` unique | Hash, expiry, time of use |
| `player_profiles` | `user_id` | `revision`, `client_blob`, `flagged`. This row is locked for every change to a player's money |
| `player_currencies` | `user_id` | `cash`, `gems`, both checked to be zero or more |
| `player_progress` | `user_id` | `level`, `xp`, `reputation`, `day`; upgrades, tools, missions and so on in `details` (jsonb) |
| `player_inventory` | `user_id, uid` | Goods in stock with condition, rarity, authenticity, faults, value, cost |
| `transactions` | `id`; `user_id, op_id` unique | Every accepted operation with its effect on cash and gems. Never changed. The unique pair stops double counting |
| `purchase_receipts` | `id`; `store, transaction_key` unique | Verified purchases. One receipt counts once in the whole game. `user_id` becomes empty when the player deletes the account |
| `ad_verifications` | `transaction_id`; `nonce` unique | Callbacks from AdMob, `consumed` once claimed |
| `daily_rewards` | `user_id, reward_date` | One login reward per day |
| `missions` | `user_id, mission_date, mission_id` | Claimed missions |
| `game_configurations` | `version` | Game settings. At most one row is `active` |
| `analytics_events` | `id` | Play statistics with consent |

`transactions`, `daily_rewards`, `missions` and `purchase_receipts` protect rewards twice: the rules refuse a repeat, and if they ever failed, the key would.

Deleting a row in `users` deletes everything that belongs to the player (`ON DELETE CASCADE`), except purchase records.
`backup.sh` also removes statistics older than `PSE_ANALYTICS_RETENTION_DAYS` (400).

## Changing the schema

    cd backend
    alembic revision --autogenerate -m "what changes"   # read the file before you use it
    alembic upgrade head && python -m pytest

`deploy.sh` makes a backup before it migrates. Add columns with a default first and remove old ones in a later release, so that a rollback stays possible.
