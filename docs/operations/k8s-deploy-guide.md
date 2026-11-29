# Infrastructure and deployment

How to run this project on Kubernetes. Design choices live in [k8s-infra-plan.md](k8s-infra-plan.md). This page is the operator path.

One release holds MySQL, Redis, Kafka, a five-member etcd, and seven processes: catalog, ledger, house-betting, roster, account, notification, and the public BFF. They share the `default` namespace and find each other by Service DNS.

## Layout

| Path | Role |
|---|---|
| `deploy/helm/game-be` | The release. Chart `game-be`, version `0.1.0`. |
| `deploy/terraform` | Installs that chart and waits until it is Ready. |
| `k8s/*.yaml` | The earlier set. Volumes there are `emptyDir`. The running release is the chart. |
| `scripts/k8s-up.sh` | Starts minikube and loads images, then applies `k8s/`. It is the local bootstrap, and it is not the release. |

The Helm chart is the deployment. Terraform calls the same chart. `kubectl apply -f k8s/` reapplies the earlier set and replaces the claims with `emptyDir`.

## What a release contains

| Workload | Kind | In-cluster address | Host address |
|---|---|---|---|
| mysql | Deployment | `mysql:3306` | `127.0.0.1:33068` |
| redis | Deployment | `redis:6379` | `127.0.0.1:63791` |
| kafka | Deployment | `kafka.default.svc.cluster.local:29092` | `127.0.0.1:9092` |
| etcd | StatefulSet, 5 members | `etcd-0.etcd:2379` … `etcd-4.etcd:2379` | `127.0.0.1:2379`, `2479`, `2579`, `2679`, `2779` |
| catalog | Deployment | `catalog:3011` | ClusterIP |
| ledger | Deployment | `ledger:3012` | ClusterIP |
| house-betting | Deployment | `house-betting:3013` | ClusterIP |
| roster | Deployment | `roster:3014` | ClusterIP |
| account | Deployment | `account:3015` | ClusterIP |
| notification | Deployment | `notification:3016` | ClusterIP |
| bff | Deployment | `bff:3003` | `127.0.0.1:3003` |

The running release uses MySQL user `game`. Root stays in Secret `mysql-root` and is the account for host port `33068`. Redis requires a password. `DB_SYNCHRONIZE` stays `false`. The app password, the Redis password, `JWT_SECRET`, and `INTERNAL_TOKEN` are in `deploy/helm/game-be/values.local.yaml`, which is not committed.

In the chart, those values live in Secret `game-be`, except the root password, which lives in Secret `mysql-root`. The other settings live in ConfigMap `game-be`. Pods do not read the host `.env`.

Kafka in the cluster uses the INTERNAL listener on `29092`. Host clients use the EXTERNAL listener on `9092`. `CLUSTER_ID` is `MkU3OEVBNTcwNTJENDM2Qk` and stays fixed for the life of a Kafka data directory.

etcd peers use the headless names. Each member advertises its client URL on the host NodePort so a process on the machine can keep the same `ETCD_ENDPOINTS`. Pods call the headless names directly.

Each game pod waits in an init container until the Services it calls accept a connection, then the process starts. catalog and account wait for MySQL. ledger, roster, and notification wait for MySQL and Kafka. house-betting waits for MySQL, Redis, Kafka, and `etcd-0.etcd`. The BFF waits for the six service ports. Helm waits until the Deployments are Ready (timeout 15 minutes from Terraform).

Chart defaults turn persistence on. MySQL, Redis, and Kafka each get a PersistentVolumeClaim. etcd gets one claim per member. `persistence.storageClass` empty means the cluster default StorageClass. Set `persistence.enabled=false` only when the volumes must stay `emptyDir`.

## Tools

- minikube with the Docker driver
- kubectl, context `minikube`
- Helm 3, for `helm upgrade --install`
- Terraform `>= 1.5` and the Helm provider `~> 2.16`, when the install goes through Terraform

Images use `imagePullPolicy: Never` except the init-container image `busybox:1.36`, which is `IfNotPresent`. The node must already hold `game-be:latest`, `game-be-etcd:latest`, `mysql:9092489f49fb`, `redis:c88d347edef6`, and `apache/kafka:3.8.1`.

## 1. Start the cluster

Stop the old containers that own the host ports, and leave their volumes on disk: `game-be-mysql`, `game-be-redis`, `game-be-kafka`, and `etcd-1` through `etcd-5`. The cluster and those containers cannot bind the same host ports.

```sh
minikube start --driver=docker --memory=4096 --cpus=2 \
  --extra-config=apiserver.service-node-port-range=2379-65535 \
  --ports=33068:33068,63791:63791,9092:9092,2379:2379,2479:2479,2579:2579,2679:2679,2779:2779,3003:3003,3030:3030,9090:9090
```

The NodePort range has to include `2379`, `9092`, `33068`, and `63791`. The Docker driver publishes a host port only when that port is listed at container create. A later `minikube start` on an existing cluster does not add `3003`. A cluster created before that port was listed reaches the BFF with:

```sh
kubectl port-forward svc/bff 3003:3003
```

`minikube stop` and `minikube start` on the same profile keep the node disk. Replacing a pod drops an `emptyDir`. A PersistentVolumeClaim stays with the claim.

## 2. Load images

Run this after the cluster is up, and again when the application image or the etcd image changes. `scripts/k8s-up.sh` runs these lines and then applies `k8s/`. Run the image lines on their own when the next step is Helm.

```sh
minikube image build -t game-be-etcd docker/etcd/
minikube image build -t game-be:latest .
minikube image load mysql:latest
minikube image load redis:latest
minikube image load apache/kafka:3.8.1
minikube ssh -- docker tag mysql:latest mysql:9092489f49fb
minikube ssh -- docker tag redis:latest redis:c88d347edef6
```

`game-be:latest` is one image. Deployments override the command, so catalog through notification start under `scripts/register-paths.js`, and the BFF starts at `node dist/main.js`.

## 3. Install the release

This minikube already runs release `game-be`. A fresh cluster installs it with the local values file. The committed chart refuses empty secrets and the lab values `hero`, `jwtsecret@123`, and `bet-herox-internal`.

```sh
helm upgrade --install game-be deploy/helm/game-be -f deploy/helm/game-be/values.local.yaml
```

Same install through Terraform:

```sh
terraform -chdir=deploy/terraform init
terraform -chdir=deploy/terraform apply
```

Terraform reads `~/.kube/config`, context `minikube`, namespace `default`. It sets `wait = true` and `timeout = 900`. That apply installs release `monitoring` as well. Both releases are already installed here. A code change uses the Helm upgrade in section 6.

`k8s/` is the earlier set. Applying it on this machine replaces the claims with `emptyDir` and puts the lab passwords back in ConfigMap `game-be`. Leave the running release on the chart. The cutover record is [k8s-hardening-plan.md](k8s-hardening-plan.md). The dump and the on-call page are [k8s-production-plan.md](k8s-production-plan.md).

Check the render before an install. Without the local values file, `helm template` fails on the empty secrets:

```sh
helm lint deploy/helm/game-be -f deploy/helm/game-be/values.local.yaml
helm template game-be deploy/helm/game-be -f deploy/helm/game-be/values.local.yaml
```

## 4. The release on this minikube

Release `game-be` is installed from `deploy/helm/game-be` with `deploy/helm/game-be/values.local.yaml`. MySQL, Redis, Kafka, and etcd use claims. A backup CronJob writes the six schemas to claim `mysql-backup`. Redis runs with `--appendonly yes`.

## 5. Confirm it is up

```sh
kubectl get pods -o wide
kubectl rollout status deployment/mysql
kubectl rollout status deployment/bff
kubectl rollout status statefulset/etcd
```

Fifteen pods should be Ready: mysql, redis, kafka, etcd-0 through etcd-4, and the seven game Deployments.

From the host, port-forward `svc/bff` to local port `3003` when that port is not published on the minikube container:

```sh
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3003/api/matches/current
```

`200` means the BFF reached house betting. A body with no open match is still `200`.

MySQL from the host: `127.0.0.1:33068`, user `root`, password from `mysqlRootPassword` in `deploy/helm/game-be/values.local.yaml`. Redis on `127.0.0.1:63791` answers `PING` only with the Redis password from that same file. A `PING` without it fails. Kafka: a client on `127.0.0.1:9092` sees the broker. etcd: `GET /health` on `2379`, `2479`, `2579`, `2679`, and `2779`.

`scripts/k8s-smoke.sh` reads the MySQL root password and the Redis password from `deploy/helm/game-be/values.local.yaml`. The host needs `mysql`, `redis-cli`, `kcat`, and `etcdctl`. A missing client is a missing CLI, and the Service can still be Ready.

## 6. Ship a code change

Rebuild the application image, then restart the processes that run it. Infra images stay when only game code changed.

```sh
minikube image build -t game-be:latest .
kubectl rollout restart deployment/catalog deployment/ledger deployment/house-betting \
  deployment/roster deployment/account deployment/notification deployment/bff
```

On this release, `helm upgrade game-be deploy/helm/game-be -f deploy/helm/game-be/values.local.yaml` rolls the same Deployments after the image is loaded. `imagePullPolicy: Never` reads the image already on the node, so the build has to finish before the rollout.

A values change (port, storage size, password, image tag) goes through the same Helm command, or through Terraform apply. `CLUSTER_ID` stays the value already written into a Kafka volume.

## 7. Monitoring

The operator steps are in [k8s-monitoring-guide.md](k8s-monitoring-guide.md). Release `monitoring` is separate from `helm upgrade --install game-be`. Grafana is http://127.0.0.1:3030 and Prometheus is http://127.0.0.1:9090 after the port-forward in that guide.

## 8. Leave these alone

- The Docker volumes of `game-be-mysql`, `game-be-redis`, `game-be-kafka`, and `etcd-1` … `etcd-5`. They hold the pre-cluster data.
- `docker-compose.yml`. It points at Zookeeper and host port `9093`. The live broker is `9092`.
- `DB_SYNCHRONIZE`. It stays `false`.
- A second copy of the game processes on the host while the Deployments are running. Two house-betting clocks would share one etcd.
- `minikube delete` on a profile that still has data you need.
