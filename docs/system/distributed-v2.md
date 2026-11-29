# Distributed version 2 — bet-herox

Version 1 is the model in [../domain/v1/README.md](../domain/v1/README.md). That model was one process and one MySQL database. Version 2 is the running model. The full reading is [../domain/v2/README.md](../domain/v2/README.md). This file wins on the service cut, on which state is an event stream, and on which process is a saga. It keeps the same business, the same contexts, and the same game words.

The game words stay in [../domain/v2/ubiquitous-language.md](../domain/v2/ubiquitous-language.md). Saga, outbox, projection, and idempotency key are mechanism words. They are not new game words.

## 1. What changes from version 1

Version 1 keeps an immediate result by committing both sides in one database transaction. [../domain/v1/tactical-design.md](../domain/v1/tactical-design.md) lists those operations under "Immediate results across aggregates". The running reading of the same operations is [../domain/v2/tactical-design.md](../domain/v2/tactical-design.md).

Version 2 gives each service its own database. A transaction stops at that database. A result that crosses a service becomes a process. The process may sit in an intermediate state. It finishes by writing the local fact, or by compensating.

| Version 1 commit | Version 2 process |
|---|---|
| `placeStake` debits and inserts the stake in one transaction | Saga. A unique saga row `(matchId, accountId)` is inserted before `debit` with key `stake:{matchId}:{accountId}`. On success, append `StakePlaced`. Refund only when that fact is absent from the stream |
| `settle` credits the winners and marks `Settled` in one transaction | Choreography. House betting appends `RewardsPaid` and the outbox row together. Ledger credits each payout with key `payout:{matchId}:{accountId}` |
| `levelUp` debits the fee and raises the level in one transaction | Saga. Another account is refused first. A unique saga row `(ownedHeroId, currentLevel)` is inserted before `debit` with key `level-up:{ownedHeroId}:{currentLevel}`. On success, write `OwnedHeroLeveled`. Refund only when that fact is absent |
| `challenge` saves both heroes and the challenge row in one transaction | One local transaction in roster. It locks both hero rows at the version that was read, writes the challenge row, and writes both Elo numbers. A changed version writes nothing |
| `levelUpGem` updates both stacks in one transaction | One local transaction in roster updates both stacks |
| Login grant calls `openIfMissing`, then `credit(100)`, in this process | Same order, calling the ledger API. If `credit` fails, the granted day is released. A balance already opened at 0 stays 0 |

`reveal`, `claim`, and `allocatePoints` stay inside one service. They do not call the ledger.

## 2. Services

Six services. Combat is not one of them.

| Service | Owns | Pattern | Talks to others by |
|---|---|---|---|
| Catalog | `Hero`. Publishes `PublishedHero` | Current state | A read API. Callers do not import the `Hero` class |
| Ledger | The balance of one `AccountId` | Event stream | A command API: `openIfMissing`, `debit`, `credit`. Each call carries an idempotency key |
| House betting | `HouseMatch` and its stakes. The 2-minute and 5-minute clock | Event stream, plus the `placeStake` saga | Ledger commands. An outbox for `BettingOpened`, `FightRevealed`, and `RewardsPaid` |
| Roster | `OwnedHero`, `Challenge`, `Gem` | Current state, plus the `levelUp` saga | Ledger commands. It consumes `RewardsPaid` |
| Account | Email, password hash, role, confirmation, address, and the granted day | Current state, plus the login-grant saga | Ledger commands |
| Notification | The socket emit | Consumer | It consumes `BettingOpened`, `FightRevealed`, and `RewardsPaid`. It emits `betting`, `matching`, and `reward` |

`simulate` stays a library inside house betting and inside roster. A fight has no stored stream. A network call would only add a hop to a pure function.

`AccountId` stays the number Account defines. Other services store the number.

## 3. Event sourcing

An event stream is the source of truth. The row a screen reads is a projection of that stream. An append carries the expected version of the stream. A conflicting version appends nothing and leaves the stream as it was.

Ledger and house betting use a stream. Catalog, roster, account, and notification keep the current row. Roster keeps a version on the owned-hero row so a concurrent write can be refused.

### Ledger

One stream for one `AccountId`.

| Event | Fact |
|---|---|
| `BalanceOpened` | A missing balance is now 0 |
| `Debited` | An amount was subtracted. The key is the caller's idempotency key |
| `Credited` | An amount was added. The key is the caller's idempotency key |

A command reads the snapshot and the expected stream version in one local transaction. It does not fold the whole stream to decide. The stream is what rebuilds the snapshot.

A `debit` appends only when the snapshot amount is at least the debit and the expected version still matches. A `credit` appends only when a `BalanceOpened` is already on the stream. The same key on the same stream appends nothing the second time.

### House betting

One stream for one house match. Opening a stream also takes the lock of the match in play, in that same local transaction. A second match is not opened while one is `Open` or `Revealed`.

| Event | Fact |
|---|---|
| `BettingOpened` | The match is `Open`. The stream stores `winnerId`, `loserId`, the turn log, and the turn count. The outbox message for this event has the two public fighters and `openedAt`, and has no winner and no turn log |
| `StakePlaced` | One account has one stake on this match |
| `FightRevealed` | The phase is `Revealed`. The winner and the log published now are the ones stored at `open`. `reveal` does not simulate again |
| `RewardsPaid` | The phase is `Settled`. The payload lists each winning payout |

A second `StakePlaced` for the same account on that stream is refused. A second `RewardsPaid` appends nothing. `reveal` appends `FightRevealed` only when the current phase is `Open`.

The outbox row is the public message. It is not a copy of the stream event. `findStatistics` reads the house-betting projection of the fighters frozen at `BettingOpened`. It does not read the catalog table.

The clock stays in this service. It still reveals at 2 minutes and settles at 5 minutes.

### Roster

Roster has no event stream. The owned-hero row, the challenge row, and the gem stacks are current state. The owned-hero row has a version.

`claim` inserts the hero for that `accountId`. A unique `account_id` refuses a second hero. Two claims cannot open two rows.

`challenge` reads both hero rows, runs `simulate`, then in one local transaction locks those rows at the version it read. It writes the challenge row and both Elo numbers. A version that moved writes nothing, so a second challenge cannot record Elo from a stale pair.

`levelUpGem` updates the spent stack and the next stack in one local transaction. `drop` adds one level-1 gem once for a payout key. A retried `RewardsPaid` does not drop a second gem for that key.

## 4. Sagas

A saga is the process that finishes a result the ledger no longer shares a transaction with. The orchestrator stores the saga row in its own database. The states are `Started`, `Debited`, `Completed`, and `Compensated`.

The saga row is inserted before `debit`. A unique key refuses a second row while the first is `Started`, `Debited`, or `Completed`. The second request does not call the ledger and does not refund. A row that reaches `Compensated` releases that key, so a later attempt can start again.

A command to the ledger is idempotent. Recovery of a saga left in `Started` or `Debited` calls `debit` again with the same key, then reads the local fact:

| Local fact | Recovery does |
|---|---|
| Already recorded | Mark `Completed`. Do not refund |
| Absent, and the append is accepted | Append it and mark `Completed` |
| Absent, and the append is refused | `credit` the refund key and mark `Compensated` |

A refund runs only after that read shows the fact absent. A failed append, by itself, does not refund.

### Orchestrated

| Saga | Owner | Unique key | Steps | Refund key |
|---|---|---|---|---|
| `placeStake` | House betting | `(matchId, accountId)` | Refuse a stake the match does not allow. Insert the saga row. `debit` with `stake:{matchId}:{accountId}`. Append `StakePlaced` | `stake-refund:{matchId}:{accountId}` |
| `levelUp` | Roster | `(ownedHeroId, currentLevel)` | Refuse another account's hero. Insert the saga row. `debit` with `level-up:{ownedHeroId}:{currentLevel}`. Write the new level | `level-up-refund:{ownedHeroId}:{currentLevel}` |
| Login grant | Account | The granted day of that account | Claim the calendar day. `openIfMissing`. `credit(100)` with `login-grant:{accountId}:{day}` | None. Release the day when `credit` fails. Leave an opened 0 balance in place |

A failed `debit` stops the saga. No stake is appended, and the level is not raised.

### Choreography

`settle` is the choreographed saga. House betting appends `RewardsPaid` and writes the outbox row in one local transaction. The publisher then sends the public message. Ledger, roster, and notification consume it.

Ledger credits each listed payout with `payout:{matchId}:{accountId}`. A second delivery credits nothing. Roster runs `drop` once for that same key. Notification emits `reward`. None of the three writes the house-match stream.

## 5. Delivery

An event that leaves a service is written to an outbox table in the same transaction as the local commit. For house betting that commit is the stream append. For roster it is the current-state write. A publisher reads the outbox and sends it on the broker. Consumers are idempotent by the keys in section 4.

The outbox message for `BettingOpened` has no winner and no turn log. The stream keeps the stored result.

The events that leave house betting are still `BettingOpened`, `FightRevealed`, and `RewardsPaid`. `StakePlaced`, the roster facts, and the ledger events stay inside their service.

Catalog and ledger answer synchronous commands. House betting and roster call those commands from a saga. They do not read each other's tables.

## 6. What version 2 does not change

- The eleven traits, the blow, the stop before turn 20, and `simulate(home, away) → CombatResult`.
- `PublishedHero` as the catalog language. `story`, `guide`, and `skill` stay on the catalog read.
- Phases `Open → Revealed → Settled`. One house match in play. One stake per account. Payout `amount × 2`.
- One owned hero per account. Points are not negative and do not exceed level. The level-up fee is `2^(currentLevel + 1)`.
- A gem does not change stats. Drop chance 5%. `levelUpGem` spends stored gems whether or not the next level is gained.
- HTTP paths `/auth`, `/bets`, `/matches`, `/user-heroes`, `/elo-matches`, and `/heroes`.
- Socket names `betting`, `matching`, and `reward`.
- The login grant is still a rule with no domain of its own. Account is still the moment it runs.
