---
name: systemd-services
title: Service systemd
description: Service gagal start/crash loop, "failed", 203/EXEC, 217/USER, 200/CHDIR, start-limit-hit, membuat unit file aplikasi, override drop-in, timer vs cron.
tags:
  [
    systemd,
    systemctl,
    service,
    unit,
    failed,
    crash loop,
    203/exec,
    217/user,
    200/chdir,
    start-limit-hit,
    reset-failed,
    drop-in,
    override,
    timer,
    cron,
    journalctl,
    restart
  ]
---

# Service systemd

## Kapan dipakai

- `systemctl --failed` berisi unit, service mati/restart terus, aplikasi tidak jalan setelah reboot.
- Membuat service untuk aplikasi (Node, Python, Go, Java, binary), mengubah opsi service bawaan paket, menjadwalkan job.

## Cek cepat (hanya baca)

```bash
systemctl --failed --no-pager
systemctl status <svc> --no-pager -l | head -n 30
journalctl -u <svc> -n 100 --no-pager
journalctl -u <svc> -b --no-pager -p warning | tail -n 40
systemctl cat <svc> --no-pager                 # unit + semua drop-in yang aktif
systemctl show <svc> -p ExecMainStatus -p Result -p NRestarts -p ActiveEnterTimestamp
systemctl is-enabled <svc>; systemctl is-active <svc>
systemctl list-timers --all --no-pager | head -n 20
systemd-analyze verify /etc/systemd/system/<svc>.service 2>&1 | tail -n 20
```

## Membaca status

- `Active: failed (Result: exit-code)` → lihat `status=N` dan baris log terakhir sebelum gagal.
- `Result: start-limit-hit` → terlalu sering restart dalam interval (default 5x/10 detik); akar masalah tetap di log sebelumnya.
- `Result: oom-kill` / `signal` / `core-dump` → lihat skill `memory-cpu-performance`.
- `activating (auto-restart)` → crash loop; `NRestarts` naik.
- Untuk melihat error asli aplikasi, kadang perlu jalankan manual sebagai user service: `sudo -u app bash -c 'cd /opt/app && ./start'` (pakai `timeout 15` agar tidak menggantung).

## Unit file aplikasi yang benar

```bash
cat > /etc/systemd/system/myapp.service <<'EOF'
[Unit]
Description=My App
After=network-online.target
Wants=network-online.target
# After=postgresql.service bila butuh DB lokal

[Service]
Type=simple
User=myapp
Group=myapp
WorkingDirectory=/opt/myapp
EnvironmentFile=-/etc/myapp/env
ExecStart=/usr/bin/node /opt/myapp/server.js
Restart=on-failure
RestartSec=5
# Hardening ringan yang jarang merusak
NoNewPrivileges=true
PrivateTmp=true
# LimitNOFILE=65535
# MemoryMax=1G

[Install]
WantedBy=multi-user.target
EOF
id myapp >/dev/null 2>&1 || useradd --system --home /opt/myapp --shell /usr/sbin/nologin myapp
chown -R myapp:myapp /opt/myapp
systemd-analyze verify /etc/systemd/system/myapp.service
systemctl daemon-reload
systemctl enable --now myapp
systemctl status myapp --no-pager -l | head -n 20
```

Catatan:

- `ExecStart` wajib path absolut ke executable (`/usr/bin/node`, bukan `node`); cek `command -v node`. Interpreter dari nvm/pyenv/venv: pakai path lengkap (`/opt/myapp/venv/bin/gunicorn`).
- Tidak ada shell: `&&`, `|`, `$VAR` gaya shell, `~` tidak jalan. Perlu shell → `ExecStart=/bin/bash -c '...'` (lebih baik pakai skrip).
- Jangan daemonize di dalam (`&`, `--daemon`, pm2 fork) dengan `Type=simple`; untuk program yang fork sendiri pakai `Type=forking` + `PIDFile=`.
- `EnvironmentFile` format `KEY=value` per baris, tanpa `export`; prefix `-` = opsional. Izin `chmod 600` bila berisi secret.
- Port < 1024 tanpa root: `AmbientCapabilities=CAP_NET_BIND_SERVICE`.

## Override non-interaktif (pengganti `systemctl edit`)

```bash
mkdir -p /etc/systemd/system/nginx.service.d
cat > /etc/systemd/system/nginx.service.d/override.conf <<'EOF'
[Service]
LimitNOFILE=65535
Restart=on-failure
EOF
systemctl daemon-reload
systemctl restart nginx
systemctl cat nginx --no-pager | tail -n 8
```

Untuk mengganti `ExecStart` di drop-in, kosongkan dulu: baris `ExecStart=` lalu `ExecStart=/path/baru`. Jangan edit file di `/usr/lib/systemd/system` atau `/lib/systemd/system` (tertimpa saat upgrade paket).

## Timer vs cron

Timer: log masuk journal, bisa `Persistent=true` (jalan jika terlewat saat mati), dependensi unit. Cron: sederhana, sudah familiar.

```bash
cat > /etc/systemd/system/backup.service <<'EOF'
[Unit]
Description=Nightly backup
[Service]
Type=oneshot
ExecStart=/usr/local/bin/backup.sh
EOF
cat > /etc/systemd/system/backup.timer <<'EOF'
[Unit]
Description=Run backup daily
[Timer]
OnCalendar=*-*-* 02:30:00
RandomizedDelaySec=10m
Persistent=true
[Install]
WantedBy=timers.target
EOF
systemd-analyze calendar '*-*-* 02:30:00' | head -n 5
systemctl daemon-reload && systemctl enable --now backup.timer
systemctl list-timers backup.timer --no-pager
```

Cron: `/etc/cron.d/<nama>` dengan kolom user (`30 2 * * * root /usr/local/bin/backup.sh >>/var/log/backup.log 2>&1`); PATH di cron minimal, pakai path absolut.

## Masalah umum

| Gejala / pesan                                | Penyebab                                                                   | Perbaikan                                                                   |
| --------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `status=203/EXEC`                             | ExecStart tidak ada, tidak executable, shebang salah, CRLF, `noexec` mount | `ls -l` path, `chmod +x`, `head -n1` skrip, `sed -i 's/\r$//' skrip`        |
| `status=217/USER`                             | `User=` tidak ada                                                          | `useradd --system ...` atau perbaiki nama                                   |
| `status=200/CHDIR`                            | `WorkingDirectory` tidak ada / tak bisa diakses user                       | buat dir, `chown`                                                           |
| `status=226/NAMESPACE`                        | opsi sandbox (ProtectSystem, ReadWritePaths) menunjuk path tak ada         | buat path atau hapus opsi                                                   |
| `status=1/FAILURE`                            | error aplikasi                                                             | baca journal; jalankan manual sebagai user service                          |
| `status=13`/`EACCES` di log                   | izin file/port <1024/SELinux                                               | `ls -l`, CAP_NET_BIND_SERVICE, `ausearch -m avc -ts recent` (RHEL)          |
| `start-limit-hit`                             | crash berulang                                                             | perbaiki akar, lalu `systemctl reset-failed <svc> && systemctl start <svc>` |
| Perubahan unit tidak berpengaruh              | lupa daemon-reload / drop-in lain menimpa                                  | `systemctl daemon-reload`, `systemctl cat`                                  |
| Jalan manual tapi gagal di systemd            | env/PATH berbeda, tidak ada TTY, HOME beda                                 | set `Environment=`/`EnvironmentFile=`, path absolut                         |
| Tidak jalan setelah reboot                    | belum `enable` / start sebelum network                                     | `systemctl enable`, `After=network-online.target`                           |
| Service start lalu langsung `inactive (dead)` | program fork ke background dengan Type=simple                              | jalankan foreground atau `Type=forking`                                     |

## Reload vs restart vs reboot

- Prefer `systemctl reload <svc>` bila didukung (nginx, apache, haproxy, postgresql): koneksi tidak putus. `systemctl reload-or-restart` sebagai fallback.
- Update library (openssl, glibc) butuh restart service terkait: `needrestart -r l` (Debian/Ubuntu, list saja) atau `needs-restarting -s` (RHEL).
- Kernel baru / systemd / glibc kadang butuh reboot: `/var/run/reboot-required` (Ubuntu) atau `needs-restarting -r` (RHEL). Reboot = keputusan user.

## Verifikasi

```bash
systemctl is-active <svc>; systemctl show <svc> -p NRestarts
sleep 10; systemctl is-active <svc>     # pastikan tidak crash loop
journalctl -u <svc> --since "2 min ago" --no-pager | tail -n 20
ss -tlnp | grep <port>
```

## Jangan / hati-hati

- Jangan `systemctl edit` (interaktif) atau editor; pakai pola drop-in di atas.
- Jangan `systemctl mask` service tanpa memberi tahu user (tidak bisa start sama sekali sampai unmask).
- Restart DB/web server produksi = downtime singkat; beri tahu user, prefer reload.
- Backup unit sebelum mengubah: `cp -a f f.bak.$(date +%F-%H%M%S)`. Di `*.service.d/` hanya file `.conf` yang dibaca, jadi `.bak` aman; tapi di `/etc/systemd/system/` jangan beri nama backup berakhiran `.service`.
