# UML diagrams

Visual architecture and distributed flows for **bet-herox** version 2. Each diagram mirrors the live code in `src/`, `apps/`, and `libs/`.

---

## 1. System context & container topology

The public client only talks to the BFF on port `3003` (both HTTP `/api/*` and Socket.IO `/socket.io`). Internal services communicate over HTTP with `x-internal-token` or asynchronously via Kafka (`betting.public`, `.retry`, `.dlq`).

```mermaid
flowchart LR
    Client["Game Client<br/>(HTTP + Socket.IO)"] -->|"HTTP :3003 /api/*"| BFF["BFF Edge (:3003)<br/>src/"]
    Client -->|"WS / Polling :3003 /socket.io"| BFF

    BFF -->|"GET /heroes"| Catalog["Catalog (:3011)"]
    BFF -->|"POST /register, /sign-in<br/>GET /accounts/:id"| Account["Account (:3015)"]
    BFF -->|"GET /matches/*, /stakes<br/>POST /stakes (x-trace-id, 2s)"| House["House Betting (:3013)"]
    BFF -->|"GET/POST /owned-heroes/*<br/>/challenges, /leaderboard, /gems/*"| Roster["Roster (:3014)"]
    BFF -->|"Proxy /socket.io"| Notification["Notification (:3016)"]

    Account -->|"openIfMissing, credit(100)"| Ledger["Ledger (:3012)"]
    House -->|"debit / credit (saga)"| Ledger
    House -->|"publishedPair()"| Catalog
    Roster -->|"debit / credit (saga)"| Ledger
    Roster -->|"publishedHero()"| Catalog

    House -->|"Grant lease / fencing token"| Etcd[("etcd 5-node<br/>clock-5")]
    House -->|"Delayed reveal (2m) / settle (5m)"| Redis[("Redis :6379")]
    House -->|"Outbox publish"| Kafka[("Kafka KRaft :29092<br/>betting.public")]

    Kafka -->|"RewardsPaid"| Ledger
    Kafka -->|"RewardsPaid"| Roster
    Kafka -->|"BettingOpened / FightRevealed / RewardsPaid"| Notification

    Catalog --- DB1[("bet_catalog")]
    Ledger --- DB2[("bet_ledger")]
    House --- DB3[("bet_house_betting")]
    Roster --- DB4[("bet_roster")]
    Account --- DB5[("bet_account")]
    Notification --- DB6[("bet_notification")]
```

---

## 2. DDD tactical aggregates (version 2)

Each bounded context owns its state in an isolated MySQL database. `Ledger` and `House Betting` persist event streams + snapshots; `Catalog`, `Roster`, and `Account` persist current-state rows.

```mermaid
classDiagram
    namespace CatalogContext {
        class Hero {
            +number id
            +string name
            +string element
            +publish() PublishedHero
        }
        class PublishedHero {
            +number id
            +string name
            +string element
            +stats traits
        }
    }

    namespace LedgerContext {
        class LedgerAccount {
            +number accountId
            +number amount
            +number version
            +open(key) Decision
            +debit(amount, key) Decision
            +credit(amount, key) Decision
        }
        class LedgerEvent {
            <<enumeration>>
            BalanceOpened
            Debited
            Credited
        }
    }

    namespace HouseBettingContext {
        class HouseMatch {
            +number id
            +Phase phase
            +number fencingToken
            +number winnerId
            +number loserId
            +number version
            +placeStake(accountId, heroId, amount)
            +reveal(fencingToken)
            +settle()
        }
        class StakeFact {
            +number accountId
            +number heroId
            +number amount
        }
        class MatchEvent {
            <<enumeration>>
            BettingOpened
            StakePlaced
            FightRevealed
            RewardsPaid
        }
        class PublicOutbox {
            +number id
            +string kind
            +json body
            +boolean published
        }
    }

    namespace RosterContext {
        class OwnedHero {
            +number id
            +number accountId
            +number heroId
            +number level
            +number elo
            +number version
            +claim()
            +levelUp()
            +allocatePoints()
        }
        class Challenge {
            +number id
            +number challengerId
            +number competitorId
            +number winnerId
        }
        class GemStack {
            +number accountId
            +GemType type
            +number level
            +number quantity
        }
    }

    namespace AccountContext {
        class Account {
            +number id
            +string email
            +string passwordHash
            +Role role
        }
        class GrantedDay {
            +number accountId
            +string day
        }
    }

    Hero --> PublishedHero : publishes
    LedgerAccount "1" *-- "*" LedgerEvent : event stream
    HouseMatch "1" *-- "*" StakeFact : one per account
    HouseMatch "1" *-- "*" MatchEvent : event stream
    HouseMatch ..> PublicOutbox : atomic local tx
    OwnedHero "1" -- "*" Challenge : fights
    Account "1" -- "0..*" GrantedDay : login grant
```

---

## 3. Match phase & Saga state machines

### HouseMatch lifecycle

Only one `HouseMatch` may be in play (`Open` or `Revealed`). `reveal` does not re-simulate combat; it reveals the winner and turns frozen at `BettingOpened`.

```mermaid
stateDiagram-v2
    [*] --> Open : BettingOpened (freeze fighters, winnerId, turns)
    Open --> Open : StakePlaced (1 stake per account)
    Open --> Revealed : FightRevealed (at +2m, requires valid fencingToken)
    Revealed --> Settled : RewardsPaid + Outbox (at +5m, idempotent)
    Settled --> [*]
```

### Orchestrated Saga lifecycle (`placeStake`, `levelUp`)

A unique saga row locks the `(matchId, accountId)` or `(ownedHeroId, currentLevel)` key before calling `Ledger`. Refund (`credit`) runs **only** when recovery confirms the local fact is absent.

```mermaid
stateDiagram-v2
    [*] --> Started : Insert unique saga row
    Started --> Debited : Ledger /debit succeeds (idempotent key)
    Started --> Compensated : Debit failed or refused (no local fact)
    Debited --> Completed : Local fact appended/written
    Debited --> Compensated : Local append refused -> Ledger /credit refund key
    Completed --> [*]
    Compensated --> [*] : Releases unique key for retry
```

---

## 4. `placeStake` orchestrated saga & backpressure

`POST /api/bets` enforces a 2-second deadline from the BFF and carries `x-trace-id` end-to-end across `200`, `409`, `503`, and `504` responses.

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant BFF as BFF (:3003)
    participant HB as House Betting (:3013)
    participant Ledger as Ledger (:3012)

    Client->>BFF: POST /api/bets (JWT, match_id, hero_id, amount)
    BFF->>BFF: Extract req.user.id & create/forward x-trace-id
    BFF->>HB: POST /stakes (x-internal-token, x-trace-id, x-deadline=+2s)

    alt Overloaded or past deadline
        HB-->>BFF: 503 { error: busy|shed, traceId } or 504 { error: deadline, traceId }
        BFF-->>Client: Forward status + body with traceId
    else BFF 2s timeout before HB responds
        BFF-->>Client: 504 { error: 'deadline', traceId }
    else Accepted for processing
        HB->>HB: Insert unique saga row (matchId, accountId) = Started
        HB->>Ledger: POST /debit (key: stake:{matchId}:{accountId})
        alt Insufficient or missing balance
            Ledger-->>HB: 409 insufficient / 404 missing
            HB-->>BFF: 409/404 { error, traceId }
            BFF-->>Client: Forward 409/404 with traceId
        else Debited
            Ledger-->>HB: 200 Debited
            HB->>HB: Mark saga Debited -> Append StakePlaced
            alt Append accepted
                HB->>HB: Mark saga Completed
                HB-->>BFF: 200 { stake, traceId }
                BFF-->>Client: 200 { stake, traceId }
            else Append refused (e.g. match closed / duplicate)
                HB->>Ledger: POST /credit (key: stake-refund:{matchId}:{accountId})
                HB->>HB: Mark saga Compensated
                HB-->>BFF: 409 { error: 'refused', traceId }
                BFF-->>Client: 409 { error: 'refused', traceId }
            end
        end
    end
```

---

## 5. `settle` choreography, outbox & Kafka retry/DLQ

When the 5-minute clock settles a match, `House Betting` commits `RewardsPaid` and the outbox row in one MySQL transaction. The publisher relays to Kafka, and each consumer enforces idempotency via its own `inbox` / `emitted` / `ledger` key.

```mermaid
sequenceDiagram
    autonumber
    participant HB as House Betting (:3013)
    participant Pub as Outbox Publisher
    participant Kafka as Kafka (betting.public)
    participant Ledger as Ledger (:3012)
    participant Roster as Roster (:3014)
    participant Notif as Notification (:3016)
    participant BFF as BFF WS Proxy (:3003)
    actor Client

    HB->>HB: Local TX: append RewardsPaid + insert outbox row
    Pub->>HB: Poll unpublished outbox rows
    Pub->>Kafka: Produce RewardsPaid (key=matchId, x-trace-id)

    par Consumer: Ledger
        Kafka->>Ledger: Deliver RewardsPaid
        Ledger->>Ledger: Credit each winner (key: payout:{matchId}:{accountId})
    and Consumer: Roster
        Kafka->>Roster: Deliver RewardsPaid
        Roster->>Roster: Check inbox -> 5% gem drop once per payout key
    and Consumer: Notification
        Kafka->>Notif: Deliver RewardsPaid
        Notif->>Notif: Claim inbox & emitted(RewardsPaid, matchId)
        Notif->>BFF: Emit 'reward' to room 'all'
        BFF-->>Client: Forward 'reward' over /socket.io
    end

    note over Kafka,Notif: On consumer failure: route to betting.public.retry (max 5 attempts) -> betting.public.dlq
```

---

## 6. `etcd` clock lease & fencing token

Multiple `House Betting` instances (or a paused instance resuming after GC/network stall) compete for the match clock via atomic `etcd` transactions on `clock/holder` and `clock/token`.

```mermaid
sequenceDiagram
    autonumber
    participant HB as House Betting
    participant Etcd as etcd Cluster (5 members)
    participant DB as bet_house_betting

    HB->>Etcd: POST /v3/kv/range (clock/holder, clock/token)
    Etcd-->>HB: holder, holderLease, modRevisions, token

    alt Lease held by self & valid
        HB->>Etcd: POST /v3/lease/keepalive (ID)
        Etcd-->>HB: Renewed (fencingToken = token)
    else Lease empty or expired
        HB->>Etcd: POST /v3/lease/grant (TTL)
        Etcd-->>HB: leaseId
        HB->>Etcd: POST /v3/kv/txn (compare modRevision -> put holder + token+1)
        alt Txn succeeded
            Etcd-->>HB: succeeded: true (new fencingToken)
        else Another instance won
            Etcd-->>HB: succeeded: false (retry / back off)
        end
    end

    HB->>DB: Append FightRevealed WHERE fencing_token <= currentToken
    note over HB,DB: A paused instance with a stale fencingToken cannot overwrite a newer reveal
```
