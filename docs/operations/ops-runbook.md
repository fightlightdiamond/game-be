# Operations

Internal calls send `x-internal-token`. The running value is `INTERNAL_TOKEN` from Secret `game-be`. The process uses `bet-herox-internal` only when that variable is unset. `GET /health` stays open. A body `accountId` does not authorize the call.

A stake's trace id is the `x-trace-id` header. `POST /bets` creates one and sends it to house betting. House betting stores it on the stake saga and sends it on the ledger debit. The ledger writes `ledger_traces` for that id, including a refused debit that stores no idempotency key and no `ledger_events` row. The HTTP response carries the same `traceId`.

A public Kafka record carries `traceId` and the `x-trace-id` header when the outbox row has `trace_id`, or when a replay supplies `traceId`. The ledger stores that id on the credit. The trace is a correlation id. It is not a credential.

`GET /stakes/red` on house betting reports stake requests, errors, mean latency, and breaches of the 2-second stake deadline.

`GET /auth/profile` and the account register response omit the password hash. Service logs do not print it.

## A stuck outbox row

A row in `bet_house_betting.public_outbox` is stuck when `published_at` is null and it is due. Read it:

```sql
SELECT id, kind, payload, attempts, disposition, trace_id, next_attempt_at
FROM public_outbox
WHERE published_at IS NULL
ORDER BY id;
```

`pending` means the publisher will try again. `parked` means it stopped after repeated broker failures. Fix the broker, then set the row back to pending:

```sql
UPDATE public_outbox
SET disposition = 'pending', next_attempt_at = NULL
WHERE id = <outbox id> AND published_at IS NULL;
```

Then `POST /outbox/publish` on house betting with the internal token. The publisher produces the same outbox id.

## A DLQ replay

Replay with the original outbox id. A new id is a new effect. The body is the original public payload, and `traceId` is the original trace when the row has one.

```bash
curl -s -X POST http://127.0.0.1:3013/outbox/replay \
  -H 'content-type: application/json' \
  -H 'x-internal-token: <current internal token>' \
  -d '{"outboxId":<outbox id>,"kind":"RewardsPaid","attempt":0,"traceId":"<trace>","body":<original payload>}'
```

The consumers already applied that outbox id, so the replay appends no second credit, gem, or socket emit. Inbox rows in `bet_ledger`, `bet_roster`, and `bet_notification` are the record of the first effect.

## ProcessDown

Read the pod and its logs. Roll that Deployment. Leave MySQL, Redis, Kafka, and etcd in place when the down target is an app pod.

## DatabaseDown

See that MySQL is Ready and its claim is bound. A restore uses the newest dump of all six schemas together, after an explicit yes to overwrite them. The dump is one moment. Loading one schema from an older dump than the other five can credit a payout the house stream does not contain.

## StakeDeadline

Read `GET /stakes/red` and `ledger_traces` for the trace. A breach is a slow stake. A replay uses the original outbox id from the section above.

## EtcdNoLeader

Read the five members. Leave the advertise URLs as they are. The next `POST /clock/grant` issues a token. MySQL rejects a stale token. Leave the MySQL `clock_lease` row unused.

A match stays `Open` or `Revealed` when queue `bet` has lost `FIGHT_QUEUE` or `REWARD_QUEUE`. Port-forward `svc/house-betting` to local port 3013. The lease is 10 seconds. A `503` body `waiting` means retry after `until`. A `503` body `quorum` means the members are the problem to fix first.

```bash
curl -s -X POST http://127.0.0.1:3013/clock/grant \
  -H 'content-type: application/json' \
  -H 'x-internal-token: <current internal token>' \
  -d '{"holder":"operator"}'
```

```sql
SELECT match_id, phase,
       JSON_UNQUOTE(JSON_EXTRACT(payload, '$.openedAt')) AS opened_at
FROM bet_house_betting.match_snapshots
WHERE phase IN ('Open', 'Revealed');
```

For each `Open` row whose `opened_at` is older than 2 minutes, `POST /matches/<match_id>/reveal` with the granted token. For each `Revealed` row whose `opened_at` is older than 5 minutes, `POST /matches/<match_id>/settle` with that token.

## Apiserver cannot reach 127.0.0.1:2379

Inside the minikube container, flush nat chain `KUBE-NODEPORTS`, confirm kube-etcd speaks TLS on `127.0.0.1:2379`, and start the apiserver container. kube-proxy writes those rules again. Leave the game etcd NodePort in place. Do not `minikube delete`.

## Secret rotation

Edit `deploy/helm/game-be/values.local.yaml` and upgrade release `game-be`. That file stays uncommitted.

- `INTERNAL_TOKEN`: roll the seven app pods. A call with the old token is rejected.
- `JWT_SECRET`: the same upgrade. Every current token stops verifying.
- MySQL app password and `REDIS_PASSWORD`: change the server password and Secret `game-be`, then roll the pods that read them. Root stays in Secret `mysql-root` and stays off the service environment.
