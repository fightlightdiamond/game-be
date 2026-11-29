#!/bin/sh
set -e

echo "--- MySQL ---"
mysql -h 127.0.0.1 -P 33068 -u root -phero -e "SELECT 1" && echo "OK"

echo "--- Redis ---"
redis-cli -h 127.0.0.1 -p 63791 PING

echo "--- Kafka ---"
kcat -b 127.0.0.1:9092 -L 2>&1 | head -5 && echo "OK"

echo "--- etcd ---"
for port in 2379 2479 2579 2679 2779; do
  etcdctl --endpoints="http://127.0.0.1:${port}" endpoint health
done

echo "All infrastructure reachable."
