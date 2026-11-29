# Monitoring plan

Operator steps are in [k8s-monitoring-guide.md](k8s-monitoring-guide.md).

Add a way to see whether the seven processes and their dependencies are up, and whether stakes are failing or passing the 2-second deadline. The signals stay in the cluster and are read in Grafana.

This plan does not add a game rule, a public route, or an eighth business service. [k8s-infra-plan.md](k8s-infra-plan.md) stays the authority for MySQL, Redis, Kafka, etcd, and the game Deployments. [k8s-deploy-guide.md](k8s-deploy-guide.md) stays the operator path for that release. This file owns only monitoring.

## What exists today

Kubernetes calls `GET /health` on catalog, ledger, house-betting, roster, account, and notification. That handler runs `SELECT DATABASE()` and `SHOW TABLES`. The BFF probe is TCP on port 3003. A failed probe marks the pod not Ready.

House betting keeps an in-memory stake meter. `GET /stakes/red` returns requests, errors, mean latency, and breaches of `sloMs` 2000. The meter resets when that pod is replaced. The route sits behind `x-internal-token`. The BFF does not publish it.

`x-trace-id` is stored on the stake saga, the outbox, and `ledger_traces`. A single stake can be looked up in MySQL after it happened.

None of these keep a history, and none of them show the seven processes on one screen.

## What this plan adds

Three processes, in their own Helm release `monitoring`. Installing that release leaves the game Deployments, MySQL, Redis, Kafka, and etcd as they are.

| Piece | Role |
|---|---|
| Prometheus | Scrapes `/metrics` and stores the series. One replica. Retention 6 hours. |
| kube-state-metrics | Reads pod Ready from the Kubernetes API so the dashboard can show a pod that is not Ready. |
| Grafana | One dashboard, provisioned by the chart. |

Prometheus, Grafana, and kube-state-metrics use upstream images with `imagePullPolicy: IfNotPresent` and a pinned tag in the chart values. No tag is `latest`. They are not built from this repository. The game image is rebuilt only because the processes gain a `/metrics` response.

## 1. What each process exposes

`GET /metrics` returns Prometheus text. The body has counters and gauges only. It has no account id, token, password, stake amount, or table name.

The six services share one writer in `libs/service-host`. The monolith on port 3003 must not import `libs/`. Its writer is a small copy next to the other duplicated helpers in `src/`, and it emits only `process_up`.

The InternalGuard allows `/metrics` the same way it allows `/health`: no `x-internal-token`. Every other route still requires the token. `/stakes/red` stays a JSON snapshot for the runbook and stays behind the token.

On the BFF the global prefix is `api`. `/metrics` is excluded from that prefix, so Prometheus scrapes `http://bff:3003/metrics`. The six services have no prefix, so their path is `http://<service>:<port>/metrics`.

Each of the six services emits:

```
process_up 1
database_up 1
```

`database_up` is `1` when `SELECT DATABASE()` succeeds and `0` when it throws. The handler still returns HTTP 200 in both cases, so Prometheus stores the `0` instead of treating the scrape as down. A process that is not listening fails the scrape, and Prometheus records `up` as `0` for that target.

House betting also emits the stake meter as counters, from the same `StakeRed` object `GET /stakes/red` already reads:

```
stake_requests_total
stake_errors_total
stake_deadline_breaches_total
stake_latency_ms_sum
```

`stake_latency_ms_sum` divided by `stake_requests_total` is the mean latency. The JSON field `latencyMs` stays the rounded mean.

etcd 3.5.17 already serves `/metrics` on the client port. Prometheus scrapes `etcd-0.etcd` through `etcd-4.etcd` on port 2379. No change to the etcd image or the advertise URLs.

Done when a curl with no internal token gets HTTP 200 and a body that contains `process_up` from each of the seven processes, `database_up` from each of the six services, and the four stake counters from house betting. A request to `/stakes/red` without the token still gets 401.

## 2. The monitoring release

Chart `deploy/helm/monitoring`. Release name `monitoring`, namespace `default`, the same `nodeSelector` as the game chart (`kubernetes.io/hostname: minikube`).

Prometheus scrape jobs, static Service DNS:

| Job | Target |
|---|---|
| catalog | `catalog:3011` |
| ledger | `ledger:3012` |
| house-betting | `house-betting:3013` |
| roster | `roster:3014` |
| account | `account:3015` |
| notification | `notification:3016` |
| bff | `bff:3003` |
| etcd | `etcd-0.etcd:2379` … `etcd-4.etcd:2379` |
| kube-state-metrics | the kube-state-metrics Service |

Scrape interval is 15 seconds. Prometheus keeps 6 hours of samples. The volume is a PersistentVolumeClaim of 2Gi when `persistence.enabled` is true, and an `emptyDir` when it is false. Grafana is provisioned from the chart, so its disk is an `emptyDir`. A replaced Grafana pod comes back with the same dashboard.

kube-state-metrics gets a ClusterRole that can read pods. That is the API access it needs in order to report Ready.

Host doors, for a cluster whose `minikube start` publishes them:

| Service | NodePort |
|---|---|
| Grafana | `3030` |
| Prometheus | `9090` |

The minikube container only publishes ports that were listed when it was created. The cluster running today does not publish `3030` or `9090`. On that cluster the door is:

```sh
kubectl port-forward svc/grafana 3030:3000
kubectl port-forward svc/prometheus 9090:9090
```

A future `minikube start` adds `3030:3030,9090:9090` to `--ports`. This plan does not recreate the cluster.

Grafana signs in with the user and password in Secret `monitoring`. The committed chart rejects an empty password and `admin`. The install file is `deploy/helm/monitoring/values.local.yaml`.

Install, after the game image with `/metrics` is loaded and the seven Deployments are running:

```sh
helm upgrade --install monitoring deploy/helm/monitoring
```

Terraform grows a second `helm_release` named `monitoring` in `deploy/terraform`, with the same kubeconfig and the same namespace. Applying it does not upgrade the `game-be` release.

Done when Prometheus shows the nine jobs up, and Grafana on port 3030 opens the game dashboard.

## 3. The dashboard and the rules

One dashboard, titled `game-be`, stored in the chart and loaded when Grafana starts.

Panels:

- The seven game pods and the five etcd pods, Ready or not, from kube-state-metrics.
- Scrape `up` for the seven processes.
- `database_up` for the six services.
- Stake request rate, error rate, and deadline breaches, from the house-betting counters.
- Mean stake latency, from `stake_latency_ms_sum` and `stake_requests_total`.
- etcd has a leader, from the etcd metric `etcd_server_has_leader`.

Prometheus evaluates four rules. They appear in the Prometheus UI. Alertmanager posts them to the `oncall` receiver. That delivery is [k8s-production-plan.md](k8s-production-plan.md).

| Rule | Fires when |
|---|---|
| ProcessDown | a game target has `up == 0` for 2 minutes |
| DatabaseDown | `database_up == 0` for 2 minutes |
| StakeDeadline | `stake_deadline_breaches_total` increases over 5 minutes |
| EtcdNoLeader | `etcd_server_has_leader == 0` for 1 minute |

## 4. Order of work

1. Add `/metrics` and the guard exception. Cover them with the existing unit tests. `GET /stakes/red` keeps its JSON shape.
2. Rebuild `game-be:latest` into minikube and restart the seven Deployments. Leave MySQL, Redis, Kafka, and etcd running.
3. Install the `monitoring` release. Pull the three upstream images into the node. Do not run `scripts/k8s-up.sh` for this, and do not `helm upgrade` the `game-be` release as part of it.
4. Open Grafana and confirm the panels with one stake that the ledger refuses. That stake increments `stake_requests_total` and `stake_errors_total`. A stake inside 2 seconds does not increment `stake_deadline_breaches_total`.

## What this plan does not build

- Loki, Elasticsearch, or a log store. Pod logs stay on the node and are read with `kubectl logs`.
- Jaeger or any other trace product. A stake is still followed by `x-trace-id` in MySQL.
- Slack, email, or a paging product. Alertmanager with an empty receiver is [k8s-hardening-plan.md](k8s-hardening-plan.md). A webhook that reaches the operator is [k8s-production-plan.md](k8s-production-plan.md).
- mysqld_exporter, redis_exporter, and a Kafka exporter. MySQL trouble shows up as `database_up 0` on the service that lost the connection. Kafka consumer lag is a later gauge on ledger, roster, and notification.
- The kube-prometheus-stack umbrella, node-exporter, or a second Grafana.
- A public BFF route for `/metrics`, `/stakes/red`, or `/stakes/meter`.
- A change to payout, the level-up fee, the login grant, the socket names, or handbook step 13.
- Recreating minikube, or moving the game volumes. That move is the cutover in [k8s-hardening-plan.md](k8s-hardening-plan.md), and it has been run.
