FROM alpine:3.20
RUN apk add --no-cache ca-certificates iptables tar wget \
 && arch="$(uname -m)" \
 && case "$arch" in aarch64) arch=arm64 ;; x86_64) arch=amd64 ;; esac \
 && wget -O /tmp/etcd.tar.gz "https://github.com/etcd-io/etcd/releases/download/v3.5.17/etcd-v3.5.17-linux-${arch}.tar.gz" \
 && tar -xzf /tmp/etcd.tar.gz -C /tmp \
 && mv /tmp/etcd-v3.5.17-linux-${arch}/etcd /usr/local/bin/etcd \
 && mv /tmp/etcd-v3.5.17-linux-${arch}/etcdctl /usr/local/bin/etcdctl \
 && rm -rf /tmp/etcd*
ENTRYPOINT ["etcd"]
