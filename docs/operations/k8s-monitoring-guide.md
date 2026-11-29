# Monitoring

How to read and reinstall the monitoring release. Design choices live in [k8s-monitoring-plan.md](k8s-monitoring-plan.md). Game install steps live in [k8s-deploy-guide.md](k8s-deploy-guide.md).

Release name `monitoring`, namespace `default`, chart `deploy/helm/monitoring`. It is a second Helm release. Upgrading it leaves the `game-be` release and the MySQL, Redis, Kafka, and etcd pods as they are.

## What is running

| Piece | Workload | In-cluster address | Host door |
|---|---|---|---|
| Prometheus | Deployment `prometheus` | `prometheus:9090` | `127.0.0.1:9090` |
| Grafana | Deployment `grafana` | `grafana:3000` | `127.0.0.1:3030` |
| kube-state-metrics | Deployment `kube-state-metrics` | `kube-state-metrics:8080` | ClusterIP |

Prometheus keeps 6 hours of samples on a 2Gi PersistentVolumeClaim. Grafana loads dashboard `game-be` from the chart. Replacing the Grafana pod brings the same dashboard back. Sign-in user is `admin`. The password is in `deploy/helm/monitoring/values.local.yaml`, which is not committed. Secret `monitoring` holds that password.

Prometheus scrapes every 15 seconds. Nine jobs, thirteen targets: catalog `3011`, ledger `3012`, house-betting `3013`, roster `3014`, account `3015`, notification `3016`, bff `3003`, five etcd members on port `2379`, and kube-state-metrics.

## Open the screens

The minikube container publishes `3030` and `9090` only when those ports were listed at container create. On the cluster created before that list, open the doors with:

```sh
kubectl port-forward svc/grafana 3030:3000
kubectl port-forward svc/prometheus 9090:9090
```

Grafana: http://127.0.0.1:3030, user `admin`. The password is in `deploy/helm/monitoring/values.local.yaml`. The dashboard title is `game-be`.

Prometheus: http://127.0.0.1:9090. Status, then Targets, lists the thirteen targets. Status, then Rules, lists the four rules.

A target is healthy when its health is `up`. From inside the cluster, without the port-forward:

```sh
kubectl exec deploy/bff -- node -e 'fetch("http://prometheus:9090/api/v1/targets").then(r=>r.json()).then(j=>console.log(j.data.activeTargets.map(t=>t.labels.job+" "+t.health).join("\n")))'
```

## What each panel means

| Panel | Reads | A bad reading |
|---|---|---|
| Pods Ready | `kube_pod_status_ready` for catalog, ledger, house-betting, roster, account, notification, bff, and etcd-0 … etcd-4 | A line at 0. The pod is not Ready. |
| Scrape up | Prometheus `up` for the seven game jobs | A line at 0 for 2 minutes fires ProcessDown. The process is not answering `/metrics`. |
| Database up | `database_up` on the six services | 0 means `SELECT DATABASE()` failed. The process is still up. Fires DatabaseDown after 2 minutes. |
| Stake rate | request rate, error rate, and deadline breaches over 5 minutes | Errors climb when stakes are refused. Breaches climb when a stake passes 2 seconds. A breach fires StakeDeadline. |
| Mean stake latency | `stake_latency_ms_sum / stake_requests_total` | The mean since this house-betting pod started. The stake deadline is 2000 ms. |
| etcd has leader | `min(etcd_server_has_leader)` | 0 fires EtcdNoLeader after 1 minute. |

The Pods Ready panel does not draw MySQL, Redis, Kafka, Prometheus, or Grafana. Those pods are still in kube-state-metrics. They are not on this dashboard.

Stake counters live in the house-betting process. Replacing that pod starts them at 0. The samples Prometheus already stored stay until the 6-hour retention drops them.

## Series on `/metrics`

`GET /metrics` needs no `x-internal-token`. The body has no account id, token, password, stake amount, or table name.

| Series | Who emits it | Meaning |
|---|---|---|
| `process_up` | all seven processes | 1 while the process serves `/metrics` |
| `database_up` | the six services | 1 when `SELECT DATABASE()` succeeds, 0 when it throws. HTTP status stays 200. |
| `stake_requests_total` | house-betting | Stakes recorded since the pod started |
| `stake_errors_total` | house-betting | Those stakes that failed |
| `stake_deadline_breaches_total` | house-betting | Failed on the deadline, or slower than 2000 ms |
| `stake_latency_ms_sum` | house-betting | Sum of stake latency in milliseconds |
| `etcd_server_has_leader` | each etcd member | 1 when that member has a leader |

The BFF serves `/metrics` beside the `api` prefix, at `http://bff:3003/metrics`. It emits `process_up` only. The public client prefix stays `/api`.

`GET /stakes/red` is still the JSON snapshot: requests, errors, mean `latencyMs`, breaches, `sloMs` 2000. It stays behind `x-internal-token`. One refused stake with a fast response increases `stake_requests_total` and `stake_errors_total` and leaves `stake_deadline_breaches_total` unchanged.

A single stake is still followed by `x-trace-id` in the stake saga, the outbox, and `ledger_traces`. The dashboard does not show that id.

## Rules

Prometheus evaluates these. They show under Status, Rules. Nothing sends mail or chat.

| Rule | Fires when |
|---|---|
| ProcessDown | a game target has `up == 0` for 2 minutes |
| DatabaseDown | `database_up == 0` for 2 minutes |
| StakeDeadline | `stake_deadline_breaches_total` increases over 5 minutes |
| EtcdNoLeader | `etcd_server_has_leader == 0` for 1 minute |

## Install again

Install after the seven processes answer `GET /metrics`. The three upstream images use `imagePullPolicy: IfNotPresent` and the tags in `deploy/helm/monitoring/values.yaml`.

```sh
helm upgrade --install monitoring deploy/helm/monitoring
```

Terraform installs the same chart as a second release and does not upgrade `game-be`:

```sh
terraform -chdir=deploy/terraform apply
```

A change to the metric text is a game-image change. Rebuild `game-be:latest` into minikube and restart the seven game Deployments before expecting a new series. Leave MySQL, Redis, Kafka, and etcd running. `scripts/k8s-up.sh` is not the way to refresh this release.

Check the render before an install:

```sh
helm lint deploy/helm/monitoring
helm template monitoring deploy/helm/monitoring
```

## What these screens leave out

- Redis, Kafka, and MySQL have no exporter. A lost MySQL connection shows up as `database_up 0` on the service that called it. Kafka consumer lag is not a series. Redis trouble shows up when house-betting stops answering.
- Sign-in, level-up, claim, gem, and the socket have no request, error, or latency series. The BFF emits `process_up` only.
- A `parked` outbox row is read in MySQL, as [the operations note](./ops-runbook.md) describes. It is not a panel.
- Pod logs stay on the node. Read them with `kubectl logs`. There is no log store and no trace product.
- The node’s CPU, memory, and disk are not scraped.
- Samples older than 6 hours are dropped.

## Leave these alone

- Secret `monitoring` holds the Grafana password. The committed chart rejects an empty password and `admin`. The value used here is in `deploy/helm/monitoring/values.local.yaml`.
- `/stakes/red` and `/stakes/meter` stay off the public BFF.
- Metric labels stay free of account ids and amounts.
- `helm upgrade --install game-be` is a different release. Use it when the game chart changes, not when Grafana changes.
