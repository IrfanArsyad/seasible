---
name: docker
title: Docker & Docker Compose
description: Install Docker/compose, container restart loop, OOMKilled 137, "port is already allocated", "no space left", docker.sock permission denied, log, volume, network.
tags:
  [
    docker,
    container,
    compose,
    'docker compose',
    dockerd,
    containerd,
    'port is already allocated',
    'no space left on device',
    oomkilled,
    'exit 137',
    'exec format error',
    'permission denied',
    docker.sock,
    restarting,
    prune,
    volume,
    network,
    ufw,
    daemon.json
  ]
---

# Docker & Docker Compose

## Kapan dipakai

- Install Docker Engine + compose plugin, deploy/update stack compose.
- Container mati/restart terus, port bentrok, disk penuh karena image/log, permission volume.

## Cek cepat (hanya baca)

```bash
. /etc/os-release; echo "$ID $VERSION_ID $(uname -m)"
docker version --format '{{.Server.Version}}' 2>&1; docker compose version 2>&1
systemctl is-active docker
docker ps -a --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}' | head -n 40
docker system df
docker stats --no-stream --format 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}' | head -n 30
# Detail satu container
c=<nama>; docker inspect -f 'status={{.State.Status}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}} restarts={{.RestartCount}} health={{if .State.Health}}{{.State.Health.Status}}{{end}} started={{.State.StartedAt}}' "$c"
docker logs --tail 80 --timestamps "$c" 2>&1
docker events --since 30m --until "$(date +%s)" --filter type=container | tail -n 30
journalctl -u docker -n 50 --no-pager
```

Compose: `docker compose -f /path/compose.yaml ps`, `docker compose logs --tail 80 <service>` (jalankan di direktori project atau pakai `-f`/`--project-directory`). Cari lokasi project: `docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' <c>`.

## Instalasi (repo resmi Docker)

Hapus dulu paket bentrok: Debian/Ubuntu `docker.io docker-compose podman-docker containerd runc`; RHEL `podman buildah runc` (tanya user bila podman dipakai).

```bash
# Debian/Ubuntu (deb822)
. /etc/os-release
DEBIAN_FRONTEND=noninteractive apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y ca-certificates curl
install -m 0755 -d /etc/apt/keyrings
curl -fsSL "https://download.docker.com/linux/$ID/gpg" -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
cat > /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/$ID
Suites: ${UBUNTU_CODENAME:-$VERSION_CODENAME}
Components: stable
Signed-By: /etc/apt/keyrings/docker.asc
EOF
DEBIAN_FRONTEND=noninteractive apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
# RHEL/Rocky/Alma
dnf -y install dnf-plugins-core
dnf config-manager --add-repo https://download.docker.com/linux/rhel/docker-ce.repo
dnf -y install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker
```

`$ID` harus `ubuntu` atau `debian` (turunan seperti Mint/Pop: pakai `ubuntu` + `UBUNTU_CODENAME`). Rilis distro yang sangat baru kadang belum ada di repo Docker — cek `curl -sI https://download.docker.com/linux/$ID/dists/<codename>/Release`.

User non-root: `usermod -aG docker <user>` (efektif setelah login ulang; anggota grup docker = setara root).

Compose v2 = `docker compose` (plugin). `docker-compose` (v1, Python) sudah mati; jangan install.

## Operasi harian

```bash
cd /opt/app && docker compose pull && docker compose up -d --remove-orphans   # update image
docker compose up -d --build                    # rebuild dari Dockerfile
docker compose restart <service>
docker compose down                             # stop & hapus container+network (volume aman)
docker exec <c> sh -c 'cmd'                     # tanpa -it (shell tool tidak punya tty)
docker image prune -f                           # hapus image dangling setelah update
```

Restart policy: `restart: unless-stopped` (compose) / `docker update --restart unless-stopped <c>`. `always` menyalakan lagi container yang sengaja di-stop setelah reboot/daemon restart.

## Network

- Bridge default tidak punya DNS antar-container; network user-defined (default di compose) punya: service saling panggil via nama service (`db:5432`), bukan `localhost`.
- Antar project compose: buat `docker network create shared` lalu di compose `networks: { shared: { external: true } }`.
- Dari container ke host: `host.docker.internal` dengan `extra_hosts: ["host.docker.internal:host-gateway"]`; service di host harus listen di IP bridge/0.0.0.0, bukan 127.0.0.1.
- Cek: `docker network ls`, `docker network inspect <net> -f '{{range .Containers}}{{.Name}} {{.IPv4Address}}{{"\n"}}{{end}}'`.

## Port & firewall (penting)

Port yang di-publish (`-p 8080:80`) memasang aturan iptables sendiri dan MELEWATI ufw/firewalld. Agar hanya bisa diakses lewat reverse proxy di host: `ports: ["127.0.0.1:8080:80"]`. Filter tambahan taruh di chain `DOCKER-USER`.

## Volume & permission

- Named volume: `docker volume ls`, lokasi `docker volume inspect -f '{{.Mountpoint}}' <vol>`.
- Bind mount `Permission denied`: UID di dalam container ≠ pemilik folder host. Cek `docker exec <c> id`, lalu `chown -R <uid>:<gid> /host/dir` (mis. postgres 999, node 1000, www-data 33). RHEL/SELinux: tambahkan `:z` (shared) atau `:Z` (private) pada mount.
- Backup volume:

```bash
docker run --rm -v <vol>:/data:ro -v /root/backup:/backup alpine tar czf /backup/<vol>-$(date +%F).tar.gz -C /data .
# Restore (stop container pemakai dulu): docker run --rm -v <vol>:/data -v /root/backup:/backup alpine sh -c 'tar xzf /backup/<file>.tar.gz -C /data'
```

Untuk database lebih baik dump logis (pg_dump/mysqldump) daripada tar volume yang sedang jalan.

## Disk & log rotation

```bash
docker system df -v | head -n 40
du -sh /var/lib/docker/containers/*/*-json.log 2>/dev/null | sort -rh | head -n 10
docker builder prune -f            # build cache (aman)
docker image prune -a -f           # semua image yang tidak dipakai container (perlu pull ulang nanti)
docker container prune -f          # container yang sudah stop (cek dulu: docker ps -a -f status=exited)
```

Rotasi log default (berlaku untuk container yang DIBUAT setelahnya → `docker compose up -d --force-recreate`):

```bash
f=/etc/docker/daemon.json; [ -f "$f" ] && cp -a "$f" "$f.bak.$(date +%F-%H%M%S)"
cat > /etc/docker/daemon.json <<'EOF'
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
EOF
dockerd --validate --config-file /etc/docker/daemon.json && systemctl restart docker
```

Jika daemon.json sudah ada, gabungkan key-nya, jangan timpa. `systemctl restart docker` menghentikan semua container (kecuali `"live-restore": true`) — konfirmasi user. Darurat log raksasa: `truncate -s 0 /var/lib/docker/containers/<id>/<id>-json.log`.

## Masalah umum

| Gejala                                                                             | Penyebab                                        | Perbaikan                                                                                                                                                          |
| ---------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Bind for 0.0.0.0:80 failed: port is already allocated` / `address already in use` | Container lain / nginx host pakai port itu      | `ss -ltnp 'sport = :80'`, `docker ps --filter publish=80`; ganti port host                                                                                         |
| `no space left on device`                                                          | Image/log/build cache/volume                    | lihat bagian Disk; cek `df -h /var/lib/docker` dan `df -i`                                                                                                         |
| Exit 137, `OOMKilled=true`                                                         | Melebihi limit memori container / RAM host      | `docker inspect -f '{{.HostConfig.Memory}}'`, `dmesg -T \| grep -i oom \| tail`; naikkan `mem_limit`/RAM atau perbaiki app. 137 tanpa OOM = di-kill (stop timeout) |
| `exec format error`                                                                | Image arsitektur beda (amd64 vs arm64)          | `uname -m`, `docker image inspect -f '{{.Architecture}}' <img>`; pakai image multi-arch / build ulang                                                              |
| `permission denied ... /var/run/docker.sock`                                       | User bukan grup docker                          | `usermod -aG docker <user>` + login ulang, atau pakai sudo                                                                                                         |
| Status `Restarting (1)` terus                                                      | App crash saat start (env/config/DB belum siap) | `docker logs --tail 100 <c>`; cek env, `depends_on` + healthcheck, koneksi DB pakai nama service                                                                   |
| `unhealthy`                                                                        | Healthcheck gagal                               | `docker inspect -f '{{json .State.Health}}' <c> \| tail -c 1500`                                                                                                   |
| `the attribute 'version' is obsolete`                                              | Compose v2 abaikan key `version:`               | hapus baris `version:` (hanya warning)                                                                                                                             |
| `Cannot connect to the Docker daemon`                                              | dockerd mati                                    | `systemctl status docker --no-pager -l`, `journalctl -u docker -n 80 --no-pager` (sering daemon.json invalid)                                                      |
| `pull access denied` / `toomanyrequests`                                           | Image privat / rate limit Docker Hub            | `docker login` (minta kredensial user), pakai mirror/registry lain                                                                                                 |
| Container tidak bisa resolve DNS                                                   | DNS host (systemd-resolved 127.0.0.53)          | set `"dns": ["1.1.1.1","8.8.8.8"]` di daemon.json atau `dns:` di compose                                                                                           |
| Perubahan `.env`/compose tidak terpakai                                            | Container tidak dibuat ulang                    | `docker compose up -d` (bukan `restart`)                                                                                                                           |

## Verifikasi

```bash
docker compose ps
docker inspect -f '{{.State.Status}} {{.RestartCount}}' <c>
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:<port>/
```

## Jangan / hati-hati

- JANGAN `docker volume prune`, `docker system prune --volumes`, atau `docker compose down -v` tanpa izin eksplisit user: data DB/upload hilang permanen.
- `docker system prune -a` juga menghapus image yang sedang tidak jalan; jelaskan dampaknya dulu.
- Jangan `docker exec -it`/`docker run -it` (tidak ada tty); pakai `docker exec <c> sh -c '...'`, dan `-i` saja saat mem-pipe input.
- Jangan edit file di `/var/lib/docker` secara manual (selain truncate log darurat).
- Jangan publish port DB (5432/3306/6379) ke 0.0.0.0; ingat ufw tidak melindunginya.
