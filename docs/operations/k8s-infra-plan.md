# Kubernetes infra plan

Operator steps are in [k8s-deploy-guide.md](k8s-deploy-guide.md). Monitoring steps are in [k8s-monitoring-guide.md](k8s-monitoring-guide.md). The monitoring design is [k8s-monitoring-plan.md](k8s-monitoring-plan.md). The raise of the public edge, secrets, and disks is [k8s-hardening-plan.md](k8s-hardening-plan.md). Backup and the on-call page after that cutover are [k8s-production-plan.md](k8s-production-plan.md). That cutover is installed. Release `game-be` is the running set, and its volumes are claims. This file is the record of the move onto minikube. `k8s/` is the earlier set.

Move the running infrastructure and the seven game processes onto the local minikube cluster. MySQL, Redis, Kafka, and etcd stay reachable on the host ports below. Catalog, ledger, house betting, roster, account, notification, and the public process on port 3003 run as Deployments. Inside the cluster they use Service DNS. The public process is the Service `bff`, NodePort `3003`.

minikube is installed. `kubectl` points at the `minikube` context.

This plan does not add a game rule.

## What moves

| Piece | Runs today | Host address that must keep working |
|---|---|---|
| MySQL | container `game-be-mysql` | `127.0.0.1:33068`, user `root`, password `hero` |
| Redis | container `game-be-redis` | `127.0.0.1:63791`, database 0 |
| Kafka | container `game-be-kafka`, `apache/kafka:3.8.1`, KRaft | `127.0.0.1:9092` |
| etcd | five containers `etcd-1` … `etcd-5`, image `game-be-etcd` | `127.0.0.1:2379`, `2479`, `2579`, `2679`, `2779` |

`DB_SYNCHRONIZE` stays `false`. This move kept the internal token `bet-herox-internal`. The production plan rotates it after the cutover, and that rotation is installed.

The live broker is already `game-be-kafka` on `127.0.0.1:9092`. `docker-compose.yml` still maps `9093` and is not the broker this plan replaces. Host clients keep `KAFKA_BROKERS=127.0.0.1:9092`.

## What stays outside the cluster

- Rows already stored in the Docker MySQL. The new server starts empty. Each service creates its own database and tables on startup: `bet_catalog`, `bet_ledger`, `bet_house_betting`, `bet_roster`, `bet_account`, `bet_notification`. The public process does not open a database.
- Bull jobs in the Docker Redis. A new Redis has an empty database 0. The queue name stays `bet`.
- Mailhog, Elasticsearch, RabbitMQ, Zookeeper, and Kafdrop. They are not on the live path. `docker-compose.yml` is not applied. Do not run `docker swarm init`.

The old containers and the new cluster must not listen on these host ports at the same time.

## Environment variables

`.env.example` keeps the host addresses for a process started on the machine. Do not add a second copy there:

```dotenv
KAFKA_BROKERS=127.0.0.1:9092
ETCD_ENDPOINTS=http://127.0.0.1:2379,http://127.0.0.1:2479,http://127.0.0.1:2579,http://127.0.0.1:2679,http://127.0.0.1:2779
```

The Deployments do not read that file. `k8s/apps.yaml` sets the in-cluster addresses: MySQL `mysql:3306`, Redis `redis:6379`, Kafka `kafka.default.svc.cluster.local:29092`, etcd `http://etcd-0.etcd:2379` through `etcd-4.etcd:2379`, and each service URL on its Service name. `DB_SYNCHRONIZE` stays `false`. `JWT_SECRET` stays `jwtsecret@123`.

## How the host reaches a pod

minikube's Docker driver does not publish a Service onto `127.0.0.1` by itself. The default NodePort range is `30000`–`32767`, so the API rejects `2379`, `9092`, `33068`, and `63791` until the range is widened.

Stop the Docker containers that hold these ports first. Keep their volumes. Then start the cluster:

```sh
minikube start --driver=docker \
  --extra-config=apiserver.service-node-port-range=2379-65535 \
  --ports=33068:33068,63791:63791,9092:9092,2379:2379,2479:2479,2579:2579,2679:2679,2779:2779,3003:3003,3030:3030,9090:9090
```

Every manifest in this plan is applied in the `default` namespace. Each host port is a Service `nodePort`. A client on the machine dials the same address it dials today.

## 0. Build the etcd image into minikube

Run this after `minikube start`. The image must be inside the cluster before the StatefulSet can pull it:

```sh
minikube image build -t game-be-etcd docker/etcd/
```

This builds `docker/etcd/Dockerfile` inside the minikube VM, so it works on both Apple Silicon (arm64) and x86_64 hosts.

## 1. MySQL

One Deployment, one replica. Pin the image tag to the tag of the running `game-be-mysql` container at the moment of the move. Do not leave the tag as `latest`.

The Service accepts `root` / `hero` from the host on port 33068.

Volume strategy: `emptyDir` for the PoC. The files stay when the container process restarts inside the same pod. They are discarded when the pod is replaced, including a replacement on the same node. A later production manifest uses a PersistentVolumeClaim.

The services create the six databases. Do not import a dump in this plan.

Done when `mysql` on `127.0.0.1:33068` accepts `root` / `hero`, and a service start creates its database with `DB_SYNCHRONIZE` still false.

## 2. Redis

One Deployment, one replica, image used by `game-be-redis`, tag pinned the same way. No password. Database 0 is exposed on `127.0.0.1:63791`. Volume: `emptyDir`, with the same lifetime as the MySQL volume.

Done when `PING` from the host returns `PONG`.

## 3. Kafka

One Deployment, one replica, KRaft, image `apache/kafka:3.8.1`. No Zookeeper.

Three listeners. The Service is named `kafka` in `default`.

- **INTERNAL** `29092`. The broker advertises `kafka.default.svc.cluster.local:29092`. The Service targets pod port `29092`. This port is not published on the host.
- **CONTROLLER** `9093`. KRaft uses it for the single-node quorum. It is not an advertised listener and it is not a NodePort. The Service targets pod port `9093` so the DNS name in `KAFKA_CONTROLLER_QUORUM_VOTERS` resolves.
- **EXTERNAL** `9092`. The broker advertises `127.0.0.1:9092`. The Service `nodePort` is `9092` and its `targetPort` is `9092`.

`CLUSTER_ID` is fixed in the manifest. The same value is required for the life of a data directory. A replaced pod has an empty directory, and the same id starts a new single-node cluster.

```
KAFKA_PROCESS_ROLES=broker,controller
KAFKA_NODE_ID=1
CLUSTER_ID=<22-character id, fixed in the manifest>
KAFKA_LISTENERS=INTERNAL://0.0.0.0:29092,EXTERNAL://0.0.0.0:9092,CONTROLLER://0.0.0.0:9093
KAFKA_ADVERTISED_LISTENERS=INTERNAL://kafka.default.svc.cluster.local:29092,EXTERNAL://127.0.0.1:9092
KAFKA_LISTENER_SECURITY_PROTOCOL_MAP=INTERNAL:PLAINTEXT,EXTERNAL:PLAINTEXT,CONTROLLER:PLAINTEXT
KAFKA_INTER_BROKER_LISTENER_NAME=INTERNAL
KAFKA_CONTROLLER_LISTENER_NAMES=CONTROLLER
KAFKA_CONTROLLER_QUORUM_VOTERS=1@kafka.default.svc.cluster.local:9093
KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR=1
KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR=1
KAFKA_TRANSACTION_STATE_LOG_MIN_ISR=1
```

The first service that connects may create the topics, as it does today: `betting.public`, `betting.public.retry`, and `betting.public.dlq`, each with 3 partitions and replication factor 1.

Volume: `emptyDir`, with the same lifetime as the MySQL volume. KRaft metadata and log segments live here. Replacing the pod starts a new empty broker with the same `CLUSTER_ID`.

Done when a client on the host lists the broker at `127.0.0.1:9092` and the three topics exist with that shape.

## 4. etcd

Five members. One StatefulSet with 5 replicas, image `game-be-etcd` (built in step 0). Cluster token stays `clock-5`.

### Service topology

A single headless Service (`clusterIP: None`, name `etcd`) gives each pod a stable DNS name: `etcd-0.etcd`, `etcd-1.etcd`, …, `etcd-4.etcd`. Peers use these names.

Five separate NodePort Services expose each member's client port to the host. Every pod listens on `2379`. `targetPort` is `2379` on all five. `nodePort` is the host port:

| NodePort Service | Selector | nodePort | targetPort |
|---|---|---|---|
| `etcd-client-0` | `statefulset.kubernetes.io/pod-name: etcd-0` | `2379` | `2379` |
| `etcd-client-1` | `statefulset.kubernetes.io/pod-name: etcd-1` | `2479` | `2379` |
| `etcd-client-2` | `statefulset.kubernetes.io/pod-name: etcd-2` | `2579` | `2379` |
| `etcd-client-3` | `statefulset.kubernetes.io/pod-name: etcd-3` | `2679` | `2379` |
| `etcd-client-4` | `statefulset.kubernetes.io/pod-name: etcd-4` | `2779` | `2379` |

### Member configuration

Each pod receives its ordinal index from the StatefulSet hostname. The startup command uses it to compute:

- `--name etcd-${INDEX}`
- `--listen-client-urls http://0.0.0.0:2379`
- `--advertise-client-urls http://127.0.0.1:${2379 + INDEX * 100}`
- `--listen-peer-urls http://0.0.0.0:2380`
- `--initial-advertise-peer-urls http://etcd-${INDEX}.etcd:2380`
- `--initial-cluster etcd-0=http://etcd-0.etcd:2380,etcd-1=http://etcd-1.etcd:2380,etcd-2=http://etcd-2.etcd:2380,etcd-3=http://etcd-3.etcd:2380,etcd-4=http://etcd-4.etcd:2380`
- `--initial-cluster-token clock-5`

A member does not advertise `127.0.0.1` to its peers.

The daily cluster does not need `NET_ADMIN`. The old 3–2 split drilled with iptables on the Docker network, and this plan does not repeat that drill.

Volume: one `emptyDir` per pod, with the same lifetime as the MySQL volume. Replacing one pod drops that member's data. A later production manifest uses one PersistentVolumeClaim per member.

Done when a majority answers a get on `clock/holder`, and house betting can grant a clock lease through `ETCD_ENDPOINTS`.

## 5. Cut over

Stop the eight Docker containers before `minikube start`, because the host ports must be free: `game-be-mysql`, `game-be-redis`, `game-be-kafka`, and `etcd-1` through `etcd-5`. Leave them stopped. Do not delete their volumes, so the old MySQL data stays on disk.

Then start minikube, build the etcd image and the `game-be` image, and bring up MySQL, Redis, Kafka, and etcd. Run the smoke test below. Apply `k8s/apps.yaml` after those four are ready. Stop any game process still listening on the machine so only the Deployments serve the game.

One pass is enough: sign-in, one stake, one reveal or settle path that publishes to Kafka, and one clock grant. A refused stake is enough for the stake call. The grant must come from etcd. Call the public process through Service `bff` on port 3003.

Done when that pass finishes inside the cluster and those eight containers are not bound to the host ports.

### Smoke test script

Run after the cluster is up and before starting the services:

```sh
#!/bin/sh
set -e

echo "--- MySQL ---"
mysql -h 127.0.0.1 -P 33068 -u root -phero -e "SELECT 1" && echo "OK"

echo "--- Redis ---"
redis-cli -h 127.0.0.1 -p 63791 PING

echo "--- Kafka ---"
# Requires kcat or kafka CLI on the host
kcat -b 127.0.0.1:9092 -L 2>&1 | head -5 && echo "OK"

echo "--- etcd ---"
for port in 2379 2479 2579 2679 2779; do
  etcdctl --endpoints="http://127.0.0.1:${port}" endpoint health
done

echo "All infrastructure reachable."
```

Save as `scripts/k8s-smoke.sh` and run `chmod +x scripts/k8s-smoke.sh`.

## 6. Game processes

One image, `game-be:latest`, built with `minikube image build -t game-be:latest .` so the architecture matches the node. `imagePullPolicy` is `Never`.

`k8s/apps.yaml` runs seven Deployments from that image: catalog `3011`, ledger `3012`, house-betting `3013`, roster `3014`, account `3015`, notification `3016`, and bff `3003`. The six services are ClusterIP. `bff` is a NodePort on `3003`. The socket proxy uses `NOTIFICATION_URL`, which points at `http://notification:3016`.

In-cluster Kafka clients use the INTERNAL listener. etcd calls go to the headless names `etcd-0.etcd` through `etcd-4.etcd`. The host NodePorts for MySQL, Redis, Kafka, and etcd stay in place.

## 7. One release

The files in `k8s/` were the manifests before the cutover. Their volumes were `emptyDir`. The running release is `deploy/helm/game-be`.

`deploy/helm/game-be` is the release. One install creates MySQL, Redis, Kafka, etcd, the six services, and the BFF. Passwords and `JWT_SECRET` sit in Secret `game-be`. Each data volume is a PersistentVolumeClaim. Each game pod has an init container that waits for the Services it calls, then the process starts. Helm waits until the Deployments are Ready.

```sh
helm upgrade --install game-be deploy/helm/game-be
```

Terraform installs that same chart and waits for it:

```sh
terraform -chdir=deploy/terraform init
terraform -chdir=deploy/terraform apply
```

`scripts/k8s-up.sh` still only starts minikube and loads images. It is not the release.

## What this plan does not build

- A copy of the current MySQL data or Redis jobs.
- A change to payout, the level-up fee, the login grant, or the socket names.
- Handbook step 13, a read replica, or a second Kafka broker.
- The 3–2 and 2–2 partition drill inside Kubernetes.
- Elasticsearch, RabbitMQ, Mailhog, Zookeeper, or Kafdrop.
- `docker swarm init`, or `DB_SYNCHRONIZE=true`.
- The switch from these `emptyDir` volumes onto claims. That switch is the cutover in [k8s-hardening-plan.md](k8s-hardening-plan.md), and it has been run.
