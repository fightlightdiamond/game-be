# Tactical Design — bet-herox

Version 2. Copied from [../tactical-design.md](../v1/tactical-design.md) and edited where a transaction used to cross a service. The parent file stays version 1. A transaction now stops at one service database. A result that used to share that transaction is a process in [../distributed-v2.md](../../system/distributed-v2.md).

The words are in [ubiquitous-language.md](./ubiquitous-language.md). That file wins on the word. [concepts.md](./concepts.md) wins on whether a named thing is a concept, data, or a rule. [strategic-design.md](./strategic-design.md) wins on which context owns a fact and which facts leave that context. This file wins on the payload of a domain event, on who may handle it, on which rule is an invariant together with the transaction that keeps it, on whether a named thing is an entity or a value object, and on whether an operation is a domain service or a repository of one aggregate root. It does not add a fact or a rule those files do not already name.

## 1. Domain events

A domain event is a fact in the past tense. The business can say it has already happened. The event is published after that fact has committed. Publishing it does not perform the fact. A handler may react. It does not undo the commit, and it does not open, reveal, or settle a house match.

Each event belongs to the context that committed the fact.

Combat returns `CombatResult` from `simulate`. The catalog reads `Hero`. The ledger answers `debit`, `credit`, and `openIfMissing` in the same call. Account runs the login grant by calling `openIfMissing`, then `credit(100)`. Those four publish no domain event. The caller needs the result before it continues.

### House betting

| Event | Committed fact | Payload | Who handles it |
|---|---|---|---|
| `BettingOpened` | A new house match is `Open`. The result is already stored and is not in this payload | `matchId`, two public fighters (`id`, `name`, `element`, `position`), `openedAt`. No winner. No turn log | Notification emits it |
| `StakePlaced` | One account has one stake on this match stream, after the debit | `matchId`, `accountId`, catalog hero id, `amount` | No other context |
| `FightRevealed` | The window has closed. The phase is `Revealed`. The simulation is the one stored at `open` | `matchId`, `winnerId` (the catalog hero id), the turn log, phase | Notification emits it |
| `RewardsPaid` | The match is `Settled` and the winning payouts are listed, in one local transaction with the outbox row. The ledger credits them afterward. A second settle appends nothing and publishes nothing | `matchId`, and for each winning stake `accountId`, `stakeAmount`, `payout` | The ledger credits each payout. Notification emits it. Roster may `drop` a gem |

`BettingOpened`, `FightRevealed`, and `RewardsPaid` leave the context. That boundary is the published language in [strategic-design.md](./strategic-design.md). `StakePlaced` stays inside house betting.

The next house match is not another event. After `RewardsPaid` is published, house betting runs `open` again.

### Roster

| Event | Committed fact | Payload | Who handles it |
|---|---|---|---|
| `OwnedHeroClaimed` | An account has its one owned hero. Level is 0. Elo is 1600. A second claim publishes nothing | `accountId`, `ownedHeroId`, catalog hero id | No other context |
| `PointsAllocated` | The five point values are stored, and their sum is within level | `accountId`, `ownedHeroId`, `atk`, `def`, `hp`, `spd`, `critRate` | No other context |
| `OwnedHeroLeveled` | The fee `2^(previousLevel + 1)` was debited and the level is one higher | `accountId`, `ownedHeroId`, the new `level`, `fee` | No other context |
| `ChallengeCompleted` | Both Elo numbers are stored after `simulate`, with `kFactor` 20 | `challengeId`, `accountId`, both owned-hero ids, `winnerId` and `loserId` (those owned-hero ids), `homeElo`, `awayElo` | No other context |
| `GemDropped` | A level-1 gem was added to storage. A roll above 5 publishes nothing | `accountId`, gem type, level `1` | No other context |
| `GemLevelUpFinished` | The spent gems are removed. `gained` says whether one gem of the next level was added | `accountId`, type, the level that was spent, `spent`, `gained` | No other context |

These six stay inside roster. `GemDropped` is published while roster handles `RewardsPaid`. `settle` does not drop a gem. A challenge does not use house-match phases or stakes.

## 2. Invariants

An invariant belongs to one aggregate. The aggregate is the consistency boundary inside one bounded context, and its transaction is what keeps the invariant true at commit. [domain-theory.md](./domain-theory.md) separates that sentence from a formula and from a legal state change. The formulas, including the eleven traits, the blow, the five stat formulas, `amount × 2`, the level-up fee, the Elo `kFactor`, and the gem chance, stay in [concepts.md](./concepts.md). So does the phase order `Open → Revealed → Settled`.

If an operation would break the invariant, that operation commits nothing. An event is published after the commit. The event does not make the invariant true.

`Stake` is part of the `HouseMatch` aggregate. The Elo number is part of the `OwnedHero` aggregate. Catalog, account, and notification have no aggregate.

### Ledger — `Balance`

One `Balance` for one `AccountId`. The transaction appends to that stream and updates its snapshot. It does not update an account row.

| Invariant | If the operation would break it |
|---|---|
| The balance is never negative | `debit` appends nothing and raises `InsufficientBalanceException` |
| `credit` adds to a balance that already exists | `credit` appends nothing when the account has no balance |
| The same idempotency key is stored once | A second command with that key appends nothing and returns success |
| A refused command stores no key | The refusal leaves the stream unchanged |

The payout, the level-up fee, and the daily 100 are amounts the caller chooses. They are not invariants of `Balance`.

### House betting — `HouseMatch`

`Stake` is part of this aggregate. The match and its stakes commit under the house-match lock, in this service's database. `placeStake` does not debit in that transaction. `settle` does not credit in that transaction. Those money results are the processes listed below. `FightRevealed` and `RewardsPaid` append only when the fencing token is an integer at least as new as the token stored on the match. An older token appends nothing.

| Invariant | If the operation would break it |
|---|---|
| At most one house match is `Open` or `Revealed` | `open` returns the match already in play and does not insert another |
| The two fighters are two distinct catalog heroes with `status` 1 | No match is inserted |
| The match is stored already `Open`, with the full result stored and the public winner and turn log hidden | The insert writes that whole match. A public read while `Open` still hides the winner and the log |
| `reveal` leaves the stored winner and the stored turn log as they were at `open` | Reveal does not simulate again and does not write a new result |
| `amount` is greater than 0 | The stake is refused and nothing is written |
| A stake is accepted only while the match is `Open` | The stake is refused and nothing is written |
| The catalog hero is one of the two fighters on that match | The stake is refused and nothing is written |
| One account has one stake on that match | The stake is refused and nothing is written |
| The `Settled` mark and the public payout list commit together | Settlement rolls back. No public message remains without the mark |
| A second settle pays nothing and does not change the phase | The append changes nothing, and no second credit is requested |
| An older fencing token does not reveal or settle | The append changes nothing |

### Roster — `OwnedHero`

One owned hero for one account. The transaction is the insert or the save of that hero.

| Invariant | If the operation would break it |
|---|---|
| One account has one `OwnedHero` | A second claim is refused and does not insert |
| A new owned hero is level 0 and Elo 1600 | Those are the values written on that insert |
| No allocated point is negative | The save does not run. The stored points stay as they were |
| The sum of allocated points does not exceed level | The save does not run. The stored points stay as they were |
| The level-up fee is debited from the account that owns the hero | Another account's hero is refused. The debit does not run and the level stays unchanged |
| A failed debit leaves the level unchanged | The saga does not write the new level. The debit key is not a successful append when the debit was refused |
| A committed level-up has increased the level by exactly 1 | The save writes that level |
| The hero's Elo number is one side of the pair from the challenge's one `simulate` | A challenge does not save one hero on the new number and leave the other on the old number |

### Roster — `Challenge`

The fight record between two owned heroes. It stores the simulation it used. It does not store the Elo numbers. Those stay on the two `OwnedHero` aggregates.

| Invariant | If the operation would break it |
|---|---|
| The recorded winner, loser, and turn log are that one simulation | The challenge row is written from that result |
| A challenge does not change stakes or the house-match phase | Those rows are not written by this aggregate |

### Roster — `Gem`

One stack: one account, one type, and one level. The count is the value that changes. `levelUpGem` commits two stacks of the same account and type, the spent level and the next level, in one transaction.

| Invariant | If the operation would break it |
|---|---|
| Stored gems of that type and level are not spent below zero, and `spent` is greater than 0 | The write does not run |
| The spent gems are removed whether or not the next level is gained | The removal and the possible new gem commit together |
| A drop adds one level-1 gem or adds nothing | A roll above 5 writes nothing |
| A gem does not change an owned hero's stats | The write touches gem storage only |

### Combat — no aggregate

Combat stores nothing, so `simulate` has no database transaction. When it returns, two sentences are already true.

| Invariant | If the operation would break it |
|---|---|
| The two input fighters are unchanged | The caller keeps the copies it passed in |
| Home is the winner only when home's remaining health is strictly greater | Equal health, including a fight that stops at turn 20, makes away the winner |

### Login grant — no aggregate

The grant is not a rule of `Balance` and not a rule of `Account`. Its boundary is the claim of the calendar day, then the credit.

| Invariant | If the operation would break it |
|---|---|
| The first login of a calendar day in `Asia/Ho_Chi_Minh` credits 100 once | A later login that day does not credit |
| The day is marked granted only when that credit has succeeded | If the credit throws, the day mark is released |
| A missing balance is opened at 0 before that credit | The credit is not applied to a null balance |

### Results that cross a service

A transaction commits inside one service. These operations still require a finished result, because the business does not accept a partial one. The process is how version 2 finishes it. `challenge` and `levelUpGem` stay inside roster, so they stay one local transaction.

| Operation | Where it finishes | What must be true when the operation is done |
|---|---|---|
| `placeStake` | Saga in house betting, then a ledger `debit` | The stake fact exists only together with its debit. A failed debit leaves no `StakePlaced`. The saga key is `(matchId, accountId)`. The debit key is `stake:{matchId}:{accountId}` |
| `settle` | House betting appends `RewardsPaid` and the outbox row. The ledger, roster, and notification consume that message | The credits and the gem drop follow the settled mark. A second delivery does not credit or drop again. The credit key is `payout:{matchId}:{accountId}` |
| `levelUp` | Saga in roster, then a ledger `debit` | Another account is refused first. The fee and the new level finish together. A failed debit leaves the level unchanged. The debit key is `level-up:{ownedHeroId}:{currentLevel}` |
| `challenge` | Both `OwnedHero` rows and `Challenge`, in one roster transaction | Both Elo numbers are the pair from one `simulate`, and the challenge row records that same simulation |
| `levelUpGem` | The spent `Gem` and the next-level `Gem` of that account and type, in one roster transaction | The spent count drops by `spent`. A gained gem adds one to the next level in that same transaction |
| Login grant | Account claims the day, then calls the ledger | The first login of the day credits 100 once. A failed credit releases the day |

## 3. Entities and value objects

An entity is tracked by its identity. Its attributes can change and it is still the same thing. A value object is defined by its attributes. Two values with the same attributes are the same value, and a change replaces the value.

A reference to an id from another aggregate, or from another context, is not an entity of this aggregate. Formulas and the phase order stay in [concepts.md](./concepts.md).

A state change of an entity inside an aggregate goes through that aggregate's root. The verbs are the ones already named: `open`, `reveal`, `settle`, `placeStake`, `debit`, `credit`, `claim`, `allocatePoints`, `levelUp`, `challenge`, `drop`, and `levelUpGem`.

### Ledger — `Balance`

| Kind | What | Identity or equality |
|---|---|---|
| Entity, root | `Balance` | One `AccountId`. `debit`, `credit`, and `openIfMissing` are the writes |
| Value | The amount, an integer | Replaced by the conditional update. Never negative is the invariant |

`AccountId` is the identity of this root. Account defines that number. The ledger does not own an `Account`.

### House betting — `HouseMatch`

| Kind | What | Identity or equality |
|---|---|---|
| Entity, root | `HouseMatch` | The match id. `open`, `reveal`, and `settle` change it |
| Entity, inside the root | `Stake` | One account on that match. `placeStake` is the only way a stake is added. Two stakes of the same `amount` are different stakes |
| Value | Phase | `Open`, `Revealed`, or `Settled`. A phase change replaces it |
| Value | `amount` | The positive integer on the stake |
| Value | The stored result | Winner id, loser id, turn log, and turn count, written at `open` and left as they were by `reveal` |
| Value | Each public fighter | Catalog hero id, name, element, and position. The existing type is `HouseFighter` |
| Value | `openedAt` | When the match opened. Set at `open`. `BettingOpened` carries it |

The catalog hero id and the `AccountId` on a stake are references. They are not entities of this aggregate. The stored result is the `CombatResult` held by the match. Combat is not inside the match.

### Roster — `OwnedHero`

| Kind | What | Identity or equality |
|---|---|---|
| Entity, root | `OwnedHero` | The owned-hero id. One per account. `claim`, `allocatePoints`, and `levelUp` change it. `challenge` replaces the Elo number on each of the two heroes |
| Value | Level | An integer, 0 at claim, replaced by `levelUp` |
| Value | Allocated points | The five counts. `allocatePoints` replaces that set |
| Value | Computed stats | `claim` copies the five stats from the catalog. `allocatePoints` replaces them with the five formulas in [concepts.md](./concepts.md) |
| Value | Elo number | Starts at 1600. `challenge` replaces it. It is not its own entity |

`AccountId` and the catalog hero id are references. The catalog `Hero` is not inside this aggregate.

### Roster — `Challenge`

| Kind | What | Identity or equality |
|---|---|---|
| Entity, root | `Challenge` | The challenge id. One row is the record of one `simulate` |
| Value | The stored fight | Winner id, loser id, turn log, and turn count from that simulation |
| Value | The two participants | Each side is an owned-hero id and a catalog hero id |

`winner` and `loser` are owned-hero ids. An account's history is the rows where one of those ids is that account's owned hero. `elo_matches` has no account column. `OwnedHero` is not inside this aggregate, and the Elo numbers are not stored here.

`start_time`, `status`, and `type` are columns the row still writes. `status` is written as 3 and `type` as 0. They are not values of this aggregate.

### Roster — `Gem`

| Kind | What | Identity or equality |
|---|---|---|
| Entity, root | `Gem` | One account, one type, and one level. A row id may exist. Two stacks are the same gem only when those three match. `drop` adds to the level-1 stack of that type |
| Value | Type | `HP`, `ATK`, `DEF`, `CRIT_RATE`, `CRIT_DMG`, or `SPD` |
| Value | Level | The integer of that stack |
| Value | Available count | Replaced by `drop` and by `levelUpGem` |

`levelUpGem` changes two `Gem` roots of the same account and type, as listed under "Results that cross a service".

### Combat — values of the operation

Combat has no aggregate and stores nothing.

| Kind | What | Identity or equality |
|---|---|---|
| Value | `Fighter` | The frozen stats. `copy` returns a new fighter. The id on it is the caller's id, so the result can name the winner and the loser |
| Value | `Turn` | One exchange in the log |
| Value | `CombatResult` | Winner id, loser id, turn log, and turn count |

`Trait` is the formula selected by the hero name. It is not an entity. The eleven formulas stay in [concepts.md](./concepts.md). The trait name is that hero name, listed with the catalog.

### Catalog — reference data

`Hero` has an id and no invariant, so it is not an aggregate and not an entity of the aggregates above.

| Kind | What | Identity or equality |
|---|---|---|
| Value | Name, element, position | Attributes of the catalog row. `PublishedHero` carries them out |
| Value | Trait name | The hero name. Combat selects the formula by that name |
| Value | `HeroStats` | The base stats of that row |
| Value | `PublishedHero` | id, name, element, position, and the numbers a caller freezes into a `Fighter` or copies on `claim` |

House betting and roster copy from `PublishedHero`. They do not hold the `Hero`.

The catalog row also stores the text columns `story`, `guide`, and `skill`. Those columns are not values other contexts copy, and `skill` is not the trait name. A house pair is drawn from rows whose `status` is 1.

### Account — not an aggregate

`Account` is identified by `AccountId`. It is not an aggregate, and `Balance` is not a field of it.

| Kind | What | Identity or equality |
|---|---|---|
| Value | `Email` | The email string |
| Value | Password | The stored hash |
| Value | Role | The account's role |
| Value | Confirmation | Whether the email is confirmed |
| Value | `Address` | Street, city, and country, or none |

Notification and the login grant have no entity.

## 4. Domain services and repositories

A domain service is a stateless operation in the domain language. It does not belong to one entity or one value object. It does not load a root, it does not save, and it does not open a transaction.

A formula that [concepts.md](./concepts.md) already states stays a formula. An operation that commits an aggregate is not a domain service. The application calls the service or the formula, then a repository commits.

A repository interface lives in the domain and names the load and the store of one aggregate root. The class that talks to MySQL lives in infrastructure. A read that does not reconstitute that root in order to change it is a query. It is not a method of the repository.

A port is a contract for something outside the aggregate: money, the clock, a roll, or the claim of a calendar day. A port is not a repository.

### Domain service

| Service | Contract | Why it is not a method of one entity |
|---|---|---|
| `simulate` | `simulate(home, away) → CombatResult`. The existing type is `CombatEngine` | The fight belongs to neither fighter. Combat has no aggregate and stores nothing. House betting calls it from `open`. Roster calls it from `challenge` |

The eleven trait formulas stay in [concepts.md](./concepts.md). `RandomSource` is the port that supplies a roll to `simulate`. The service does not choose `Math.random` itself.

### Operations that stay where they already are

| Operation | Kind | Who uses it |
|---|---|---|
| `nextElo` | Formula. One new Elo number from the current number, the opponent's number, and an outcome of 0 or 1, with `kFactor` 20 | The `challenge` command applies it to each `OwnedHero`. `record` commits both heroes and the challenge row |
| `winningPayouts` | Formula. A winning payout is `amount × 2` | `HouseMatch.settle` builds that list. The repository commits the list with the `Settled` mark. The ledger credits afterward |
| `levelUpGem` | Formula. The spent count and whether the next level is gained | The gem repository commits the two stacks |
| `droppedType` | Formula. A roll above 5 adds nothing. Otherwise the type is one of the six | `drop` calls the gem repository only when a type is chosen |
| `calendarDay`, `shouldGrant` | The login-grant rule | The login command claims the day, then `credit(100)` |

`placeStake`, `settle`, `claim`, `allocatePoints`, `levelUp`, `challenge`, `drop`, and `levelUpGem` commit through a repository. They are the application operations already named in sections 2 and 3.

### Repositories

Each method below loads or stores the root named in the heading. A process in the section above calls the ledger port, then the repository of the root that owns the local fact. `challenge` and `levelUpGem` still commit their roots in one local transaction.

#### `HouseMatch`

| Method | What it commits or loads |
|---|---|
| `findById` | One match |
| `findCurrent` | The match that is `Open` or `Revealed`, or none |
| `open` | Inserts the match when none is in play. Returns that match and whether this call created it |
| `save` | The phase change of a match already stored. `reveal` uses this |
| `placeStake` | The new `StakePlaced` fact, after the ledger has debited. The root decides that the stake is allowed. This method stores that decision. It does not debit |
| `settle` | `RewardsPaid` and the outbox row. Returns nothing when a second settle appends nothing. It does not credit |

`Stake` has no repository. A stake is stored only by `placeStake`. A query may read one account's stake on one match. That query does not save.

Statistics and house-match history are queries. They read rows for a screen. They are not methods of this repository.

#### `OwnedHero`

| Method | What it commits or loads |
|---|---|
| `findById` | One owned hero |
| `findByAccountId` | The one owned hero of an account, or none |
| `save` | `claim` and `allocatePoints` |
| `levelUp` | The new level, after the ledger has debited the fee. The caller has already refused another account. A refused debit does not call this write |

The leaderboard is a query. It reads many owned heroes ordered by Elo and saves nothing.

#### `Challenge`

| Method | What it commits or loads |
|---|---|
| `record` | Both `OwnedHero` rows and this root, in one transaction. The Elo numbers and the challenge row are that one `simulate` |
| `findByOwnedHeroId` | The challenges whose winner or loser is that owned hero |

#### `Gem`

One stack is one root. `levelUpGem` commits two roots, so the contract is the commit, not a single `save` of one stack.

| Method | What it commits |
|---|---|
| `addLevelOne` | One level-1 gem of that type for that account. `drop` calls this only when `droppedType` returns a type |
| `levelUpGem` | The spent stack and the next-level stack of that account and type, in one transaction. The caller passes the roll. The method returns whether the next level was gained |

### Ports and reads that are not repositories

| Contract | Kind | What it is for |
|---|---|---|
| `Ledger` | Port | `debit`, `credit`, and `openIfMissing` of one `AccountId`, each with an idempotency key. `openIfMissing` appends `BalanceOpened` at 0 when the stream has no balance. There is no `Balance` repository and no load-then-save of the amount |
| `GrantedDay` | Port | Claim or release the calendar day of one account. `claim` applies `shouldGrant` |
| `Clock` | Port | The instant the login grant turns into a calendar day |
| `Roll` | Port | The integer for `drop` and for `levelUpGem` |
| `RandomSource` | Port | The integer for `simulate` |
| Catalog read | Read | `findById`, `findByName`, `listAll`, and `getPair`. `getPair` returns two distinct catalog heroes with `status` 1. This is not an aggregate repository. Callers outside the catalog receive `PublishedHero` |
| `HeroRead` | Read | `story`, `guide`, and `skill` for `GET /heroes`. Those columns are not part of the domain `Hero` |
| `AccountRepository` | Store of a technical entity | `findById`, `findByEmail`, and `save`. `Account` is not an aggregate. This store does not read or write `Balance` |
