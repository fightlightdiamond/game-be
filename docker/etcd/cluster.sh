#!/bin/sh
set -e
docker network create game-be-etcd >/dev/null 2>&1 || true
cluster='etcd-1=http://etcd-1:2380,etcd-2=http://etcd-2:2380,etcd-3=http://etcd-3:2380,etcd-4=http://etcd-4:2380,etcd-5=http://etcd-5:2380'
index=0
for port in 2379 2479 2579 2679 2779; do
  index=$((index + 1))
  name="etcd-${index}"
  if docker ps --format '{{.Names}}' | grep -qx "$name"; then
    continue
  fi
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker run -d --name "$name" --network game-be-etcd --cap-add NET_ADMIN \
    -p "${port}:2379" game-be-etcd \
    --name "$name" \
    --data-dir /data \
    --listen-client-urls http://0.0.0.0:2379 \
    --advertise-client-urls "http://127.0.0.1:${port}" \
    --listen-peer-urls http://0.0.0.0:2380 \
    --initial-advertise-peer-urls "http://${name}:2380" \
    --initial-cluster "$cluster" \
    --initial-cluster-state new \
    --initial-cluster-token clock-5 \
    --heartbeat-interval 100 \
    --election-timeout 1000 >/dev/null
done
echo 'etcd 5 members: 127.0.0.1:2379,2479,2579,2679,2779'
