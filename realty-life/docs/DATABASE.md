# Database

PostgreSQL 17. Schema changes are SQL files in `backend/migrations`, each with an up and a down section. Tests apply,
revert and re-apply all of them on every run.

## Existing schema

```
users 1──* sessions
users 1──1 player_profiles 1──1 characters
audit_logs  (refers to users by id, without a foreign key)
```

| Table             | Holds                                         | Worth knowing |
| ----------------- | --------------------------------------------- | ------------- |
| `users`           | Email, Argon2id password hash                 | Email is stored lower-case, enforced by a check |
| `sessions`        | One row per signed-in device                  | Holds hashes of the current and previous refresh secret, never the secrets |
| `player_profiles` | Display name, camera settings, `version`      | Name is unique ignoring case; `version` is the optimistic lock |
| `characters`      | Appearance option ids                         | Valid ids live in `backend/config/character-catalog.json` |
| `audit_logs`      | Security events                               | A trigger rejects update, delete and truncate. No foreign key, so records outlive accounts |

## Planned: money and property (Phases 1 and 2)

Design only. Written down now because these rules are expensive to retrofit.

**Money** is `bigint` in the smallest unit. No floats or numerics, in the database, the API or the client.

**Ledger.** `ledger_accounts` has one row per player, company, bank and named source or sink. `financial_transactions` has
one row per event. `ledger_entries` has signed amounts that belong to a transaction and an account.

- Entries of a transaction sum to zero, enforced by a deferred constraint trigger at commit.
- Entries and transactions are append-only. Mistakes are corrected by a reversing transaction.
- `ledger_accounts.balance` is updated in the same transaction as its entries. Player accounts have
  `CHECK (balance >= 0)`. A scheduled job recomputes balances from entries and raises an alert on any difference.

**Idempotency.** Every financial request carries a client-generated key, unique per player. The key, a hash of the request
and the response are stored in the same transaction as the effect. A repeat returns the stored response. The same key with
a different request is refused.

**Concurrency.** Lock rows with `SELECT … FOR UPDATE` in one fixed order: property, then ledger accounts by ascending id.
The fixed order prevents deadlocks; the lock on the property prevents selling it twice.

**Ownership.** `properties.owner_id` changes only together with a new row in `property_ownership_history` that references
the financial transaction. A partial unique index allows one active listing per property.

Remaining entities by phase: listings, offers, contracts, NPC profiles (1); banks, loans, loan payments, rentals,
renovations, player statistics, companies (2); friendships, conversations, messages, notifications, world instances (3).

## Backup and restore

With the Compose database running, from `realty-life/infra`:

```bash
docker compose exec -T postgres pg_dump -U realty -Fc realty_life > realty_life.dump
docker compose exec -T postgres createdb -U realty realty_life_restored
docker compose exec -T postgres pg_restore -U realty -d realty_life_restored --exit-on-error < realty_life.dump
```

Both directions have been run against this schema. Production additionally needs continuous WAL archiving for point-in-time
recovery: losing a day of trades is not acceptable once players own things.
