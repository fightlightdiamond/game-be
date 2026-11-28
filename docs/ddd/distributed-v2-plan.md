# Version 2 plan

The target is [distributed-v2.md](./distributed-v2.md). Version 1 stays the running game until the step that replaces that piece. Do not open a step until the step before it meets its done line.

Stand the service bases up first. Then move one business onto the service that already owns its database. A caller moves only after the service it calls is already serving. Combat stays a library. Roster, catalog, account, and notification do not become event streams.

## Step 1. Service bases

Six apps, six databases, no game rules. The monolith still serves the game.

| App | Database | Base contract |
|---|---|---|
| `catalog` | Catalog tables, empty | Read API that will return `PublishedHero` |
| `ledger` | Ledger tables, empty | Command API: `openIfMissing`, `debit`, `credit`, each money command carrying an idempotency key |
| `house-betting` | House-betting tables, empty | Will publish `BettingOpened`, `FightRevealed`, `RewardsPaid` |
| `roster` | Roster tables, empty | Will call ledger and consume `RewardsPaid` |
| `account` | Account tables, empty | Will call ledger for the login grant |
| `notification` | None of its own business tables | Will consume the three public events and emit `betting`, `matching`, `reward` |

Each app boots on its own database. A shared contract package holds `AccountId`, the ledger command shape, `PublishedHero`, and the public payloads. The public `BettingOpened` payload has no winner and no turn log. No app reads another app's tables.

Done when all six apps start, the monolith tests still pass, and no game rule has moved.

## Step 2. Catalog

Move the hero read into the catalog app. The app serves `PublishedHero`. `story`, `guide`, and `skill` stay on that app's own read.

The monolith stops reading the catalog tables for a published hero. It calls the catalog API. House betting and roster still live in the monolith.

Done when a published hero comes from the catalog app, and the monolith has no catalog query.

## Step 3. Ledger

Build the stream in the ledger app. Then the monolith stops writing `accounts.balance`.

- One stream per `AccountId`. Events are `BalanceOpened`, `Debited`, and `Credited`. Each `Debited` and `Credited` stores the caller's idempotency key.
- A snapshot stores the current amount and the stream version. A command reads both in one local transaction and appends only when the version still matches. It does not fold the stream to decide.
- `openIfMissing` appends `BalanceOpened` at 0 when the stream has no balance. An existing balance appends nothing. Its key is `open:{accountId}`.
- `debit` appends only when the snapshot is at least the amount. The same key appends nothing the second time and returns success.
- `credit` appends only when `BalanceOpened` is already on the stream. The same key appends nothing the second time.
- Seed an existing balance as `BalanceOpened` then `Credited` with key `seed:{accountId}`. A null balance gets no event.

Login, `placeStake`, `settle`, and `levelUp` call this API. They no longer update `accounts.balance`. The saga rows for stake and level-up are still the next steps. This step only makes the money call remote and idempotent.

Done when two concurrent debits cannot drive the snapshot negative, a repeated key does not move it, a credit on a missing balance appends nothing, a rebuilt snapshot matches the stream, and the monolith no longer writes `accounts.balance`.

## Step 4. House betting

Move the match, the stake, and the clock into the house-betting app. `simulate` is the library inside this app. The 2-minute and 5-minute delays stay here.

- One stream per match. Opening it takes the in-play lock in the same local transaction. A second match does not open while one is `Open` or `Revealed`.
- The stream's `BettingOpened` stores `winnerId`, `loserId`, the turn log, and the turn count. The outbox message stores the two public fighters and `openedAt`, and stores no winner and no turn log.
- `reveal` appends `FightRevealed` only from `Open`, using the result already on the stream.
- `placeStake` is the saga in this app. Insert the saga row before `debit`. The unique key is `(matchId, accountId)` while the state is `Started`, `Debited`, or `Completed`. `Compensated` releases the key. `debit` uses `stake:{matchId}:{accountId}`. Refund with `stake-refund:{matchId}:{accountId}` only after a read shows `StakePlaced` absent and the append refused. Recovery of `Started` or `Debited` reuses that debit key, then applies the same read.
- `settle` appends `RewardsPaid` and the outbox row in one local transaction. It does not credit. The publisher sends the message. Ledger credits each payout with `payout:{matchId}:{accountId}`.
- `findStatistics` reads the fighters frozen at `BettingOpened`.

Done when a second open does not start a match, two concurrent stakes debit once and append one `StakePlaced` without refunding it, a refused append refunds once, reveal does not simulate again, and a replayed `RewardsPaid` does not credit twice.

## Step 5. Roster

Move the owned hero, the challenge, and the gems into the roster app. `simulate` is the library inside this app. Roster does not gain a stream.

- The owned-hero row has a version. `claim` is refused by a unique `account_id`.
- `challenge` locks both hero rows at the version it read, then writes the challenge row and both Elo numbers. A moved version writes nothing.
- `levelUp` is the saga in this app. Refuse another account first. Unique key `(ownedHeroId, currentLevel)` while the state is `Started`, `Debited`, or `Completed`. `debit` uses `level-up:{ownedHeroId}:{currentLevel}`. The fee stays `2^(currentLevel + 1)`. Refund with `level-up-refund:{ownedHeroId}:{currentLevel}` only when the new level is absent and the write is refused. Recovery reuses that debit key.
- `levelUpGem` updates both stacks in one local transaction.
- `drop` consumes `RewardsPaid` and adds one level-1 gem once for the payout key.

Done when two claims leave one hero, two challenges that read the same version leave one Elo pair, two level-ups from the same level debit once and raise the level by 1, and a replayed payout does not drop a second gem.

## Step 6. Account

Move registration, login, the password hash, the role, the address, and the granted day into the account app.

- Claim the day, call `openIfMissing`, then `credit` with `login-grant:{accountId}:{day}`.
- A failed credit releases the day. A balance already opened at 0 stays 0.
- A repeated credit key does not add 100 again.

Done when the first login of a day credits 100 once, a second login that day does not, and a failed credit allows the grant to run again.

## Step 7. Notification

Notification consumes `BettingOpened`, `FightRevealed`, and `RewardsPaid` from the broker. It emits `betting`, `matching`, and `reward`. It does not open, reveal, or settle a match.

Done when a replayed message does not emit a second time for the same event, and the three socket names are unchanged.

## What stays in place through every step

- HTTP paths `/auth`, `/bets`, `/matches`, `/user-heroes`, `/elo-matches`, and `/heroes`.
- The eleven traits, the blow, the stop before turn 20, and `simulate(home, away) → CombatResult`.
- Phases `Open → Revealed → Settled`, one stake per account, payout `amount × 2`, one owned hero per account, and a gem that does not change stats.
