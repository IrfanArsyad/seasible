---
name: monitoring-observability
title: Monitoring & observability (log, health check, Prometheus/Grafana, Zabbix, time sync)
description: Pakai untuk cari log, health check cepat server, setup node_exporter/Prometheus/Grafana atau Zabbix agent, uptime check, threshold alert, jam server salah (NTP/chrony)
tags:
  [
    monitoring,
    observability,
    logs,
    journalctl,
    health-check,
    prometheus,
    node_exporter,
    grafana,
    zabbix,
    uptime,
    alert,
    threshold,
    disk,
    load,
    memory,
    cert-expiry,
    ntp,
    chrony,
    timedatectl,
    clock-skew
  ]
---

# Monitoring & observability

## Kapan dipakai

- Mencari "apa yang salah" di server: log mana, resource apa yang habis.
- Setup monitoring/alert (Prometheus + Grafana, Zabbix, uptime check).
- Error TLS/token/log aneh karena jam server tidak sinkron.

## Cek cepat (hanya baca)

```bash
uptime; nproc; free -m; df -hT -x tmpfs -x devtmpfs -x overlay; df -i / | tail -n 1
systemctl --failed --no-pager
journalctl -p err -b --no-pager -n 50
ps -eo pid,user,%cpu,%mem,etime,cmd --sort=-%cpu | head -n 10
ps -eo pid,user,%mem,rss,cmd --sort=-%mem | head -n 10
dmesg -T 2>/dev/null | grep -iE 'oom|killed process|i/o error|ext4|xfs' | tail -n 20
ss -s; ss -ltnp | head -n 30
timedatectl status | head -n 10
```

Butuh angka per detik: `vmstat 1 5`, `iostat -xz 1 3` (paket `sysstat`).

## Di mana log berada

| Sumber                                 | Lokasi / perintah                                                                                        |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Service systemd                        | `journalctl -u <svc> -n 100 --no-pager`, `--since "1 hour ago"`, `-p warning`                            |
| Boot sebelumnya (setelah crash/reboot) | `journalctl -b -1 -n 100 --no-pager`; daftar boot `journalctl --list-boots --no-pager                    | tail` |
| Sistem umum                            | Debian `/var/log/syslog`, RHEL `/var/log/messages`                                                       |
| Auth/SSH                               | Debian `/var/log/auth.log`, RHEL `/var/log/secure`, atau `journalctl -u ssh` (RHEL `sshd`)               |
| Kernel                                 | `dmesg -T`, `journalctl -k -n 100 --no-pager`                                                            |
| Nginx                                  | `/var/log/nginx/access.log`, `/var/log/nginx/error.log`                                                  |
| Apache                                 | Debian `/var/log/apache2/`, RHEL `/var/log/httpd/`                                                       |
| PHP-FPM                                | `/var/log/php8.3-fpm.log` (Debian), `/var/log/php-fpm/` (RHEL)                                           |
| MySQL/PostgreSQL                       | `/var/log/mysql/error.log`, `/var/log/postgresql/`; RHEL `/var/log/mariadb/`, `/var/lib/pgsql/data/log/` |
| Docker                                 | `docker logs --tail 100 <ctr>`                                                                           |
| App                                    | `journalctl -u <app>`, `~/.pm2/logs/`, `storage/logs/` (Laravel)                                         |
| Paket/update                           | `/var/log/apt/history.log`, `/var/log/dnf.log`                                                           |

Pola cepat: `grep -iE 'error|fatal|denied|refused|timeout' /var/log/nginx/error.log | tail -n 30`. Status code terbanyak: `awk '{print $9}' /var/log/nginx/access.log | sort | uniq -c | sort -rn | head`.

## Threshold alert yang masuk akal

| Metrik            | Warning             | Critical                          | Catatan                                      |
| ----------------- | ------------------- | --------------------------------- | -------------------------------------------- |
| Disk usage        | 80%                 | 90% (atau 85% untuk DB)           | Cek juga inode (`df -i`)                     |
| Memory available  | < 15%               | < 5% + swap aktif terus           | Lihat `available` di `free -m`, bukan `free` |
| Load average (5m) | > 1.0 x jumlah core | > 2.0 x core, bertahan 10+ menit  | Load tinggi + CPU idle = I/O wait            |
| CPU iowait        | > 20%               | > 40%                             | Disk lambat/penuh                            |
| Sertifikat TLS    | < 21 hari           | < 14 hari                         | Renewal otomatis seharusnya di ~30 hari      |
| HTTP check        | 1 gagal             | 3 gagal berturut / > 2 detik      | Cek dari luar server                         |
| Service systemd   | -                   | `systemctl --failed` tidak kosong |                                              |
| Backup            | umur > 26 jam       | > 48 jam                          |                                              |
| Clock offset      | > 100 ms            | > 1 detik                         |                                              |

## Health check / uptime

```bash
curl -sS -o /dev/null -w 'code=%{http_code} total=%{time_total}s\n' --max-time 10 https://<domain>/
echo | openssl s_client -connect <domain>:443 -servername <domain> 2>/dev/null | openssl x509 -noout -enddate
echo | openssl s_client -connect <domain>:443 -servername <domain> 2>/dev/null | openssl x509 -noout -checkend $((14*86400)) && echo 'cert OK >14 hari'
```

Uptime dari luar: Uptime Kuma (Docker, self-hosted di server lain), Healthchecks.io / cron ping untuk job terjadwal (`curl -fsS -m 10 --retry 3 https://hc-ping.com/<UUID>` di akhir job).

## node_exporter + Prometheus + Grafana (ringkas)

node_exporter di setiap server (port 9100):

```bash
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y prometheus-node-exporter   # Debian/Ubuntu
systemctl status prometheus-node-exporter --no-pager | head -n 5; curl -s localhost:9100/metrics | head -n 5
```

RHEL: unduh binary rilis dari github.com/prometheus/node_exporter ke `/usr/local/bin`, user `node_exporter` tanpa shell, unit systemd `ExecStart=/usr/local/bin/node_exporter`.

Prometheus (server monitoring): Debian/Ubuntu `apt-get install -y prometheus`; config `/etc/prometheus/prometheus.yml`:

```yaml
scrape_configs:
  - job_name: node
    static_configs:
      - targets: ['10.0.0.11:9100', '10.0.0.12:9100']
```

Validasi `promtool check config /etc/prometheus/prometheus.yml` lalu `systemctl reload prometheus` (atau restart). UI di :9090, cek Status > Targets.

Grafana (repo resmi dengan keyring):

```bash
sudo mkdir -p /etc/apt/keyrings
curl -fsSL https://apt.grafana.com/gpg.key | sudo gpg --dearmor --yes -o /etc/apt/keyrings/grafana.gpg
echo 'deb [signed-by=/etc/apt/keyrings/grafana.gpg] https://apt.grafana.com stable main' | sudo tee /etc/apt/sources.list.d/grafana.list
sudo apt-get update && sudo DEBIAN_FRONTEND=noninteractive apt-get install -y grafana
sudo systemctl enable --now grafana-server
```

RHEL: repo `https://rpm.grafana.com` (`/etc/yum.repos.d/grafana.repo`, `gpgkey=https://rpm.grafana.com/gpg.key`), `dnf install -y grafana`. Port 3000; ganti password admin saat login pertama; tambah data source Prometheus, import dashboard "Node Exporter Full" (ID 1860). Alerting: Alertmanager atau Grafana alerting.

- Firewall: 9100 hanya dari IP Prometheus, 9090/3000 jangan publik (taruh di belakang nginx + auth/VPN).

## Zabbix agent (high level)

- Pasang repo release Zabbix sesuai versi server Zabbix (7.0 LTS) dan distro dari repo.zabbix.com, lalu `zabbix-agent2`.
- Config `/etc/zabbix/zabbix_agent2.conf`: `Server=<ip-zabbix>`, `ServerActive=<ip-zabbix>`, `Hostname=<nama-di-frontend>`.
- `systemctl enable --now zabbix-agent2`; buka 10050/tcp hanya dari server Zabbix; log `/var/log/zabbix/zabbix_agent2.log`.
- Hostname harus sama persis dengan host di frontend (untuk active checks).

## Sinkronisasi waktu

Jam melenceng merusak TLS (`certificate is not yet valid`), TOTP/2FA, token JWT, Kerberos, urutan log, replikasi DB.

```bash
timedatectl status | head -n 10           # cari "System clock synchronized: yes"
chronyc tracking 2>/dev/null | head -n 12; chronyc sources -v 2>/dev/null | tail -n 10
timedatectl timesync-status 2>/dev/null | head      # jika pakai systemd-timesyncd
```

- Ubuntu/Debian default `systemd-timesyncd`; RHEL default `chrony`. Pakai salah satu saja.
- Pasang chrony: Debian `apt-get install -y chrony`, RHEL `dnf install -y chrony`; `systemctl enable --now chrony` (RHEL: `chronyd`).
- Aktifkan NTP: `timedatectl set-ntp true`. Koreksi offset besar sekali jalan: `chronyc makestep`.
- Zona waktu: `timedatectl set-timezone Asia/Jakarta` (log & cron mengikuti zona ini).
- Gagal sync: UDP 123 keluar diblok firewall/provider.

## Masalah umum

| Gejala                                                      | Penyebab                            | Perbaikan                                                         |
| ----------------------------------------------------------- | ----------------------------------- | ----------------------------------------------------------------- |
| Load tinggi tapi CPU rendah                                 | I/O wait (disk lambat/penuh, swap)  | `vmstat 1 5` (kolom `wa`, `si/so`), `iotop -o -b -n 3             | head`                                           |
| Proses mati tiba-tiba                                       | OOM killer                          | `dmesg -T                                                         | grep -i oom`; tambah RAM/swap, limit memori app |
| Disk penuh tapi `du` kecil                                  | File terhapus masih dibuka proses   | `lsof +L1 2>/dev/null                                             | head`, restart proses tsb (konfirmasi)          |
| Target Prometheus `down`                                    | Firewall / exporter mati / IP salah | `curl -s <ip>:9100/metrics                                        | head -n 3` dari server Prometheus               |
| `certificate is not yet valid` / `has expired` padahal baru | Jam server salah                    | `timedatectl`, aktifkan NTP, `chronyc makestep`                   |
| Journal tidak ada setelah reboot                            | Storage volatile                    | `mkdir -p /var/log/journal && systemctl restart systemd-journald` |

## Verifikasi

```bash
systemctl --failed --no-pager; df -h / | tail -n 1
curl -s localhost:9100/metrics | grep -c '^node_'
timedatectl show -p NTPSynchronized --value
```

## Jangan / hati-hati

- Jangan expose exporter/Prometheus/Grafana/Zabbix tanpa firewall atau auth.
- Jangan hapus log besar yang masih dibuka (`rm`): kosongkan dengan `truncate -s 0 <file>` atau rotasi; minta izin untuk log yang mungkin dibutuhkan audit.
- Monitoring di server yang sama tidak bisa memberi tahu kalau server itu mati: minimal satu check dari luar.
- Mengubah zona waktu/jam pada server DB atau cluster: konfirmasi user dulu.
