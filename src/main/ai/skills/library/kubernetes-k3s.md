---
name: kubernetes-k3s
title: Kubernetes / k3s (install, triage pod, ingress, helm)
description: Pakai untuk install k3s, kubectl/helm, debug pod CrashLoopBackOff, ImagePullBackOff, Pending, OOMKilled, Evicted, service/ingress Traefik, rollout restart/undo
tags:
  [
    kubernetes,
    k8s,
    k3s,
    kubectl,
    helm,
    pod,
    crashloopbackoff,
    imagepullbackoff,
    errimagepull,
    pending,
    oomkilled,
    evicted,
    diskpressure,
    pvc,
    ingress,
    traefik,
    rollout,
    deployment,
    kubeconfig
  ]
---

# Kubernetes / k3s

## Kapan dipakai

- Install cluster ringan (k3s) di VPS, atau mengelola cluster yang sudah ada.
- Pod gagal jalan, restart terus, tidak bisa diakses dari luar, perlu rollback.

## Cek cepat (hanya baca)

```bash
export KUBECONFIG=/etc/rancher/k3s/k3s.yaml   # k3s; cluster lain: ~/.kube/config
kubectl get nodes -o wide
kubectl get pods -A -o wide | grep -vE 'Running|Completed' | head -n 30
kubectl get events -A --sort-by=.lastTimestamp | tail -n 30
kubectl top nodes 2>/dev/null; kubectl top pods -A --sort-by=memory 2>/dev/null | head -n 15
kubectl get deploy,svc,ingress -n <ns>
systemctl status k3s --no-pager -l | head -n 15     # agent node: k3s-agent
```

Gunakan `-n <ns>` atau `-A`. Batasi output: `| head`, `--tail`.

## Instalasi k3s

Script install di-pipe ke `sh`: tampilkan perintah dan minta persetujuan user dulu.

```bash
curl -sfL https://get.k3s.io -o /tmp/k3s-install.sh
sudo INSTALL_K3S_CHANNEL=stable sh /tmp/k3s-install.sh --write-kubeconfig-mode 600
sudo k3s kubectl get nodes
# token untuk join agent:
sudo cat /var/lib/rancher/k3s/server/node-token
# di node agent:
# curl -sfL https://get.k3s.io -o /tmp/k3s.sh && sudo K3S_URL=https://<server-ip>:6443 K3S_TOKEN=<TOKEN> sh /tmp/k3s.sh
```

- Kubeconfig: `/etc/rancher/k3s/k3s.yaml` (root). Untuk user: `mkdir -p ~/.kube && sudo cp /etc/rancher/k3s/k3s.yaml ~/.kube/config && sudo chown $USER: ~/.kube/config && chmod 600 ~/.kube/config`. Remote: ganti `127.0.0.1` dengan IP server.
- Bawaan k3s: Traefik (ingress), ServiceLB (klipper), local-path storage, CoreDNS, metrics-server. Matikan: `--disable traefik`.
- Port: 6443/tcp (API), 8472/udp (flannel VXLAN), 10250/tcp (kubelet) antar node. RHEL: firewalld perlu izinkan atau trust pod/service CIDR (`10.42.0.0/16`, `10.43.0.0/16`).
- Uninstall (destruktif, hapus semua data cluster): `/usr/local/bin/k3s-uninstall.sh` (agent: `k3s-agent-uninstall.sh`) hanya dengan izin user.

## Triage pod

```bash
kubectl -n <ns> describe pod <pod> | tail -n 40        # bagian Events paling penting
kubectl -n <ns> logs <pod> --tail=100                  # multi-container: -c <container>
kubectl -n <ns> logs <pod> --previous --tail=100       # log sebelum crash terakhir
kubectl -n <ns> get pod <pod> -o jsonpath='{.status.containerStatuses[*].lastState}'; echo
kubectl -n <ns> exec <pod> -- sh -c 'env | sort | head -n 50'
kubectl -n <ns> get events --field-selector involvedObject.name=<pod> --sort-by=.lastTimestamp
```

## Status pod umum

| Status                              | Penyebab umum                                                                                | Perbaikan                                                                                                                                                         |
| ----------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CrashLoopBackOff`                  | App exit (config/env/secret salah, DB tak terjangkau, command salah), liveness probe gagal   | `logs --previous`, cek env/secret/configmap, longgarkan `initialDelaySeconds` probe                                                                               |
| `ImagePullBackOff` / `ErrImagePull` | Nama/tag image salah, registry private tanpa `imagePullSecrets`, rate limit Docker Hub       | `describe` lihat pesan; buat secret `kubectl create secret docker-registry regcred --docker-server=<reg> --docker-username=<u> --docker-password=<TOKEN> -n <ns>` |
| `Pending`                           | Resource kurang (`Insufficient cpu/memory`), PVC belum bound, nodeSelector/taint tidak cocok | `describe pod`, `kubectl get pvc -n <ns>`, `kubectl describe node                                                                                                 | grep -A8 Allocated` |
| `OOMKilled` (exit 137)              | Melebihi memory limit                                                                        | Naikkan `resources.limits.memory` atau perbaiki leak; cek `kubectl top pod`                                                                                       |
| `Evicted`                           | Node `DiskPressure`/`MemoryPressure`                                                         | `df -h /var/lib/rancher`, bersihkan image `sudo k3s crictl rmi --prune`, hapus pod evicted                                                                        |
| `CreateContainerConfigError`        | Secret/ConfigMap yang dirujuk tidak ada                                                      | `kubectl get secret,cm -n <ns>`                                                                                                                                   |
| `Init:0/1` lama                     | Init container menunggu (DB/migrasi)                                                         | `logs <pod> -c <init-container>`                                                                                                                                  |
| `Terminating` macet                 | Finalizer / node mati                                                                        | Cek node dulu; force delete hanya dengan izin                                                                                                                     |

Hapus pod Evicted/Failed: `kubectl get pods -n <ns> --field-selector=status.phase=Failed -o name | xargs -r kubectl delete -n <ns>`.

## Service & Ingress (Traefik di k3s)

```bash
kubectl -n <ns> get svc,endpoints <svc>          # endpoints kosong = selector tidak cocok label pod / pod not Ready
kubectl -n <ns> port-forward svc/<svc> 8080:80 >/tmp/pf.log 2>&1 & PF=$!; sleep 2; curl -sI http://127.0.0.1:8080; kill $PF
kubectl -n kube-system get pods,svc -l app.kubernetes.io/name=traefik
kubectl -n kube-system logs deploy/traefik --tail=50
```

Ingress minimal:

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: <app>
  namespace: <ns>
spec:
  ingressClassName: traefik
  rules:
    - host: <domain>
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: <svc>
                port:
                  number: 80
```

Terapkan: `kubectl apply -f ingress.yaml --dry-run=server` lalu tanpa `--dry-run`. TLS otomatis: cert-manager + ClusterIssuer Let's Encrypt. Kalau nginx host juga jalan di 80/443, bentrok dengan Traefik/ServiceLB.

## Rollout

```bash
kubectl -n <ns> rollout restart deploy/<app>
kubectl -n <ns> rollout status deploy/<app> --timeout=120s
kubectl -n <ns> rollout history deploy/<app>
kubectl -n <ns> rollout undo deploy/<app>                  # ke revisi sebelumnya
kubectl -n <ns> set image deploy/<app> <container>=<image>:<tag>
kubectl -n <ns> scale deploy/<app> --replicas=2
```

## Resource requests/limits

```yaml
resources:
  requests: { cpu: 100m, memory: 128Mi } # dipakai scheduler
  limits: { memory: 512Mi } # lewat = OOMKilled; limit CPU = throttling
```

Request terlalu besar = Pending; limit memori terlalu kecil = OOMKilled.

## Helm

```bash
curl -fsSL https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 -o /tmp/get-helm.sh && bash /tmp/get-helm.sh
helm repo add <name> <url> && helm repo update
helm upgrade --install <rel> <repo>/<chart> -n <ns> --create-namespace -f values.yaml --wait --timeout 5m
helm list -A; helm status <rel> -n <ns>; helm get values <rel> -n <ns>
helm history <rel> -n <ns>; helm rollback <rel> <revisi> -n <ns>
```

Dengan k3s: `export KUBECONFIG=/etc/rancher/k3s/k3s.yaml`. Alternatif bawaan k3s: file HelmChart di `/var/lib/rancher/k3s/server/manifests/`.

## Masalah umum (cluster)

| Gejala                                                    | Penyebab                                        | Perbaikan                                              |
| --------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------ |
| `The connection to the server localhost:8080 was refused` | KUBECONFIG tidak diset                          | `export KUBECONFIG=/etc/rancher/k3s/k3s.yaml`          |
| `permission denied` baca k3s.yaml                         | File milik root mode 600                        | Pakai sudo atau copy ke `~/.kube/config`               |
| Node `NotReady`                                           | k3s/agent mati, disk penuh, jaringan antar node | `journalctl -u k3s -n 100 --no-pager`, `df -h`         |
| DNS di pod gagal                                          | CoreDNS error / firewall                        | `kubectl -n kube-system logs deploy/coredns --tail=50` |
| `kubectl top` error                                       | metrics-server belum siap                       | `kubectl -n kube-system get pods                       | grep metrics` |

## Verifikasi

```bash
kubectl get nodes; kubectl -n <ns> get pods -o wide
kubectl -n <ns> rollout status deploy/<app> --timeout=60s
curl -sS -o /dev/null -w '%{http_code}\n' https://<domain>/
```

## Jangan / hati-hati

- Jangan `kubectl delete ns`, `delete pvc`, `helm uninstall`, `k3s-uninstall.sh` tanpa izin eksplisit: data hilang permanen.
- `--force --grace-period=0` dan hapus finalizer bisa meninggalkan resource yatim.
- Jangan simpan secret di manifest yang di-commit; pakai Secret / sealed-secrets / external secret.
- Jangan expose API 6443 ke publik tanpa firewall/allowlist.
- Backup k3s: `/var/lib/rancher/k3s/server/db` (sqlite) atau `k3s etcd-snapshot save` (etcd).
