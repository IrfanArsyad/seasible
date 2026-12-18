---
name: backup-cron-logs
title: Cron, systemd timer, backup (rsync/restic), logrotate
description: Pakai untuk membuat/debug cron atau systemd timer, setup backup (rsync, restic, dump DB) dan uji restore, logrotate, journald penuh, atau cron tidak jalan
tags:
  [
    cron,
    crontab,
    systemd-timer,
    timer,
    backup,
    restore,
    rsync,
    restic,
    mysqldump,
    pg_dump,
    retention,
    logrotate,
    journald,
    disk-full,
    cron-not-running,
    copytruncate
  ]
---

# Cron, systemd timer, backup, logrotate

## Kapan dipakai

- Menjadwalkan tugas, atau cron "tidak jalan".
- Membuat backup + retensi + uji restore.
- Log membengkak (logrotate, journald), disk penuh karena log.

## Cek cepat (hanya baca)

```bash
crontab -l 2>/dev/null; sudo crontab -l -u <user> 2>/dev/null
ls -la /etc/cron.d/ /etc/cron.daily/ | head -n 40; cat /etc/crontab | grep -v '^#'
systemctl list-timers --all --no-pager | head -n 25
systemctl is-active cron 2>/dev/null || systemctl is-active crond   # Debian: cron, RHEL: crond
journalctl -u cron -n 30 --no-pager 2>/dev/null || journalctl -u crond -n 30 --no-pager
journalctl --disk-usage; du -sh /var/log/* 2>/dev/null | sort -h | tail -n 10
```

## Cron

Format `/etc/cron.d/<nama>` (ADA kolom user; nama file tanpa titik; baris terakhir wajib newline; mode 644 root):

```bash
cat <<'EOF' | sudo tee /etc/cron.d/<job> >/dev/null
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
MAILTO=""
# m h dom mon dow user command
30 2 * * * <user> /usr/local/bin/<job>.sh >> /var/log/<job>.log 2>&1
EOF
sudo chmod 644 /etc/cron.d/<job>
```

Crontab user (tanpa kolom user), non-interaktif dan idempoten:

```bash
(crontab -l 2>/dev/null | grep -v '<job>.sh'; echo '30 2 * * * /usr/local/bin/<job>.sh >> $HOME/<job>.log 2>&1') | crontab -
```

- Cron punya PATH minimal dan tanpa env login: pakai path absolut, set env di file, atau `bash -lc`.
- `%` di crontab berarti newline: escape jadi `\%` (mis. `date +\%F`).
- Cegah tumpang tindih: `flock -n /run/lock/<job>.lock /usr/local/bin/<job>.sh`.
- `/etc/cron.daily` dijalankan via `run-parts`: nama file hanya `[A-Za-z0-9_-]` (tanpa `.sh`), harus executable. Uji: `run-parts --test /etc/cron.daily` (Debian).
- Bukti cron jalan: `grep CRON /var/log/syslog | tail -n 20` (Debian tanpa rsyslog: journalctl), RHEL `sudo tail -n 20 /var/log/cron`.

## systemd timer (lebih mudah dilacak dari cron)

```bash
cat <<'EOF' | sudo tee /etc/systemd/system/<job>.service >/dev/null
[Unit]
Description=<job>
[Service]
Type=oneshot
User=<user>
ExecStart=/usr/local/bin/<job>.sh
EOF
cat <<'EOF' | sudo tee /etc/systemd/system/<job>.timer >/dev/null
[Unit]
Description=Jadwal <job>
[Timer]
OnCalendar=*-*-* 02:30:00
Persistent=true
RandomizedDelaySec=300
[Install]
WantedBy=timers.target
EOF
systemd-analyze calendar '*-*-* 02:30:00' | head -n 5
sudo systemctl daemon-reload && sudo systemctl enable --now <job>.timer
sudo systemctl start <job>.service && journalctl -u <job>.service -n 50 --no-pager
```

`Persistent=true` = jalan susulan jika server mati saat jadwal.

## Apa yang di-backup

- `/etc` (config), app dir (`/srv`, `/var/www`), `.env`/secret (terenkripsi), crontab (`/var/spool/cron`).
- Database via dump, BUKAN copy file data saat DB jalan:
  - MySQL/MariaDB: `mysqldump --single-transaction --routines --triggers --all-databases | gzip > /var/backups/db/mysql-$(date +%F).sql.gz`
  - PostgreSQL: `sudo -u postgres pg_dump -Fc <db> > /var/backups/db/<db>-$(date +%F).dump` (+ `pg_dumpall --globals-only`)
- Docker volume: `docker run --rm -v <vol>:/v -v /var/backups:/b alpine tar czf /b/<vol>-$(date +%F).tgz -C /v .` (stop container dulu untuk data DB, atau dump DB-nya).
- Aturan 3-2-1: minimal satu salinan di luar server (offsite).

## rsync over SSH

```bash
rsync -aHAX --delete --numeric-ids -e 'ssh -o BatchMode=yes' /srv/ backup@<host>:/backups/$(hostname)/srv/ 2>&1 | tail -n 20
rsync -aHAX --delete --dry-run --itemize-changes /srv/ backup@<host>:/backups/srv/ | head -n 50
```

Trailing slash penting (`/srv/` = isi folder). `--delete` menghapus di tujuan: selalu `--dry-run` dulu. rsync bukan versioning: file rusak ikut tersalin.

## restic (versioned, terenkripsi, dedup)

```bash
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y restic   # RHEL: dnf install -y restic (EPEL)
sudo install -m 600 /dev/null /root/.restic-pass && echo '<RESTIC_PASSWORD>' | sudo tee /root/.restic-pass >/dev/null
export RESTIC_REPOSITORY=sftp:backup@<host>:/backups/$(hostname)   # atau s3:..., b2:..., rest:...
export RESTIC_PASSWORD_FILE=/root/.restic-pass
restic init
restic backup /etc /srv /var/backups/db --exclude-caches --exclude '/srv/*/node_modules' --tag daily
restic snapshots --compact | tail -n 15
restic forget --keep-daily 7 --keep-weekly 4 --keep-monthly 6 --prune
restic check
restic restore latest --target /tmp/restore-test --include /etc/nginx && ls /tmp/restore-test/etc/nginx | head
```

Password restic hilang = backup tidak bisa dibuka; minta user menyimpannya di password manager.

## Uji restore (wajib berkala)

- Restore ke lokasi lain (`/tmp/restore-test` atau server staging), jangan menimpa produksi.
- DB: `gunzip -c dump.sql.gz | mysql -u root test_restore` / `pg_restore -d test_restore dump`; cek jumlah baris tabel penting.
- Monitor backup: cek umur snapshot terakhir (`restic snapshots --latest 1`) dan alert jika > 26 jam.

## logrotate

```bash
cat <<'EOF' | sudo tee /etc/logrotate.d/<app> >/dev/null
/var/log/<app>/*.log {
    daily
    rotate 14
    compress
    delaycompress
    missingok
    notifempty
    create 0640 <appuser> adm
    sharedscripts
    postrotate
        systemctl reload <app> >/dev/null 2>&1 || true
    endscript
}
EOF
sudo logrotate -d /etc/logrotate.d/<app> 2>&1 | tail -n 30   # dry-run
sudo logrotate -f /etc/logrotate.d/<app>                       # paksa rotasi
```

- `create` + postrotate reload: untuk app yang bisa membuka ulang log (nginx, rsyslog).
- `copytruncate`: untuk app yang tidak bisa reopen (PM2, skrip sederhana); risiko kehilangan sedikit baris.
- Error `parent directory has insecure permissions`: tambah `su <user> <group>` di blok.

## journald

```bash
sudo mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nSystemMaxUse=1G\nMaxRetentionSec=1month\n' | sudo tee /etc/systemd/journald.conf.d/size.conf
sudo systemctl restart systemd-journald
sudo journalctl --vacuum-size=500M    # pangkas sekarang
```

## Masalah umum

| Gejala                                              | Penyebab                                                                             | Perbaikan                                                    |
| --------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| Cron tidak jalan sama sekali                        | Service cron mati / file cron.d ada titik di nama / tanpa newline akhir / mode salah | `systemctl status cron --no-pager`, rename file, `chmod 644` |
| Jalan manual OK, via cron gagal                     | PATH/env beda, path relatif, `%` tidak di-escape                                     | Path absolut, set PATH, `\%`, log output `>> file 2>&1`      |
| `(CRON) info (No MTA installed, discarding output)` | Output dibuang                                                                       | Redirect ke file log                                         |
| Job dobel / tumpang tindih                          | Durasi > interval                                                                    | `flock -n`                                                   |
| Timer tidak pernah trigger                          | Timer belum `enable --now`                                                           | `systemctl list-timers --all`                                |
| restic `repository is already locked`               | Proses lama mati di tengah                                                           | Pastikan tak ada restic jalan, lalu `restic unlock`          |
| Disk penuh oleh `/var/log/journal`                  | Tanpa limit                                                                          | `journalctl --vacuum-size=500M` + `SystemMaxUse`             |
| Log tidak dirotasi                                  | Syntax/permission                                                                    | `logrotate -d`, cek `/var/lib/logrotate/status`              |

## Verifikasi

```bash
systemctl list-timers --no-pager | grep <job>; tail -n 20 /var/log/<job>.log
restic snapshots --latest 3 --compact
sudo logrotate -d /etc/logrotate.conf 2>&1 | grep -iE 'error' | head
journalctl --disk-usage
```

## Jangan / hati-hati

- Jangan `crontab -r` (hapus semua crontab tanpa konfirmasi) atau `crontab file` yang menimpa crontab lama tanpa melihatnya.
- `rsync --delete`, `restic forget --prune`, restore ke path produksi: destruktif, dry-run dulu dan minta izin user.
- Simpan backup di luar server; backup tanpa uji restore belum terbukti.
- Jangan taruh password DB di command line cron (terlihat di `ps`): pakai `~/.my.cnf` mode 600 atau `~/.pgpass`.
