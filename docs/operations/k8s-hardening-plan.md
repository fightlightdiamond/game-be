# Hardening plan

The operator guide for the cutover is written when step 4 is installed. Until then this file is the decision. Backup, the Redis append-only file, the alert webhook, and the on-call sections are [k8s-production-plan.md](k8s-production-plan.md).

Steps 1 to 3 are installed. Step 4 has not been run. The live MySQL, Redis, Kafka, and etcd volumes are still `emptyDir`.

Raise the public edge, the lab secrets, and the disks the game data sits on. Idempotency keys, the outbox, the inbox, and the fencing token stay where the handbook and the tactical design put them.

This plan does not add a game rule. [k8s-infra-plan.md](k8s-infra-plan.md) stays the authority for the cluster that is running. [k8s-monitoring-plan.md](k8s-monitoring-plan.md) stays the authority for the scrape jobs and the four rules. [../system/bff-plan.md](../system/bff-plan.md) stays the authority for the public routes. This file owns the raise below. Where it maps a status that the BFF plan left at HTTP 500, this file wins for that status only.

## What is low today

The running manifests keep MySQL `root` / `hero`, `JWT_SECRET`, and `INTERNAL_TOKEN` in ConfigMap `game-be`. Redis has no password. CORS is open, and `joinRoom` accepts any room from a socket with no JWT. Grafana's installed password is `admin`. There is no rate limit and no Alertmanager.

MySQL, Redis, Kafka, and etcd use `emptyDir`. Replacing one of those pods drops the lab users, matches, and balances. Each game process is one replica.

The chart at `deploy/helm/game-be` already has Secret objects and `persistence.enabled: true`. It is not installed. Installing it over the current pods would replace the emptyDir volumes with empty claims.

## What stays

- One replica and strategy `Recreate` for each game process. A second house-betting pod would run a second cron next to the etcd lease. Durability comes from the volume.
- etcd stays five members. The advertise URLs stay `http://127.0.0.1:2379` and the next four ports.
- Host ports stay `33068`, `63791`, `9092`, `2379`, `2479`, `2579`, `2679`, `2779`, and `3003`.
- Kafka and etcd stay without their own authentication. Host clients use those ports on one machine. Which pods may open them is a NetworkPolicy.
- HTTP on localhost. An ingress, TLS, and cert-manager are a later plan.
- Prometheus retention stays 6 hours.
- `database_up` stays the database signal. mysqld_exporter, redis_exporter, and Kafka lag stay out.
- Handbook step 13 stays design-only.
- Steps 1 to 3 leave the current emptyDir pods running. Step 4 is the only step that deletes them, and only after an explicit yes.

## Step 1. Public edge

Roll this onto the current cluster. Rebuild `game-be:latest` and restart the seven Deployments. Leave MySQL, Redis, Kafka, and etcd as they are. Do not install the game chart.

### CORS

`app.enableCors()` and the notification gateway `origin: '*'` read one origin from `CORS_ORIGIN`. The live ConfigMap sets that value. When the variable is missing, the process allows only `http://127.0.0.1:3003`, the origin of this process's Swagger UI. A page on another origin is refused until that origin is added.

### Socket

`joinRoom` accepts only `match` and `all`. The handshake carries the same JWT the HTTP routes use. Notification already receives `JWT_SECRET` from ConfigMap `game-be`. A missing or invalid token disconnects the client. Any other room name is rejected.

The BFF proxy still does not add `x-internal-token`. `/socket.io` stays reachable without that header, and stays closed to a client with no JWT.

### Rate limit

The limit lives in memory on the one BFF process:

| Route | Key | Limit | Status |
|---|---|---|---|
| `POST /api/auth/sign-up`, `POST /api/auth/sign-in` | client address | 10 per minute | 429 `{ error: 'rate' }` |
| `POST /api/bets` | account id from the JWT | 30 per minute | 429 `{ error: 'rate' }` |

A second replica would not share the counter. The replica count stays 1.

### Register body

`email` must be an email address. `password` must be at least 8 characters. A failure is HTTP 422 from the existing ValidationPipe, before the account service is called.

### Statuses left at HTTP 500

Map these in the existing clients. The body is the body the service already returned:

| Case | Public status |
|---|---|
| Level-up `insufficient` | 409 |
| Level-up `missing` | 404 |
| Allocate `cap` | 409 |
| Roster `points` or `gems` | 409 |
| A catalog or house read that is not HTTP 200 | 502 `{ error: 'upstream' }` |

The 502 body does not include the upstream body. Swagger for these operations gains the new statuses. `GET /api/matches/:id`, history `page` and `limit`, and statistics `orderBy` stay as the BFF plan left them.

Done when an anonymous socket is disconnected, `joinRoom` of another name is rejected, a bad email on sign-up is 422, the 11th sign-in from one address in a minute is 429, a level-up with no ledger balance is 404 or 409 matching the ledger, and `GET /api/matches/current` is still 200.

## Step 2. Alerts

Upgrade Helm release `monitoring` only. Do not upgrade a game release. Do not run `scripts/k8s-up.sh`.

Add Alertmanager to `deploy/helm/monitoring`. It receives the four rules Prometheus already evaluates: ProcessDown, DatabaseDown, StakeDeadline, and EtcdNoLeader. There is no Slack and no email. The Service listens on port 9093. From the host, port-forward it to local port 9094 so host port 9093 stays free.

Grafana's password moves out of the committed default in the same upgrade. `deploy/helm/monitoring/values.local.yaml` is gitignored and holds the admin password. The committed values fail the upgrade when the password is empty or `admin`. The upgrade uses `-f deploy/helm/monitoring/values.local.yaml`.

Done when the four rules have a receiver, Alertmanager's UI answers on the port-forward, and a Grafana sign-in with `admin` / `admin` fails.

## Step 3. Chart for a durable install

Edit `deploy/helm/game-be` only. Do not install it onto the live cluster in this step.

`persistence.enabled` stays true. Sizes stay 8Gi for MySQL, 1Gi for Redis, 8Gi for Kafka, and 1Gi for each etcd member.

`deploy/helm/game-be/values.local.yaml` is gitignored. It holds the MySQL root password, the MySQL app password, the Redis password, `JWT_SECRET`, and `INTERNAL_TOKEN`. The committed `values.yaml` keeps the key names and empty strings. Helm refuses the install when any of those is empty or equals `hero`, `jwtsecret@123`, or `bet-herox-internal`.

The process keeps booting when those lab values are present. The current ConfigMap stays valid until step 4. The refusal is in the chart, so an image rebuild for step 1 does not take the running pods down.

MySQL's init creates user `game` and grants it only on `bet_catalog`, `bet_ledger`, `bet_house_betting`, `bet_roster`, `bet_account`, and `bet_notification`. The six services use that user. Root remains the account for the host port and is not placed in the service environment.

Redis starts with `requirepass`. House betting receives `REDIS_PASSWORD`. No other game process connects to Redis.

NetworkPolicy is default deny for these pods, plus the flows below, plus DNS to `kube-system`. Readiness probes must stay green. If this CNI drops probes from the node, the policy adds the node's pod CIDR.

| From | To | Port |
|---|---|---|
| bff | catalog, ledger, house-betting, roster, account, notification | the service port |
| catalog, ledger, house-betting, roster, account, notification | mysql | 3306 |
| house-betting | redis | 6379 |
| ledger, house-betting, roster, notification | kafka | 29092 |
| house-betting | etcd-0 through etcd-4 | 2379 |
| prometheus | the seven processes and the five etcd pods | the metrics port |
| grafana | prometheus | 9090 |
| alertmanager | prometheus | 9090 |

Traffic that enters through a NodePort is not covered by a NetworkPolicy. That is why the public checks are in step 1.

Done when `helm lint` and `helm template -f values.local.yaml` render PVCs, a Secret, the `game` user, the Redis password, and the policies, and `helm template` without that file fails. The live pods are unchanged.

## Step 4. Cutover

Start this step only after an explicit yes that the lab rows in the current emptyDir volumes can be dropped. Users, matches, and balances in those pods go away with the pods.

Do not `helm upgrade` the objects that `kubectl apply -f k8s/` created. Those volumes are emptyDir. A chart install that reuses the same names replaces the pods with empty claims.

The window is:

1. Confirm steps 1 and 2 meet their done lines, and step 3 renders.
2. Delete the seven game Deployments and the MySQL, Redis, Kafka, and etcd pods. Do not delete the Docker volumes of the stopped containers `game-be-mysql`, `game-be-redis`, `game-be-kafka`, and `etcd-1` through `etcd-5`. Do not run `minikube delete`.
3. `helm install game-be deploy/helm/game-be -f deploy/helm/game-be/values.local.yaml`.
4. Leave release `monitoring` in place.
5. Do not `terraform apply`. That configuration installs both releases and would repeat this wipe.

Done when a new sign-up is still there after the MySQL pod is deleted and comes back Ready, the MySQL PVC is bound, the service environment uses `game` rather than `root`, Redis `PING` without the password fails, and the host smoke checks pass.

## What this plan does not build

- A second replica of a game process.
- Kafka SASL, etcd client certificates, or a service mesh.
- An ingress and TLS.
- Database exporters and a consumer-lag gauge.
- A change to payout, the level-up fee, the login grant, the socket event names, or the rooms `match` and `all`.
- Handbook step 13.
- The cutover itself. Accepting this file does not delete the running volumes.
- The MySQL dump, the alert webhook, and the on-call sections. Those are [k8s-production-plan.md](k8s-production-plan.md).
