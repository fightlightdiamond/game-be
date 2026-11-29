# Production operation plan

The operator path for a stuck row and a page is [ops-runbook.md](ops-runbook.md). This file is the record of the lab.

Steps 1 to 5 are installed on this minikube. Release `game-be` is revision 2. MySQL, Redis, Kafka, etcd, and the backup sit on claims. A sign-up survived a MySQL pod delete. Redis append-only kept a key across a pod delete. A flushed queue left a match `Open`, and `POST /clock/grant` plus reveal and settle finished it. Replaying that `RewardsPaid` left the balance unchanged. `betting.public` survived a Kafka pod delete. `INTERNAL_TOKEN` was rotated: the previous value is rejected and the value in `deploy/helm/game-be/values.local.yaml` is accepted. Release `monitoring` is revision 6. Alertmanager uses claim `alertmanager-data` and posts to the `oncall` Service named in `deploy/helm/monitoring/values.local.yaml`. A firing `ProcessDown` arrived there. A Grafana sign-in with `admin` / `admin` fails. The runbook sections are in [ops-runbook.md](ops-runbook.md).

This file is the local lab. The operator practices a pod restart, a lost queue, a dump, and a secret roll on this minikube. [k8s-hardening-plan.md](k8s-hardening-plan.md) owns the public edge and the cutover window. This file owns the Redis append-only file, the MySQL dump, the alert webhook, and the on-call sections of the runbook. [k8s-monitoring-plan.md](k8s-monitoring-plan.md) stays the authority for the four rules and the 6-hour retention. [k8s-infra-plan.md](k8s-infra-plan.md) stays the authority for the cluster shape. [ops-runbook.md](ops-runbook.md) stays the authority for a stuck outbox row.

One operator, on the machine that runs this minikube, answers a page. There is no rota and no second site.

## What a claim alone leaves open

A PersistentVolumeClaim keeps a pod restart from wiping the data directory. On this cluster the claim and MySQL share one minikube disk, so a dead disk takes both. Redis is running with `--appendonly yes`. Alertmanager's receiver is `oncall`, and its silences sit on claim `alertmanager-data`. Grafana's dashboard files come from the chart; edits made in the UI sit on `emptyDir` and disappear when that pod is replaced.

Money is in MySQL. One dump contains all six schemas from one moment, and a restore loads all six together. The outbox is how a lost Kafka log is published again, with the same outbox id. Queue `bet` holds `FIGHT_QUEUE` at 2 minutes and `REWARD_QUEUE` at 5 minutes, both measured from open. The append-only file keeps those jobs across a pod delete. When the queue itself is gone, the operator grants a token and calls reveal and settle. The clock lease is granted again. A stake saga does not reveal a match.

## What stays

- minikube, one node, one replica, strategy `Recreate`.
- Host ports `33068`, `63791`, `9092`, `2379`, `2479`, `2579`, `2679`, `2779`, and `3003`.
- etcd stays five members. The advertise URLs stay `http://127.0.0.1:2379` and the next four ports.
- Kafka and etcd stay without their own authentication.
- HTTP on localhost. An ingress, TLS, and cert-manager stay out.
- Prometheus retention stays 6 hours. `database_up` stays the database signal.
- Handbook step 13 stays design-only.
- The cutover window in the hardening plan stays the only way onto the claims. Do not `helm upgrade` the objects that `kubectl apply -f k8s/` created.
- Do not `terraform apply`. Do not `minikube delete`. Do not delete the Docker volumes of the stopped containers `game-be-mysql`, `game-be-redis`, `game-be-kafka`, and `etcd-1` through `etcd-5`.

## Step 1. Chart edits, cluster unchanged

Edit the charts only. Do not install release `game-be`. Do not run `scripts/k8s-up.sh`.

Redis's command gains `--appendonly yes`. The file is written under the existing `/data` mount, which step 2 places on claim `redis-data`.

The game chart gains CronJob `mysql-backup` and claim `mysql-backup` of 1Gi. The job uses the MySQL image. It dumps `bet_catalog`, `bet_ledger`, `bet_house_betting`, `bet_roster`, `bet_account`, and `bet_notification` as root. The password comes from Secret `mysql-root`. The job writes one gzipped file and keeps the newest 7. The log line is the file name. The MySQL ingress rule that opens port 3306 with no `from` already allows this job, because that rule exists for the host port. This step adds no wider rule.

The monitoring chart gains `alertmanager.webhookUrl`. The committed value is empty. `deploy/helm/monitoring/values.local.yaml` holds the real URL and stays gitignored. An empty URL leaves the receiver named `empty`, so an upgrade of the current release still works. A set URL switches the receiver to `oncall` and posts with `webhook_configs`. The pod template carries a checksum of that config, because the file is mounted with `subPath` and a ConfigMap edit does not reload it. Alertmanager's data volume becomes claim `alertmanager-data` of 1Gi, so a silence survives a new pod. Grafana stays on `emptyDir`.

Done when `helm template` of the game chart with its local values renders `--appendonly yes`, the CronJob, and claim `mysql-backup`, and `helm template` of the monitoring chart with a sample URL renders receiver `oncall`. The live pods are unchanged.

## Step 2. Cutover

This step is step 4 of [k8s-hardening-plan.md](k8s-hardening-plan.md). Start it only after an explicit yes that the lab rows in the current emptyDir volumes can be dropped.

The install is the chart from step 1, so the MySQL claim, the Redis append-only file, and claim `mysql-backup` arrive in that install. Leave release `monitoring` in place. After the game pods are Ready, upgrade `monitoring` with the local values so Alertmanager rolls onto `alertmanager-data`. Set the webhook URL in that upgrade only when step 4 of this plan has a URL to put there. Do not `terraform apply`.

Done when the hardening step 4 checks pass and `CONFIG GET appendonly` on Redis is `yes`.

## Step 3. Restore drill

Run this after step 2. One sign-up exists.

Run Job `mysql-backup` once. Copy the newest dump from the pod onto the host, outside the minikube container. That file is the copy that survives a dead minikube disk. Do not commit it.

Restore the dump into schema `bet_restore` on the same server. Compare its account row count with `bet_account`. Drop `bet_restore`. Leave the six live schemas as they are. A later restore that overwrites live data loads that same dump of all six schemas. Loading one schema from an older dump than the other five can credit a payout the house stream does not contain.

Delete the MySQL pod. When it is Ready the same sign-up is still there, from the claim. The dump is the recovery for a bad migration or a dropped table.

Write a Redis key, delete the Redis pod, and read the key after it is Ready. A delayed job still listed after that delete is the append-only file doing its job.

Then drop the queue on purpose with `FLUSHALL`. Open a match, or use the one just opened, and read:

```sql
SELECT match_id, phase,
       JSON_UNQUOTE(JSON_EXTRACT(payload, '$.openedAt')) AS opened_at
FROM bet_house_betting.match_snapshots
WHERE phase IN ('Open', 'Revealed');
```

The match stays `Open` past 2 minutes, because `FIGHT_QUEUE` is gone. Port-forward `svc/house-betting` to local port 3013. Wait out a `waiting` response. The lease is 10 seconds.

```bash
curl -s -X POST http://127.0.0.1:3013/clock/grant \
  -H 'content-type: application/json' \
  -H 'x-internal-token: <current internal token>' \
  -d '{"holder":"operator"}'
```

A body `{ "token": <n> }` is the grant. `503` with `waiting` means retry after `until`. `503` with `quorum` means the five etcd members are the problem to fix first. For each `Open` row whose `opened_at` is older than 2 minutes, `POST /matches/<match_id>/reveal` with that token. For each `Revealed` row whose `opened_at` is older than 5 minutes, `POST /matches/<match_id>/settle` with that token. Leave the MySQL `clock_lease` row unused. Leave the advertise URLs as they are.

Settle one match. Read its `RewardsPaid` row from `public_outbox`. `POST /outbox/replay` with that id as `outboxId`, `attempt` 0, the same kind, the same body, and `traceId` when the row has one. The winning balance is the same number before and after.

Delete the Kafka pod. When it is Ready, topic `betting.public` is still there. If that claim is lost, recovery is `POST /outbox/publish` for rows whose `published_at` is null. A row already marked published is the replay above, with the same outbox id. A new id is a new effect.

etcd's claim holds the member. The keys are `clock/holder` and `clock/token`. Balances are in MySQL. A lost lease is the next grant.

Done when `bet_restore` matched and was dropped, the host has one dump, the Redis key survived a pod delete, the flushed match reached `Settled`, the replay left the balance unchanged, and `betting.public` survived.

## Step 4. Page a person

Put one webhook URL in `deploy/helm/monitoring/values.local.yaml` and upgrade release `monitoring`. The URL stays out of git.

Post one firing alert named `ProcessDown` to Alertmanager. The webhook receives that name. A Grafana sign-in with `admin` / `admin` still fails.

[ops-runbook.md](ops-runbook.md) gains five sections:

| Section | What the operator does |
|---|---|
| ProcessDown | Read the pod and its logs. Roll that Deployment. Leave MySQL, Redis, Kafka, and etcd in place when the down target is an app pod. |
| DatabaseDown | See that MySQL is Ready and its claim is bound. A restore uses the newest host dump of all six schemas together, after an explicit yes to overwrite them. |
| StakeDeadline | Read `GET /stakes/red` and `ledger_traces`. A breach is a slow stake. A replay uses the original outbox id. |
| EtcdNoLeader | Read the five members. Leave the advertise URLs. The next grant issues a token. MySQL rejects a stale token. |
| Apiserver cannot reach `127.0.0.1:2379` | Inside the minikube container, flush nat chain `KUBE-NODEPORTS`, confirm kube-etcd speaks TLS on `127.0.0.1:2379`, and start the apiserver container. kube-proxy writes those rules again. Leave the game etcd NodePort in place. Do not `minikube delete`. |

The fifth case is not one of the four Prometheus rules. The API is down, so Prometheus may be down with it. The section exists because this node's NodePort rules have no destination port and can take the apiserver's etcd connection.

Done when the test alert arrives at the URL and the five sections are in the runbook.

## Step 5. Rotate the internal token

Run this after step 2. Change `INTERNAL_TOKEN` in `deploy/helm/game-be/values.local.yaml` to a new value other than `bet-herox-internal`. Upgrade release `game-be`. A call with the old token is rejected. A call with the new token reaches a route that checks it.

The runbook gains three short rotations. The done line executes only the first.

- `INTERNAL_TOKEN`: edit the local values, upgrade, roll the seven app pods.
- `JWT_SECRET`: the same upgrade. Every current token stops verifying.
- MySQL app password and `REDIS_PASSWORD`: change the server password and the Secret, then roll the pods that read them. Root stays in Secret `mysql-root` and stays off the service environment.

Done when the old internal token fails, the new one succeeds, and the runbook lists the three rotations.

## What this plan does not build

- A second replica, a second node, or a cluster that is not this minikube.
- An ingress, TLS, or cert-manager.
- Kafka SASL or etcd client certificates.
- Database exporters, a longer Prometheus retention, a log store, or a trace product.
- A paging product, a multi-person rota, or an SLA.
- A Kafka backup or an etcd backup. A lost Kafka log is republished from the outbox. A lost clock lease is granted again.
- A claim for Grafana. Dashboards are the files in the monitoring chart.
- Handbook step 13.
- `terraform apply`, `minikube delete`, or deleting the stopped containers' Docker volumes.
- Step 2 of this file, until the explicit yes in the hardening plan.
