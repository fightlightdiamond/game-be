# Handbook coverage plan

The target is the workbook `distributed-systems-engineering-handbook-workbook-v4.13.en.md`. [distributed-v2-plan.md](./distributed-v2-plan.md) stays the authority for the game cut. This file starts only after step 7 of that plan is the running code. Do not open a step here until the step before it meets its done line.

No new game rule. Combat stays a library. Roster, catalog, account, and notification do not become event streams. Ledger and house betting stay streams. Do not implement Raft, Paxos, or a Byzantine protocol inside the game. A MySQL replica is not a consensus voter.

## Already running

These lessons already have code and a passing end-to-end run. Do not rebuild them. State the isolation that is already chosen:

| Lesson | Where it already lives |
|---|---|
| Ambiguous result | Login grant releases the day when `credit` fails. An opened 0 balance stays 0. The key `login-grant:{accountId}:{day}` is queried before a second grant. |
| Idempotency | Ledger keys, `stake:{matchId}:{accountId}`, `level-up:{ownedHeroId}:{currentLevel}`, `payout:{matchId}:{accountId}`. The same key returns success and appends nothing. A refused command stores no key. |
| Optimistic concurrency | The owned-hero `version`. A challenge writes only when both rows still have the versions it read. |
| Outbox | `public_outbox` is inserted in the same transaction as the match-stream append. |
| Saga | `placeStake` and `levelUp` use `Started`, `Debited`, `Completed`, `Compensated`. The unique key is the semantic lock. `Compensated` releases it. Refund runs only after a read shows the local fact absent. `settle` is choreography. A challenge is one local transaction, not a saga. |
| 2PC decision | Stake and debit do not share a transaction. Do not add XA. |

## Step 8. Retry budget

Handbook lessons 2 and 5.6. Code: `apps/house-betting/src/outbox-publisher.ts`.

Classify each delivery failure before the next attempt:

| Class | What the publisher does |
|---|---|
| Network, timeout, 503 | Retry with exponential backoff and jitter, inside the remaining budget |
| Invalid payload | Quarantine the outbox row. Do not hot-retry it |
| Ledger domain refusal, such as an insufficient debit that is not this message's credit | Record the business result and continue |
| The same payload always throws | Stop the hot retry and leave the row for a controlled replay |

A credit of `RewardsPaid` stays on the existing payout key. Retries of that message must still credit once.

Done when one `RewardsPaid` delivered five times credits once, a quarantined row does not block the next outbox row, and a domain refusal is not quarantined.

## Step 9. Kafka, inbox, and offset

Handbook lessons 5 and 6. This is the broker named in step 7 of the version 2 plan. Replace the publisher's HTTP fan-out. Keep the outbox.

- Topic `betting.public`, keyed by `matchId`. The record carries the outbox id, the kind, and the public body.
- Retry topic `betting.public.retry`. Dead-letter topic `betting.public.dlq`.
- Ledger, roster, and notification each insert an inbox row in the same local transaction as their business write. The inbox key is the outbox id plus the local effect key. For ledger that effect key stays `payout:{matchId}:{accountId}`, one transaction per account. A message with several payouts commits each account on its own. The Kafka offset is committed only after every account transaction for that record has committed.
- A crash after the inbox commit and before the offset commit redelivers the record. The inbox unique key creates no second credit, gem, or socket emit.
- An invalid record goes to the DLQ without a hot retry. Replaying the DLQ uses the same outbox id.

Done when killing a consumer after the inbox commit and before the offset commit, then starting it again, leaves one payout, one gem drop, and one socket emit for that record.

## Step 10. Deadline

Handbook lesson 13. Path: monolith `POST /bets` → house betting → ledger.

The client deadline is 2 seconds. Each hop passes the deadline. The callee computes `remaining = deadline - now` and uses that as its own timeout. A retry fits in what remains. When the remainder is too small to call the ledger, house betting stops and does not leave the stake saga in `Debited` without the recovery path that already exists.

Done when a stake whose remaining time is shorter than the ledger call returns before the ledger timeout, and a ledger call that already started still uses the payout or stake key on recovery.

## Step 11. Bound the stake path

Handbook lessons on Little’s Law, bounded resources, backpressure, and lesson 14. Path: `placeStake` only.

Measure arrival rate and mean stake latency on the running path. Record `L = λW` for the steady state. When the in-flight count reaches the pool size, record queue growth separately. Do not add a saturated wait to the steady-state `W` and call it one average.

- Cap in-flight stakes. Above the cap, refuse the new stake.
- Give stake debits and reward credits separate caps.
- After repeated ledger failures, house betting opens the circuit and sheds new stakes until a probe succeeds.

Done when a burst above the cap is refused, the in-flight count stays at the cap, and a ledger outage does not hold a growing pile of stake calls.

## Step 12. Fencing token

Handbook lesson 12. Code: the house-betting clock that reveals at 2 minutes and settles at 5 minutes.

A lease grants a monotonic token. `FightRevealed` and `RewardsPaid` append only when the token is greater than or equal to the newest token stored for that match, in the same transaction as the append. A paused process that wakes up with an older token appends nothing.

Done when token 11 has been stored and a write carrying token 10 is rejected, while the match phase stays what token 11 wrote.

## Step 13. Replica and session

Handbook lesson 9. Catalog and account may have one read replica. Ledger has none.

- `story`, `guide`, and `skill` may be read from the catalog replica.
- Stats used to open a match or to freeze a fighter are read from the catalog primary.
- Profile reads may use the account replica. The debit and credit responses return the new snapshot, so a balance is not read from a replica.
- A session sends the last version it has read and the last version it has written. A replica is used only when its position is at least that version. Writes go to the primary in the order of that session.

The four promises inside one session are read-your-writes, monotonic reads, monotonic writes, and writes-follow-reads. They are not linearizability.

Done when a lagged catalog replica still serves a hero story, a session that wrote an account row then read a replica behind that write is sent to the primary, and a balance read is served by the ledger primary.

## Step 14. Quorum for the lease

Handbook lessons 10 and 11, and the 4-node 2–2 case. Run a 5-member etcd beside house betting. The clock lease in step 12 is granted by that etcd. Game rows stay in MySQL.

Record two runs:

- A 5-member cluster split 3–2 still grants the lease from the group of 3.
- A 4-member cluster split 2–2 grants no new lease.

Done when both runs are executed and a match append still lands only in `bet_house_betting`.

## Step 15. Trace, SLO, and replay

Handbook lesson 15 and the security notes on secrets and internal calls.

- One trace id travels from `POST /bets` through house betting, the Kafka record, and the ledger append.
- Stake requests, errors, and latency are counted. The SLO is the 2-second deadline from step 10.
- `GET /auth/profile` and service logs do not include the password hash.
- A service accepts an internal call only with the credential the monolith sends. A body `accountId` alone is not authority.
- The runbook for a stuck outbox row and for a DLQ replay is `docs/operations/ops-runbook.md`, written in this step. A DLQ replay uses the original outbox id.

Done when one failed stake can be followed by its trace id from the HTTP call to the ledger row, a DLQ replay does not create a second effect, and the profile response has no password hash.

## What this plan does not build

- A second business such as orders, inventory, or fraud review.
- An implementation of Raft, Paxos, FLP, or a Byzantine protocol.
- A vector clock or a CRDT.
- XA or a shared transaction across service databases.
- A change to payout `amount × 2`, the level-up fee, the login grant of 100, the gem rules, or the socket names `betting`, `matching`, and `reward`.
