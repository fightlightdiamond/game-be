#!/bin/sh
set -eu

cd "$(dirname "$0")/.."
values=deploy/helm/game-be/values.local.yaml
root=$(awk -F': ' '/mysqlRootPassword:/ {print $2}' "$values")
redis=$(awk -F': ' '/redisPassword:/ {print $2}' "$values")

echo "--- MySQL ---"
mysql -h 127.0.0.1 -P 33068 -u root -p"$root" -e "SELECT 1" && echo "OK"

echo "--- Redis ---"
REDISCLI_AUTH="$redis" redis-cli -h 127.0.0.1 -p 63791 PING

echo "--- Kafka ---"
kcat -b 127.0.0.1:9092 -L 2>&1 | head -5 && echo "OK"

echo "--- etcd ---"
for port in 2379 2479 2579 2679 2779; do
  etcdctl --endpoints="http://127.0.0.1:${port}" endpoint health
done

echo "All infrastructure reachable."
