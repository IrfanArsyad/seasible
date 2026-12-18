---
name: redis-cache-queue
title: Redis/Valkey, RabbitMQ & Memcached
description: Install/konfigurasi Redis/Valkey (password, maxmemory, persistence), Redis OOM/memory penuh, MISCONF, overcommit warning; cek status RabbitMQ dan Memcached.
tags:
  [
    redis,
    valkey,
    redis-cli,
    cache,
    queue,
    maxmemory,
    'oom command not allowed',
    misconf,
    rdb,
    aof,
    requirepass,
    acl,
    overcommit_memory,
    transparent hugepage,
    rabbitmq,
    rabbitmqctl,
    memcached,
    6379,
    5672,
    11211
  ]
---

# Redis/Valkey, RabbitMQ & Memcached

## Kapan dipakai

- Pasang/amankan Redis (cache, session, queue Laravel/Sidekiq/Celery/BullMQ).
- Error `OOM command not allowed`, `MISCONF ... RDB snapshots`, `NOAUTH`, koneksi ditolak, memori Redis membengkak.
- Cek kesehatan RabbitMQ / Memcached.

## Cek cepat (hanya baca)

```bash
. /etc/os-release; echo "$ID $VERSION_ID"
systemctl list-units --no-pager | grep -Ei 'redis|valkey|rabbitmq|memcached'
ss -ltnp | grep -E ':(6379|5672|15672|11211)\b'
redis-cli ping 2>&1                                   # Valkey: valkey-cli
# Dengan password tanpa warning di command line:
# REDISCLI_AUTH='<PASSWORD>' redis-cli ping
redis-cli INFO server | grep -E 'redis_version|uptime_in_days|config_file'
redis-cli INFO memory | grep -E 'used_memory_human|used_memory_peak_human|maxmemory_human|maxmemory_policy|mem_fragmentation_ratio'
redis-cli INFO persistence | grep -E 'rdb_last_bgsave_status|aof_enabled|aof_last_write_status|rdb_last_save_time'
redis-cli INFO stats | grep -E 'evicted_keys|rejected_connections|keyspace_hits|keyspace_misses'
redis-cli INFO clients | grep -E 'connected_clients|blocked_clients'
redis-cli INFO keyspace
journalctl -u redis-server -u redis -u valkey -n 40 --no-pager
```

## Instalasi

```bash
# Debian/Ubuntu: service redis-server, config /etc/redis/redis.conf
DEBIAN_FRONTEND=noninteractive apt-get install -y redis-server
# RHEL 9: service redis, config /etc/redis/redis.conf
dnf install -y redis && systemctl enable --now redis
# RHEL 10 (dan opsional Debian 13): Valkey (fork Redis kompatibel), config /etc/valkey/valkey.conf, cli valkey-cli
dnf install -y valkey && systemctl enable --now valkey
```

Versi terbaru Redis: repo resmi packages.redis.io (keyring di `/usr/share/keyrings` atau `/etc/apt/keyrings`, `signed-by=`).

## Konfigurasi penting

Backup dulu, lalu ubah key dengan sed (hindari editor) atau taruh override di akhir file:

```bash
f=/etc/redis/redis.conf; cp -a "$f" "$f.bak.$(date +%F-%H%M%S)"
grep -nE '^(bind|protected-mode|port|requirepass|maxmemory|maxmemory-policy|appendonly|save|supervised|dir) ' "$f"
sed -i 's/^# *maxmemory <bytes>/maxmemory 512mb/; s/^maxmemory .*/maxmemory 512mb/' "$f"
grep -q '^maxmemory-policy' "$f" && sed -i 's/^maxmemory-policy .*/maxmemory-policy allkeys-lru/' "$f" || echo 'maxmemory-policy allkeys-lru' >> "$f"
systemctl restart redis-server && redis-cli ping
```

- `bind 127.0.0.1 -::1` (default). Akses dari host lain: tambah IP privat, mis. `bind 127.0.0.1 10.0.0.5`, wajib password + firewall. Jangan bind 0.0.0.0 tanpa auth.
- `protected-mode yes`: menolak koneksi non-loopback bila tidak ada password. Jangan dimatikan sebagai "fix".
- Password: `requirepass <PASSWORD>` (generate `openssl rand -base64 32 | tr -d '/+='`) atau ACL: `user app on ><PASSWORD> ~* +@all -@dangerous`. Runtime: `redis-cli CONFIG SET requirepass '<PASSWORD>'` lalu `CONFIG REWRITE`.
- `maxmemory` + policy: cache → `allkeys-lru`/`allkeys-lfu`; queue/session (data tidak boleh hilang) → `noeviction` dan pastikan memori cukup.
- Persistence: RDB `save 3600 1 300 100 60 10000` (snapshot); AOF `appendonly yes`, `appendfsync everysec` (lebih tahan crash). Cache murni boleh `save ""` dan `appendonly no`.
- `supervised systemd` (atau `auto`) agar systemd tahu status siap; `dir /var/lib/redis` harus milik user `redis`.
- Ubah runtime tanpa restart: `redis-cli CONFIG SET maxmemory 512mb` lalu `redis-cli CONFIG REWRITE` untuk simpan ke file.

## Tuning kernel (warning di log Redis)

```bash
sysctl vm.overcommit_memory; cat /sys/kernel/mm/transparent_hugepage/enabled
echo 'vm.overcommit_memory = 1' > /etc/sysctl.d/90-redis.conf && sysctl --system | tail -n 3
echo never > /sys/kernel/mm/transparent_hugepage/enabled    # runtime; Redis 6.2+ sudah menonaktifkan THP untuk prosesnya sendiri (disable-thp yes)
```

`overcommit_memory=0` bisa membuat BGSAVE/fork gagal saat memori ketat → `MISCONF`.

## Masalah umum

| Gejala                                                                                            | Penyebab                                               | Perbaikan                                                                                                                       |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `OOM command not allowed when used memory > 'maxmemory'`                                          | maxmemory penuh dengan `noeviction`                    | naikkan maxmemory (cek RAM), atau policy `allkeys-lru` untuk cache; cari key besar: `redis-cli --bigkeys -i 0.01 \| tail -n 20` |
| `MISCONF Redis is configured to save RDB snapshots, but it's currently unable to persist to disk` | BGSAVE gagal: disk penuh, permission `dir`, fork gagal | cek `df -h`, `ls -ld /var/lib/redis`, log; set overcommit=1. Jangan langsung `stop-writes-on-bgsave-error no`                   |
| `NOAUTH Authentication required` / `WRONGPASS`                                                    | Password salah / app belum set                         | samakan env app (`REDIS_PASSWORD`, URL `redis://:pass@host:6379/0`)                                                             |
| `DENIED Redis is running in protected mode`                                                       | Akses remote tanpa password                            | set password + bind IP privat, bukan matikan protected-mode                                                                     |
| `Connection refused`                                                                              | Service mati / bind hanya localhost                    | `systemctl status redis-server --no-pager -l`, `ss -ltnp \| grep 6379`                                                          |
| Memori host habis, Redis di-OOM-kill kernel                                                       | Tidak ada maxmemory                                    | set `maxmemory` ≈ 50–70% RAM sisa; `dmesg -T \| grep -i oom \| tail`                                                            |
| `mem_fragmentation_ratio` > 1.5                                                                   | Fragmentasi                                            | `redis-cli CONFIG SET activedefrag yes`                                                                                         |
| Latency tinggi                                                                                    | Perintah `KEYS *`, key raksasa, AOF fsync              | `redis-cli SLOWLOG GET 10`, `redis-cli --latency -i 1` (batasi dengan `timeout 10`)                                             |
| Gagal start `Can't open the log file` / permission                                                | Owner dir/log salah                                    | `chown -R redis:redis /var/lib/redis /var/log/redis`                                                                            |

## RabbitMQ (cek status)

```bash
systemctl status rabbitmq-server --no-pager -l | head -n 20
rabbitmq-diagnostics -q ping
rabbitmq-diagnostics -q status | head -n 60
rabbitmq-diagnostics -q alarms                 # memory/disk alarm => publisher diblok
rabbitmq-diagnostics -q check_port_connectivity
rabbitmqctl -q list_vhosts
rabbitmqctl -q list_queues -p / name messages consumers | sort -k2 -nr | head -n 20
journalctl -u rabbitmq-server -n 60 --no-pager; ls /var/log/rabbitmq/
```

- Port: 5672 AMQP, 15672 management UI (`rabbitmq-plugins enable rabbitmq_management`), 4369/25672 clustering.
- Memory alarm: `vm_memory_high_watermark` (default 0.6 RAM); disk alarm: `disk_free_limit`. Bebaskan disk/konsumsi antrian, bukan sekadar naikkan limit.
- Queue menumpuk + `consumers 0` → worker aplikasi mati; cek service worker.
- User `guest` hanya bisa dari localhost. Buat user: `rabbitmqctl add_user app '<PASSWORD>'` lalu `rabbitmqctl set_permissions -p / app '.*' '.*' '.*'`.
- Cluster/CLI error `authentication failed ... erlang cookie`: cookie `/var/lib/rabbitmq/.erlang.cookie` harus sama di semua node (dan untuk root di `~/.erlang.cookie`).
- Menghapus queue (`rabbitmqctl delete_queue`/`purge_queue`) membuang pesan → konfirmasi user.

## Memcached (dasar)

```bash
DEBIAN_FRONTEND=noninteractive apt-get install -y memcached libmemcached-tools   # RHEL: dnf install -y memcached
grep -vE '^\s*(#|$)' /etc/memcached.conf 2>/dev/null || cat /etc/sysconfig/memcached
printf 'stats\r\nquit\r\n' | timeout 3 nc 127.0.0.1 11211 | grep -E 'curr_connections|bytes |limit_maxbytes|evictions|get_hits|get_misses'
```

- Debian: `/etc/memcached.conf` (`-m 64` MB, `-l 127.0.0.1`, `-c 1024`); RHEL: `/etc/sysconfig/memcached` (`CACHESIZE`, `OPTIONS="-l 127.0.0.1,::1"`). Restart: `systemctl restart memcached` (cache hilang — biasanya aman).
- Jangan listen di IP publik / UDP terbuka (pernah dipakai untuk amplifikasi DDoS). `evictions` tinggi → naikkan `-m`.

## Verifikasi

```bash
redis-cli ping; redis-cli INFO memory | grep -E 'used_memory_human|maxmemory_human'
redis-cli CONFIG GET maxmemory-policy
redis-cli -h <ip_privat> -a '<PASSWORD>' --no-auth-warning ping    # dari host app
```

## Jangan / hati-hati

- `FLUSHALL`/`FLUSHDB` menghapus semua data (termasuk queue/session) — hanya dengan izin eksplisit user.
- Jangan jalankan `KEYS *` di produksi; pakai `--scan --pattern 'x*' | head`.
- Jangan expose 6379/11211/5672 ke internet; Redis tanpa password di publik = server diambil alih.
- Restart Redis tanpa persistence = data hilang; cek `INFO persistence` dulu dan jalankan `redis-cli BGSAVE` bila perlu.
