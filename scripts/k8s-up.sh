#!/bin/sh
set -e
cd "$(dirname "$0")/.."
minikube start --driver=docker --memory=4096 --cpus=2 \
  --extra-config=apiserver.service-node-port-range=2379-65535 \
  --ports=33068:33068,63791:63791,9092:9092,2379:2379,2479:2479,2579:2579,2679:2679,2779:2779,3003:3003,3030:3030,9090:9090
minikube image build -t game-be-etcd docker/etcd/
minikube image build -t game-be:latest .
minikube image load mysql:latest
minikube image load redis:latest
minikube image load apache/kafka:3.8.1
minikube ssh -- docker tag mysql:latest mysql:9092489f49fb
minikube ssh -- docker tag redis:latest redis:c88d347edef6
kubectl apply -f k8s/mysql.yaml -f k8s/redis.yaml -f k8s/kafka.yaml -f k8s/etcd.yaml -f k8s/apps.yaml
kubectl rollout status deployment/mysql --timeout=240s
kubectl rollout status deployment/redis --timeout=180s
kubectl rollout status deployment/kafka --timeout=240s
kubectl rollout status statefulset/etcd --timeout=240s
kubectl rollout status deployment/catalog --timeout=240s
kubectl rollout status deployment/ledger --timeout=240s
kubectl rollout status deployment/house-betting --timeout=240s
kubectl rollout status deployment/roster --timeout=240s
kubectl rollout status deployment/account --timeout=240s
kubectl rollout status deployment/notification --timeout=240s
kubectl rollout status deployment/bff --timeout=240s
kubectl get pods -o wide
echo UP_DONE
