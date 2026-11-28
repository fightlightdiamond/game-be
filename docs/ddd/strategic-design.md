# Strategic Design — bet-herox

This document fixes the business model before aggregates, commands, or folders.

The words we speak, and the class and method names, are in [ubiquitous-language.md](./ubiquitous-language.md). That file wins on the word. [concepts.md](./concepts.md) wins on whether a named thing is a concept, data, or a rule.

Scope is the product that exists in code. The MySQL tables and columns use the words in the ubiquitous language.

## 1. The business

bet-herox is a game in which players watch two heroes fight and stake on the winner. The main loop:

1. The system picks two distinct catalog heroes and simulates the fight. The fight stops on a knockout or when the turn number reaches 20.
2. The result stays hidden for 2 minutes. Players place stakes while that window is open.
3. The fight is revealed, including the turn log and the winner, and stays on screen for 3 minutes.
4. At 5 minutes the winning stakes pay `amount × 2`. The next match starts when this one settles. Only one house match is in play at a time.

Supporting loops that already have code:

- Ranked challenge between two heroes owned by players, scored with Elo.
- A gem drop after a winning stake, then leveling that gem in storage. A gem does not change stats.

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
| Roster and rank | Raise the one owned hero and rank it | `OwnedHero`, `Challenge`, `Gem` | One owned hero per account, claimed from the catalog. Allocated points do not exceed level, and they set the five stats by the formulas in concepts.md. Level-up fee is `2^(currentLevel + 1)`, then level increases by 1. Elo starts at 1600. Challenge updates both Elo numbers with `kFactor` 20. A gem drops at 5% after a winning stake and can be leveled in storage. A gem does not change stats |

Gems are part of roster. A drop listens to `RewardsPaid`. It is not a rule of the match.

### Reference data

`Hero` in the catalog is a name and base stats. The trait name is that hero name. No invariant, formula, or state transition attaches to that row. It is source data for Combat. House betting and roster read it and freeze a `Fighter` when a simulation starts. It is not a domain and it has no aggregate. Outside the catalog, do not call an owned hero or a fighter a `Hero`.

### Generic domain

**Ledger** is a generic domain. The concept is `Balance`. A balance never goes negative. `debit` fails when the amount is greater than the balance. `credit` adds an amount only when a balance already exists. The `×2` payout and the level-up fee are rules of the domain that names the amount. The ledger only receives that amount.

The write is one conditional update (`balance = balance ± amount`). Debit also requires `balance >= amount`. Credit also requires `balance IS NOT NULL`.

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

`house_matches.phase` stores `Open`, `Revealed`, and `Settled`. Simulation finishes before the window opens. `reveal` publishes. It does not simulate again.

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
- Debit of `amount` and insert of the stake commit in one transaction. Debit is first inside that transaction. If the debit fails, the transaction rolls back and no stake remains.
- Settlement credits `amount × 2` for each stake whose catalog hero is the winner. It does not create money outside that formula.
- Reveal does not run the simulation again.
- One match lifecycle is 5 minutes, owned by this context. `open` at 0:00, `reveal` at 2:00, `settle` at 5:00. The next match starts when the previous one settles. `open` enqueues those two delays on this context's queue. A cron in this context only calls `open`, and `open` does not start a second match while one is `Open` or `Revealed`.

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
- Level-up debits `2^(currentLevel + 1)` from the account that owns the hero and raises the level by 1 in that same transaction. Another account's hero is refused before the transaction. A failed debit leaves the level unchanged.
- Challenge calls Combat `simulate` with the computed stats, then updates both Elo numbers with `kFactor` 20 from a starting 1600. It does not touch stakes or the house-match phase.

Outside: the betting window and the `×2` payout.

A gem drop is not a command the betting context dispatches. This context listens to `RewardsPaid` and decides whether to `drop`. After the drop commits, it publishes `GemDropped`. A roll that adds nothing publishes nothing.

Roster also publishes `OwnedHeroClaimed`, `PointsAllocated`, `OwnedHeroLeveled`, `ChallengeCompleted`, and `GemLevelUpFinished` after those facts commit. They stay inside this context. No other context handles them.

### Ledger — generic

Inside: the money of one `AccountId`, `debit`, `credit`.

After every command, the balance is not negative, and a credit adds only to a balance that already exists. An insufficient debit is rejected with a ledger error. A credit changes no row when the balance is null.

The write is one conditional update (`balance = balance ± amount`, `balance >= amount` on debit, and `balance IS NOT NULL` on credit). Do not load the balance into memory and overwrite the user row. Name, email, and avatar are not fields of the ledger mapper.

### Account — technical

Inside: registration, login, password hashing, JWT, roles, email confirmation, address.

Outside: every balance change. Address is an attribute of the account, not a context.

A successful login is the moment the daily login grant runs. That grant is not an account rule and it is not a ledger rule. It calls `credit(100)` at most once per calendar day in `Asia/Ho_Chi_Minh`, creating a zero balance first when the account has none.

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

**The ledger is the upstream of the money.** House betting conforms to `debit` and `credit`. Roster conforms to `debit` on level-up. Account conforms to `credit` when the login grant runs. The port offers `debit`, `credit`, and `openIfMissing`. The balance SQL stays in the ledger. A stake transaction and settlement call `debitBalance` and `creditBalance` on their own connection, so the money and the match row commit together. Level-up calls `debitBalance` on the same connection as the hero save. The login grant calls the port. Callers do not translate `InsufficientBalanceException`. A failed debit throws that exception and leaves the stake or the level unchanged. `placeStake` does not import an account exception.

**Account publishes `AccountId`.** It is a number defined in the account context. The ledger port uses that type. Other contexts store the number and do not receive an `Account`. This is not an event stream. The daily login grant is the one call from login into the ledger: create a zero balance when missing, then `credit(100)` if today's grant has not been taken.

**House betting publishes events. Notification conforms.** `BettingOpened` carries no winner and no turn log. `FightRevealed` carries both, because the window is already closed. Notification does not own the clock. On the socket it emits those facts as `betting`, `matching`, and `reward`.

**Roster conforms to `RewardsPaid`.** Gems listen. House betting does not import the roster module and does not dispatch `AddGemCommand`.

**House betting and challenge are Separate Ways.** Challenge rows live in `elo-matches`, not in `house_matches`. They do not share an aggregate. Elo does not pass through the betting window.

### Published language

Events that leave house betting:

| Event | When | Public payload |
|---|---|---|
| `BettingOpened` | The window has just opened | `matchId`, two public fighters, `openedAt`. No winner. No log |
| `FightRevealed` | The window has closed and the fight is public. Two minutes after open | `matchId`, `winnerId` (the catalog hero id), the turn log, phase |
| `RewardsPaid` | Credits and the settled mark have committed in one transaction | `matchId`, list of `{ accountId, stakeAmount, payout }` |

`StakePlaced` is published inside house betting when the stake row commits. No other context handles it. `RewardsPaid` is not published and then hoped to credit. Synchronous ledger calls are not events. Placing a stake and leveling up need the debit result immediately.

### Forbidden dependencies

- House betting imports classes from roster or account.
- A domain model imports `@nestjs/*`, `bcrypt`, `bull`, or `typeorm`.
- House betting or roster imports the catalog `Hero` class. Callers use `PublishedHero`.
- House betting writes `accounts.balance` with its own SQL.
- The socket gateway sends a business command.

## 6. Consequences for the tactical design

The modules follow this map.

- Ledger `debit`, `credit`, and `openIfMissing` write `accounts.balance` only. Account has no balance method. The balance SQL stays in the ledger. A stake transaction and settlement call `debitBalance` and `creditBalance` on their own connection. Level-up calls `debitBalance` on the same connection as the hero save. The login grant calls the port. A failed debit throws `InsufficientBalanceException`.
- `AccountId` is the number defined by Account. The ledger port uses that type. Other contexts store the number.
- `HouseMatch` and `Challenge` stay separate. Challenge uses `elo-matches`.
- A house match keeps the stored result and a public view. `open` writes the stored winner.
- One stake per account is a unique `(account_id, house_match_id)`, checked in the same transaction as the debit.
- Gems listen to `RewardsPaid`. House betting does not import roster.
- `claim` returns one `OwnedHero` and refuses a second. It copies published catalog stats and does not take the `Hero` class.
- `CombatEngine` is plain TypeScript with a `RandomSource`. Callers freeze a `Fighter` from `PublishedHero`.
- `open` enqueues reveal at 2 minutes and settle at 5 minutes on the house-betting queue. A cron only calls `open`.

Gems stay inside roster. Do not fold them into a separate rank context.

## 7. Implementation order

Build the core domain first. Then the supporting domain that sits on its result.

1. Combat: plain TypeScript, seedable random source, property tests for the stop before turn 20 and for input immutability. Use the formulas in [concepts.md](./concepts.md).
2. House betting: phases, the hidden result stored separately from the public view, stakes, idempotent settlement, ledger port.
3. Ledger: `debit` / `credit` that stay correct under two concurrent requests. One rule.
4. Catalog: read-only `Hero` rows. Callers freeze a `Fighter`.
5. Roster: one owned hero per account, Elo with `kFactor` 20, listener for `RewardsPaid`.
6. Account and socket: wrap what already runs. No new domain.

## 8. Decisions now closed

These were open. Each one is now a rule in [concepts.md](./concepts.md). Do not reopen them by copying the incomplete `CombatEngine` port or a README sentence that has no use case.

1. **Equal health.** Away wins, including when the fight stops at turn 20. A speed tie also goes to away.
2. **Owned hero.** One per account, by `claim`. Points set the five stats by the formulas in concepts.md. Elo starts at 1600 and uses `kFactor` 20.
3. **Gems.** Six types. A 5% drop of a level-1 gem after a winning stake. `levelUpGem` spends storage for a chance at the next level. A gem does not change stats, and there is no attach action.

## 9. Corrections applied while translating

The previous Vietnamese draft had these inconsistencies. This English text is the one to follow.

| Draft claim | Check against code | Resolution |
|---|---|---|
| `closeBetting` and `reveal` are both phase commands | The state list has three transitions | One command, `reveal` |
| Elo shares the `house_matches` table | Elo is `@Entity('elo-matches')` | Challenge uses `elo-matches`. A house match uses `house_matches` |
| `RewardsPaid` may be published when credits are merely queued | A crash between publish and credit pays nobody or pays twice | Publish only after the settlement transaction commits |
| House betting is the core, and Combat is only a kernel inside it | The differentiating rules are the 11 traits and the turn loop. Stakes attach money to a finished `CombatResult` | Combat is the only core domain. House betting is supporting |
| Combat is a Shared Kernel co-owned with its callers | Fight rules are the product's distinctive rules. Betting and Elo must not change them | Combat is upstream. House betting and roster conform to `simulate` and take `CombatResult` as combat defines it |
| The match clock is the code clock, and notification runs it | A house match has one 5-minute life: 2 minutes open, 3 minutes revealed, settle at the end. The next match starts then | House betting owns that timeline. Notification only emits. `FightRevealed` carries the winner and the turn log |
| Starting money has no rule | A new login has nothing to stake with, and `Balance` is never opened | The first login of a calendar day in `Asia/Ho_Chi_Minh` opens a zero balance when needed and credits 100 once |
| The hero catalog is a supporting domain | A catalog row has no invariant, formula, or state transition | `Hero` in the catalog is reference data. Roster remains a domain because `OwnedHero` has rules |
