---
name: postgresql
title: PostgreSQL
description: Install/konfigurasi PostgreSQL, buat user/db, akses remote pg_hba, backup/restore pg_dump, upgrade; error peer authentication failed, connection refused, too many connections.
tags:
  [
    postgresql,
    postgres,
    psql,
    pg_hba,
    'peer authentication failed',
    'password authentication failed',
    'connection refused',
    'too many clients',
    'role does not exist',
    pg_dump,
    pg_restore,
    pg_upgradecluster,
    pg_lsclusters,
    scram-sha-256,
    wal,
    locks,
    database
  ]
---

# PostgreSQL

## Kapan dipakai

- Pasang PostgreSQL, buat role/database untuk aplikasi, buka akses remote.
- Backup/restore/upgrade versi, app gagal konek, DB lambat/terkunci, disk penuh karena WAL.

## Cek cepat (hanya baca)

```bash
. /etc/os-release; echo "$ID $VERSION_ID"
pg_lsclusters 2>/dev/null                       # Debian/Ubuntu: versi, port, status, data dir, log
systemctl list-units --no-pager 'postgresql*'
ss -ltnp | grep -E ':5432\b'
cd /tmp && sudo -u postgres psql -Atc "select version()"
sudo -u postgres psql -Atc "show config_file; show hba_file; show data_directory; show listen_addresses; show max_connections"
sudo -u postgres psql -c "select datname, pg_size_pretty(pg_database_size(datname)) from pg_database order by 2 desc"
sudo -u postgres psql -c "select state, count(*) from pg_stat_activity group by 1"
ls /var/log/postgresql/ 2>/dev/null && tail -n 40 /var/log/postgresql/postgresql-*-main.log
journalctl -u 'postgresql*' -n 50 --no-pager
```

`cd /tmp` menghindari warning `could not change directory to "/root"`. RHEL: log di `<data_dir>/log/`.

## Instalasi

```bash
# Debian/Ubuntu versi distro (Ubuntu 24.04 = 16, Debian 12 = 15, Debian 13 = 17)
DEBIAN_FRONTEND=noninteractive apt-get install -y postgresql postgresql-contrib
# Versi spesifik dari repo PGDG
DEBIAN_FRONTEND=noninteractive apt-get install -y curl ca-certificates
install -d /usr/share/postgresql-common/pgdg
curl -fsSo /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc
. /etc/os-release
echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt $VERSION_CODENAME-pgdg main" > /etc/apt/sources.list.d/pgdg.list
DEBIAN_FRONTEND=noninteractive apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y postgresql-17
# RHEL distro
dnf install -y postgresql-server postgresql-contrib && postgresql-setup --initdb && systemctl enable --now postgresql
# RHEL PGDG (contoh EL9, 17)
dnf install -y https://download.postgresql.org/pub/repos/yum/reporpms/EL-9-x86_64/pgdg-redhat-repo-latest.noarch.rpm
dnf -qy module disable postgresql      # EL8/9 saja
dnf install -y postgresql17-server
/usr/pgsql-17/bin/postgresql-17-setup initdb && systemctl enable --now postgresql-17
```

Debian/Ubuntu otomatis membuat cluster `main` dan start. Service per cluster: `postgresql@17-main`. Kontrol: `pg_ctlcluster 17 main start|stop|reload|restart`.

## Role & database

```bash
cd /tmp
sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE ROLE appuser LOGIN PASSWORD '<PASSWORD>';"
sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE DATABASE appdb OWNER appuser;"
# Ganti password
sudo -u postgres psql -v ON_ERROR_STOP=1 -c "ALTER ROLE appuser PASSWORD '<PASSWORD>';"
# Akses baca ke db yang sudah ada (PG15+ schema public tidak bisa CREATE untuk non-owner)
sudo -u postgres psql -d appdb -v ON_ERROR_STOP=1 -c "GRANT USAGE ON SCHEMA public TO reader; GRANT SELECT ON ALL TABLES IN SCHEMA public TO reader;"
```

Generate password: `openssl rand -base64 24 | tr -d '/+='`. Pastikan `password_encryption = scram-sha-256` (default sejak PG14); role lama dengan hash md5 perlu di-set ulang password-nya.

## Akses remote

1. `postgresql.conf`: `listen_addresses = '*'` (atau IP privat) — butuh RESTART.
2. `pg_hba.conf` (urutan baris penting, baris pertama yang cocok dipakai):

```bash
hba=$(sudo -u postgres psql -Atc 'show hba_file'); cp -a "$hba" "$hba.bak.$(date +%F-%H%M%S)"
echo "host    appdb    appuser    10.0.0.0/24    scram-sha-256" >> "$hba"
sudo -u postgres psql -Atc "select pg_reload_conf()"
sudo -u postgres psql -c "select line_number, error from pg_hba_file_rules where error is not null"
```

3. Ubah listen_addresses tanpa editor: `sudo -u postgres psql -c "ALTER SYSTEM SET listen_addresses = '*'"` (masuk `postgresql.auto.conf`) lalu `systemctl restart postgresql` (konfirmasi: memutus koneksi).
4. Firewall: `ufw allow from 10.0.0.0/24 to any port 5432 proto tcp` / `firewall-cmd --permanent --add-rich-rule='rule family=ipv4 source address=10.0.0.0/24 port port=5432 protocol=tcp accept' && firewall-cmd --reload`. Jangan buka 5432 ke 0.0.0.0/0.

## Backup & restore

```bash
install -d -m 700 /var/backups/pg
sudo -u postgres pg_dump -Fc -d appdb -f /tmp/appdb-$(date +%F).dump && mv /tmp/appdb-*.dump /var/backups/pg/
sudo -u postgres pg_dumpall --globals-only > /var/backups/pg/globals-$(date +%F).sql   # role & password
pg_restore -l /var/backups/pg/appdb-<tgl>.dump | head -n 20                              # cek isi dump
# Restore ke DB baru/kosong
sudo -u postgres createdb -O appuser appdb_restore
sudo -u postgres pg_restore -d appdb_restore --no-owner --role=appuser -j 4 /var/backups/pg/appdb-<tgl>.dump
```

`pg_restore --clean` menimpa objek di DB tujuan — hanya dengan izin user. Gunakan `pg_dump` versi >= server sumber.

## Upgrade mayor (Debian/Ubuntu)

```bash
pg_lsclusters                                  # mis. 16 main (online) + 17 main baru kosong
sudo -u postgres psql -p <port_baru> -Atc "select datname from pg_database"   # pastikan cluster baru kosong
pg_dropcluster 17 main --stop                  # hapus cluster BARU yang kosong (konfirmasi!)
pg_upgradecluster -m upgrade 16 main           # buat 17/main dari 16/main, port lama dipindah
pg_lsclusters                                  # cek, test app, baru hapus yang lama: pg_dropcluster 16 main
```

Backup penuh dulu. RHEL: `pg_upgrade` dengan binary lama+baru, atau dump/restore.

## Tuning dasar

- `shared_buffers` ≈ 25% RAM (restart), `effective_cache_size` ≈ 50–75% RAM, `work_mem` 4–64MB (dikali per operasi per koneksi, hati-hati), `maintenance_work_mem` 256MB–1GB.
- Set: `sudo -u postgres psql -c "ALTER SYSTEM SET shared_buffers = '2GB'"`; cek perlu restart: `select name, setting, pending_restart from pg_settings where pending_restart`.
- Banyak koneksi → pakai PgBouncer, bukan menaikkan `max_connections` terus.

## Aktivitas & lock

```bash
sudo -u postgres psql -c "select pid, usename, datname, state, now()-query_start as dur, left(query,80) q from pg_stat_activity where state <> 'idle' order by dur desc nulls last limit 20"
sudo -u postgres psql -c "select pid, pg_blocking_pids(pid) blocked_by, wait_event_type, left(query,80) from pg_stat_activity where cardinality(pg_blocking_pids(pid)) > 0"
# Hentikan query (tanya dulu): select pg_cancel_backend(<pid>);  paksa: select pg_terminate_backend(<pid>);
```

## Masalah umum

| Gejala                                                                        | Penyebab                                                | Perbaikan                                                                                                                                                                           |
| ----------------------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Peer authentication failed for user "x"`                                     | Konek via socket, pg_hba `peer` butuh user OS sama      | konek pakai `-h 127.0.0.1` (pakai baris `host ... scram-sha-256`) atau ubah baris `local`                                                                                           |
| `password authentication failed`                                              | Password salah / hash md5 lama vs scram                 | reset `ALTER ROLE ... PASSWORD`; cek baris hba yang cocok                                                                                                                           |
| `no pg_hba.conf entry for host "1.2.3.4"`                                     | Tidak ada baris untuk IP itu                            | tambah baris `host`, `pg_reload_conf()`                                                                                                                                             |
| `Connection refused` port 5432                                                | Service mati / listen hanya localhost / firewall        | `pg_lsclusters`, `ss -ltnp`, `listen_addresses`, firewall                                                                                                                           |
| `sorry, too many clients already` / `remaining connection slots are reserved` | Koneksi habis (sering idle bocor)                       | lihat `pg_stat_activity` per state/app; PgBouncer; `idle_session_timeout`; kill idle dengan izin                                                                                    |
| `role "x" does not exist` / `database "x" does not exist`                     | Belum dibuat / salah nama (case-sensitive bila dikutip) | `\du`, `\l` via `psql -c '\du'`                                                                                                                                                     |
| `could not bind IPv4 address ... Address already in use`                      | Cluster/instance lain di 5432                           | `ss -ltnp 'sport = :5432'`, `pg_lsclusters` (dua versi berebut port)                                                                                                                |
| Server berhenti, `No space left on device`                                    | Disk penuh, sering WAL menumpuk                         | cek slot: `select slot_name, active, pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)) from pg_replication_slots`; slot tak aktif di-drop dengan izin; tambah disk |
| `FATAL: the database system is in recovery mode`                              | Baru crash, sedang recovery                             | tunggu, pantau log; jangan kill                                                                                                                                                     |
| `permission denied for schema public`                                         | PG15+                                                   | `GRANT CREATE ON SCHEMA public TO appuser` atau jadikan owner DB                                                                                                                    |

## Postgres di Docker

```bash
docker exec -u postgres <c> psql -c "select version()"
docker exec <c> pg_dump -U <user> -Fc <db> > /root/backup/<db>-$(date +%F).dump
docker exec -i <c> pg_restore -U <user> -d <db> --no-owner < /root/backup/<db>.dump
```

Pakai `-i`, jangan `-t` saat pipe (tty merusak data biner). Config ada di volume data (`/var/lib/postgresql/data`); env `POSTGRES_PASSWORD` hanya berlaku saat volume pertama kali dibuat.

## Verifikasi

```bash
PGPASSWORD='<PASSWORD>' psql -h 127.0.0.1 -U appuser -d appdb -Atc 'select current_user, now()'
pg_lsclusters; ss -ltnp | grep 5432
```

## Jangan / hati-hati

- `DROP DATABASE`, `DROP ROLE`, `pg_dropcluster`, `pg_restore --clean`, `pg_terminate_backend` = destruktif; selalu konfirmasi user dan backup dulu.
- Jangan pernah hapus file di `pg_wal/` manual; jangan `pg_resetwal` kecuali darurat dengan persetujuan.
- Jangan pakai `trust` di pg_hba untuk host remote.
- Restart memutus semua koneksi; pakai reload bila parameter tidak butuh restart.
