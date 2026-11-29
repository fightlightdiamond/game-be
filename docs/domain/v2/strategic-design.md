# Strategic Design — bet-herox

Version 2. Copied from [../strategic-design.md](../v1/strategic-design.md) and edited where a result crosses a service. The parent file stays version 1. The words are in [ubiquitous-language.md](./ubiquitous-language.md). That file wins on the word. [concepts.md](./concepts.md) wins on whether a named thing is a concept, data, or a rule. The service cut, the streams, and the sagas are also stated in [../distributed-v2.md](../../system/distributed-v2.md). If this file and that one disagree about the cut, that file wins. This file wins on which context owns a fact.

## 1. The business

bet-herox is a game in which players watch two heroes fight and stake on the winner. The main loop:

1. The system picks two distinct catalog heroes and simulates the fight. The fight stops on a knockout or when the turn number reaches 20.
2. The result stays hidden for 2 minutes. Players place stakes while that window is open.
3. The fight is revealed, including the turn log and the winner, and stays on screen for 3 minutes.
4. At 5 minutes the winning stakes pay `amount × 2`. The next match starts when this one settles. Only one house match is in play at a time.

Supporting loops that already have code:

- Ranked challenge between two heroes owned by players, scored with Elo.
- A gem may drop for a winning stake, then that gem can be leveled in storage. A gem does not change stats.

## 2. Domain and subdomains

A domain is one slice of the business, plus the concepts of that slice, plus the rules attached to those concepts. A rule is an invariant, a formula, or a legal state transition. A concept that receives no rule is data, not a domain.

Identify a domain in this order: choose one business slice, name its concepts, attach rules to those concepts.

Invest by how much the rules differentiate the product, not by how many tables the slice has.

### Core domain

**Combat** is the only core domain. Its concepts are `Fighter` (input data), `Trait`, and `CombatResult` (output data). Combat reads the first and writes the second. The rules sit in `Trait` and the turn loop, not in those two values. The rules are the 11 traits, the blow, turn order by speed, and the stop before turn 20. The formulas are in [concepts.md](./concepts.md). House betting and ranked challenge both call this domain. A trait change is a rule change for both callers. Combat does not import stakes, Elo, or accounts.

### Supporting domains

These slices have their own rules. They are not the core. House betting and roster sit closest to it, because they attach money or Elo to a `CombatResult`.

| Domain | Business slice | Concepts | Rules |
|---|---|---|---|
| House betting | Stake on the winner of a hidden fight | `HouseMatch`, `Stake` | One stake per account per match, on one of the two catalog heroes. The window is open for 2 minutes, the reveal lasts 3 minutes, settlement is at 5 minutes, and the next match starts then. Stake only while the window is open. Payout = `amount × 2` for the winning catalog hero. Phases move `Open → Revealed → Settled`. The stored simulation stays complete while the public view hides it |
| Roster and rank | Raise the one owned hero and rank it | `OwnedHero`, `Challenge`, `Gem` | One owned hero per account, claimed from the catalog. Allocated points do not exceed level, and they set the five stats by the formulas in concepts.md. Level-up fee is `2^(currentLevel + 1)`, then level increases by 1. Elo starts at 1600. Challenge updates both Elo numbers with `kFactor` 20. A gem drops at 5% when `RewardsPaid` lists a winning stake, and it can be leveled in storage. The drop does not wait for the ledger credit. A gem does not change stats |

Gems are part of roster. A drop listens to `RewardsPaid`. It is not a rule of the match.

### Reference data

`Hero` in the catalog is a name and base stats. The trait name is that hero name. No invariant, formula, or state transition attaches to that row. It is source data for Combat. House betting and roster read it and freeze a `Fighter` when a simulation starts. It is not a domain and it has no aggregate. Outside the catalog, do not call an owned hero or a fighter a `Hero`.

### Generic domain

**Ledger** is a generic domain. The concept is `Balance`. A balance never goes negative. `debit` fails when the amount is greater than the balance. `credit` adds an amount only when a balance already exists. The `×2` payout and the level-up fee are rules of the domain that names the amount. The ledger only receives that amount.

The write is an append on the stream of that `AccountId`. `debit` appends only when the snapshot is at least the amount. `credit` appends only when a balance already exists. The same idempotency key appends nothing the second time. A refused command stores no key.

### Technical capabilities

These have no business rule. Wrap a library.

| Capability | Use | Holds no rule for |
|---|---|---|
| Account | Passport, JWT, bcrypt, email confirmation, address | Balance, heroes, stakes. Login is the moment the daily grant runs. That grant is not an account rule |
| Notification | Socket.IO | When a match opens, is revealed, or is settled. It does not run the match clock. Mail confirmation stays on Account. The granted day stays with the login grant |

### A rule with no domain

**Daily login grant** is not a domain and has no context. On a successful login, if that account has not been granted for the current calendar day in `Asia/Ho_Chi_Minh`, ensure a `Balance` exists (create it at 0 when it does not) and call ledger `credit(100)`. Later logins on the same day do not credit. The ledger does not know what a day or a login is.

## 3. Ubiquitous language

The language is [ubiquitous-language.md](./ubiquitous-language.md). One term, one meaning, one context. Method names are the verbs in that file. This document does not keep a second glossary.

The house-match phase is `Open`, `Revealed`, or `Settled`. Simulation finishes before the window opens. `reveal` publishes. It does not simulate again.

The public winner is hidden and the public turn log is empty while the match is `Open`. The internal `CombatResult` stays complete. Those two views do not share one getter.

## 4. Bounded contexts

Each context has one language. An aggregate is a consistency boundary inside one context. The roots and the invariants they keep are in [tactical-design.md](./tactical-design.md). This section does not design the classes.

### Combat — core domain, upstream

The language contains fighters, turns, traits, and results. Combat is the upstream of that language. House betting and roster conform. They call `simulate` and take `CombatResult` as combat defines it. They do not own or edit the fight rules, and they are not part of the core.

Inside: `Fighter`, `Trait` (11 hero names), `Turn`, `CombatResult`, a seedable random source.

Outside: accounts, money, stakes, Elo, the betting window.

Nothing is persisted. Nothing is published as a domain event. Two callers that pass the same seed get the same result. The caller does not mutate the input `Fighter`.

Used by the house match and by challenge.

### House betting — supporting, closest to the core

In this language, "match" means the house match.

Inside:

- `HouseMatch`: phase, two frozen `Fighter`s, the internal `CombatResult`, and whether the public view is still hidden.
- `Stake`: one `AccountId`, one match, the catalog hero id of one of the two fighters, `amount > 0`.

Rules:

- A match is created `Open`. `reveal` only from `Open`. `settle` only from `Revealed`. `Settled` accepts no further phase command.
- A stake is placed only while `Open`, on one of the two catalog heroes. One stake per account per match.
- `placeStake` is a saga in this context. The saga row is inserted before `debit`. The debit key is `stake:{matchId}:{accountId}`. On success, this context appends `StakePlaced`. A failed debit appends no stake. A refund runs only when that fact is absent from the stream.
- Settlement appends `RewardsPaid` and the public outbox row in one local transaction. It does not credit. The ledger credits each winning payout `amount × 2` with key `payout:{matchId}:{accountId}`.
- Reveal does not run the simulation again.
- One match lifecycle is 5 minutes, owned by this context. `open` at 0:00, `reveal` at 2:00, `settle` at 5:00. The next match starts when the previous one settles. `open` enqueues those two delays on this context's queue. A cron in this context only calls `open`, and `open` does not start a second match while one is `Open` or `Revealed`. The clock lease is granted by the etcd quorum. `FightRevealed` and `RewardsPaid` append only when the fencing token is at least the token stored for that match.

Outside: Elo, level, gems, email, JWT.

### Catalog — reference data, upstream

Inside: `Hero` rows (id, name, base stats). The trait name is that hero name. The name `Hero` is valid only in this context.

Outside: combat rules, stakes, ownership. There is no aggregate and no domain rule.

It publishes a catalog hero's stats. House betting and roster freeze those stats into a `Fighter` when a simulation starts. Pairing reads two distinct catalog heroes. It does not run combat.

### Roster and rank — supporting

In this language, "hero" means the one hero an account owns. Gems live here because a winning stake can drop one. A gem does not change the hero's stats.

Inside: `OwnedHero`, allocated points, level, the Elo number, `Challenge`, gem inventory.

Rules:

- One account has one `OwnedHero`, taken by `claim` from the catalog. A second claim is refused.
- The sum of allocated points does not exceed level. The five stat formulas are in [concepts.md](./concepts.md).
- `levelUp` is a saga in this context. Another account's hero is refused first. The saga row is inserted before `debit`. The debit key is `level-up:{ownedHeroId}:{currentLevel}`. The fee stays `2^(currentLevel + 1)`. On success, the level increases by 1. A failed debit leaves the level unchanged.
- Challenge calls Combat `simulate` with the computed stats, then updates both Elo numbers with `kFactor` 20 from a starting 1600. It does not touch stakes or the house-match phase.

Outside: the betting window and the `×2` payout.

A gem drop is not a command the betting context dispatches. This context listens to `RewardsPaid` and decides whether to `drop`. After the drop commits, it publishes `GemDropped`. A roll that adds nothing publishes nothing.

Roster also publishes `OwnedHeroClaimed`, `PointsAllocated`, `OwnedHeroLeveled`, `ChallengeCompleted`, and `GemLevelUpFinished` after those facts commit. They stay inside this context. No other context handles them.

### Ledger — generic

Inside: the money of one `AccountId`, `debit`, `credit`, `openIfMissing`.

After every command, the balance is not negative, and a credit adds only to a balance that already exists. An insufficient debit appends nothing. A credit appends nothing when no balance exists. The same key appends nothing the second time.

The stream is `BalanceOpened`, `Debited`, and `Credited`. A command reads the snapshot and the expected version in one local transaction. It does not fold the stream to decide. Name, email, and avatar are not fields of the ledger.

### Account — technical

Inside: registration, login, password hashing, JWT, roles, email confirmation, address.

Outside: every balance change. Address is an attribute of the account, not a context.

A successful login is the moment the daily login grant runs. That grant is not an account rule and it is not a ledger rule. It claims the calendar day in `Asia/Ho_Chi_Minh`, calls `openIfMissing`, then `credit(100)` with key `login-grant:{accountId}:{day}`. A failed credit releases the day. A balance already opened at 0 stays 0. A later login that day does not credit.

### Notification — technical, no aggregate

Socket only. It subscribes to the three events that leave house betting and emits them. It does not call `open`, `reveal`, or `settle`. The match clock belongs to house betting. Mail confirmation belongs to Account. The granted day is stored for the login grant, which runs in Account. Bull is the delay mechanism house betting uses. It is not a context.

On the socket the channels stay `betting`, `matching`, and `reward`. Those names are the client protocol. The domain words remain `BettingOpened`, `FightRevealed`, and `RewardsPaid`.

## 5. Context map

Every arrow points from the upstream context to the downstream context.

```mermaid
flowchart LR
  catalog[HeroCatalog]
  combat[Combat]
  arena[HouseBetting]
  roster[RosterAndRank]
  ledger[Ledger]
  identity[Account]
  notify[Notification]

  catalog -->|"OHS, PublishedHero"| arena
  catalog -->|"OHS, PublishedHero"| roster
  combat -->|"Conformist, simulate"| arena
  combat -->|"Conformist, simulate"| roster
  ledger -->|"debit and credit"| arena
  ledger -->|"debit"| roster
  ledger -->|"credit on the first login of the day"| identity
  identity -->|"AccountId"| ledger
  identity -->|"AccountId"| arena
  identity -->|"AccountId"| roster
  arena -->|"Conformist: BettingOpened, FightRevealed, RewardsPaid"| notify
  arena -->|"Conformist, RewardsPaid"| roster
```

### Relationships

**Catalog to house betting, and catalog to roster.** The catalog is upstream reference data, published as an Open Host Service. The published language is `PublishedHero`: id, name, element, position, and the stats a caller freezes. The catalog `Hero` class stays inside the catalog, including the HTTP read of a hero. House betting and roster do not import that class. They freeze a `Fighter` from `PublishedHero`. `claim` copies the catalog id and the five stored stats from the same publication. This is not an anti-corruption layer. The upstream shape is small and explicit.

**Combat is the upstream of the fight.** House betting and roster conform. Challenge is the roster call that uses this service. The published service is `simulate(Fighter, Fighter) → CombatResult`. Callers pass fighters in and take the result as combat defines it. A trait change is an upstream change. Both sides take that change. Neither edits the fight rules. Combat does not depend on Nest, TypeORM, or Bull.

**The ledger is the upstream of the money.** House betting conforms to `debit` and `credit`. Roster conforms to `debit` on level-up. Account conforms to `openIfMissing` and `credit` when the login grant runs. The port offers `debit`, `credit`, and `openIfMissing`. Each call carries an idempotency key. The balance stream stays in the ledger. A stake and a level-up do not share a transaction with that stream. Settlement does not credit. The ledger credits when it consumes `RewardsPaid`. A failed debit leaves the stake or the level unchanged. `placeStake` does not import an account exception.

**Account publishes `AccountId`.** It is a number defined in the account context. The ledger port uses that type. Other contexts store the number and do not receive an `Account`. This is not an event stream. The daily login grant is the one call from login into the ledger: create a zero balance when missing, then `credit(100)` if today's grant has not been taken.

**House betting publishes events. Notification conforms.** `BettingOpened` carries no winner and no turn log. `FightRevealed` carries both, because the window is already closed. Notification does not own the clock. On the socket it emits those facts as `betting`, `matching`, and `reward`.

**Roster conforms to `RewardsPaid`.** Gems listen. House betting does not import the roster module and does not dispatch `AddGemCommand`.

**House betting and challenge are Separate Ways.** Challenge rows live in roster. They do not share an aggregate with the house match. Elo does not pass through the betting window.

### Published language

Events that leave house betting:

| Event | When | Public payload |
|---|---|---|
| `BettingOpened` | The window has just opened | `matchId`, two public fighters, `openedAt`. No winner. No log |
| `FightRevealed` | The window has closed and the fight is public. Two minutes after open | `matchId`, `winnerId` (the catalog hero id), the turn log, phase |
| `RewardsPaid` | The match is `Settled` and the payout list is recorded with the outbox row. The ledger then credits | `matchId`, list of `{ accountId, stakeAmount, payout }` |

`StakePlaced` is appended on the house-match stream after the debit. No other context handles it. `RewardsPaid` is not published and then hoped to credit. Synchronous ledger calls are not events. Placing a stake and leveling up need the debit result immediately.

### Forbidden dependencies

- House betting imports classes from roster or account.
- A domain model imports `@nestjs/*`, `bcrypt`, `bull`, or `typeorm`.
- House betting or roster imports the catalog `Hero` class. Callers use `PublishedHero`.
- House betting writes the ledger stream with its own SQL.
- The socket gateway sends a business command.

## 6. Consequences for the tactical design

The modules follow this map.

- Ledger `debit`, `credit`, and `openIfMissing` append to the balance stream only. Account has no balance method. A stake saga and a level-up saga call the ledger port. Settlement does not. The login grant calls the port. A failed debit leaves the stake or the level unchanged.
- `AccountId` is the number defined by Account. The ledger port uses that type. Other contexts store the number.
- `HouseMatch` and `Challenge` stay separate. Challenge is `elo_matches` in roster. A house match is `match_events` in house betting.
- A house match keeps the stored result and a public view. `open` writes the stored winner.
- One stake per account is one `StakePlaced` on that match stream. The saga key refuses a second stake while the first is in progress or completed.
- Gems listen to `RewardsPaid`. House betting does not import roster.
- `claim` returns one `OwnedHero` and refuses a second. It copies published catalog stats and does not take the `Hero` class.
- `CombatEngine` is plain TypeScript with a `RandomSource`. Callers freeze a `Fighter` from `PublishedHero`.
- `open` enqueues reveal at 2 minutes and settle at 5 minutes on the house-betting queue. A cron only calls `open`.

Gems stay inside roster. Do not fold them into a separate rank context.

## 7. Where the order lives

The move from version 1 is [../distributed-v2-plan.md](../../system/distributed-v2-plan.md). Mechanisms that sit on this cut, and do not change a game rule, are [../handbook-coverage-plan.md](../../system/handbook-coverage-plan.md). The public edge is [../bff-plan.md](../../system/bff-plan.md). It is not built yet.

## 8. Decisions now closed

These were open. Each one is now a rule in [concepts.md](./concepts.md). Do not reopen them by copying the incomplete `CombatEngine` port or a README sentence that has no use case.

1. **Equal health.** Away wins, including when the fight stops at turn 20. A speed tie also goes to away.
2. **Owned hero.** One per account, by `claim`. Points set the five stats by the formulas in concepts.md. Elo starts at 1600 and uses `kFactor` 20.
3. **Gems.** Six types. A 5% drop of a level-1 gem when `RewardsPaid` lists a winning stake. The drop does not wait for the ledger credit. `levelUpGem` spends storage for a chance at the next level. A gem does not change stats, and there is no attach action.

## 9. Corrections applied while translating

These rows record the version 1 correction. They are not the running store. The running tables are in [concepts.md](./concepts.md).

| Draft claim | Check against code | Resolution |
|---|---|---|
| `closeBetting` and `reveal` are both phase commands | The state list has three transitions | One command, `reveal` |
| Elo shares the `house_matches` table | Elo is `@Entity('elo-matches')` | Challenge is `elo_matches` in `bet_roster`. A house match is `match_events` in `bet_house_betting` |
| `RewardsPaid` may be published when credits are merely queued | A crash between publish and credit pays nobody or pays twice | The outbox row commits with `RewardsPaid`. The ledger credits when it consumes that message |
| House betting is the core, and Combat is only a kernel inside it | The differentiating rules are the 11 traits and the turn loop. Stakes attach money to a finished `CombatResult` | Combat is the only core domain. House betting is supporting |
| Combat is a Shared Kernel co-owned with its callers | Fight rules are the product's distinctive rules. Betting and Elo must not change them | Combat is upstream. House betting and roster conform to `simulate` and take `CombatResult` as combat defines it |
| The match clock is the code clock, and notification runs it | A house match has one 5-minute life: 2 minutes open, 3 minutes revealed, settle at the end. The next match starts then | House betting owns that timeline. Notification only emits. `FightRevealed` carries the winner and the turn log |
| Starting money has no rule | A new login has nothing to stake with, and `Balance` is never opened | The first login of a calendar day in `Asia/Ho_Chi_Minh` opens a zero balance when needed and credits 100 once |
| The hero catalog is a supporting domain | A catalog row has no invariant, formula, or state transition | `Hero` in the catalog is reference data. Roster remains a domain because `OwnedHero` has rules |
