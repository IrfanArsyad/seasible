---
name: mysql-mariadb
title: MySQL & MariaDB
description: Install/konfigurasi MySQL 8.4 atau MariaDB, buat db/user/grant, akses remote, backup mysqldump; error Access denied, Can't connect socket, Too many connections, InnoDB crash.
tags:
  [
    mysql,
    mariadb,
    mysqld,
    mysqldump,
    mariadb-dump,
    'access denied for user',
    "can't connect to local mysql server through socket",
    'too many connections',
    innodb,
    'crash recovery',
    caching_sha2_password,
    mysql_native_password,
    bind-address,
    lower_case_table_names,
    slow query,
    database,
    3306
  ]
---

# MySQL & MariaDB

## Kapan dipakai

- Pasang MySQL/MariaDB, buat database + user untuk aplikasi, buka akses remote.
- Backup/restore, app gagal konek, DB tidak mau start, query lambat.

## Cek cepat (hanya baca)

```bash
. /etc/os-release; echo "$ID $VERSION_ID"
systemctl list-units --no-pager | grep -Ei 'mysql|mariadb'
mysql --version 2>/dev/null || mariadb --version
ss -ltnp | grep -E ':3306\b'
mysql -e "select version(), @@hostname, @@datadir, @@bind_address, @@max_connections" 2>&1
mysql -e "show global status where Variable_name in ('Threads_connected','Max_used_connections','Uptime','Slow_queries')"
mysql -e "select user, host, plugin from mysql.user order by user" 2>&1 | head -n 40
df -h "$(mysql -Nse 'select @@datadir' 2>/dev/null || echo /var/lib/mysql)"
journalctl -u mysql -u mysqld -u mariadb -n 50 --no-pager
tail -n 40 /var/log/mysql/error.log 2>/dev/null || tail -n 40 /var/log/mysqld.log 2>/dev/null || tail -n 40 /var/log/mariadb/mariadb.log
```

Sebagai root di Debian/Ubuntu `mysql` langsung masuk via auth_socket/unix_socket. Kalau root pakai password, simpan di `/root/.my.cnf` (lihat bawah) — jangan pakai `-p` tanpa nilai (menunggu prompt).

## Instalasi

```bash
# Debian/Ubuntu
DEBIAN_FRONTEND=noninteractive apt-get install -y mysql-server      # Ubuntu 24.04 = 8.0, 26.04 = 8.4
DEBIAN_FRONTEND=noninteractive apt-get install -y mariadb-server    # Debian 12 = 10.11, Debian 13 = 11.8
# RHEL/Rocky/Alma
dnf install -y mysql-server && systemctl enable --now mysqld        # EL10 = 8.4
dnf install -y mariadb-server && systemctl enable --now mariadb
```

- MariaDB versi tertentu: `curl -LsS https://r.mariadb.com/downloads/mariadb_repo_setup | bash -s -- --mariadb-server-version=mariadb-11.8` lalu install `mariadb-server`.
- MySQL 8.4 resmi Oracle: repo dari dev.mysql.com (paket `mysql84-community-release-*`). Paket Oracle menaruh password sementara root di log: `grep 'temporary password' /var/log/mysqld.log`.
- Service: Debian MySQL `mysql`, RHEL MySQL `mysqld`, MariaDB `mariadb`.
- Config drop-in: Debian MySQL `/etc/mysql/mysql.conf.d/`, Debian MariaDB `/etc/mysql/mariadb.conf.d/`, RHEL `/etc/my.cnf.d/`. Buat file sendiri `99-custom.cnf` dengan section `[mysqld]` daripada mengedit file bawaan.

## Setup aman (pengganti mysql_secure_installation)

```bash
mysql -e "select user, host, plugin from mysql.user"
mysql -v -e "DROP USER IF EXISTS ''@'localhost'; DROP USER IF EXISTS ''@'$(hostname)'; DROP USER IF EXISTS 'root'@'%'; DROP DATABASE IF EXISTS test; FLUSH PRIVILEGES;"
```

Root tanpa socket auth (RHEL/Oracle): set password lalu simpan kredensial untuk perintah non-interaktif:

```bash
mysql -uroot -e "ALTER USER 'root'@'localhost' IDENTIFIED BY '<PASSWORD>';"   # Oracle: --connect-expired-password -p'<TEMP>'
cat > /root/.my.cnf <<'EOF'
[client]
user=root
password=<PASSWORD>
EOF
chmod 600 /root/.my.cnf
```

Generate password: `openssl rand -base64 24 | tr -d '/+='`.

## Database, user, grant

```bash
mysql -e "CREATE DATABASE IF NOT EXISTS appdb CHARACTER SET utf8mb4;"
mysql -e "CREATE USER IF NOT EXISTS 'appuser'@'localhost' IDENTIFIED BY '<PASSWORD>';"
mysql -e "GRANT ALL PRIVILEGES ON appdb.* TO 'appuser'@'localhost';"
mysql -e "SHOW GRANTS FOR 'appuser'@'localhost';"
mysql -e "ALTER USER 'appuser'@'localhost' IDENTIFIED BY '<PASSWORD>';"   # ganti password
```

`'appuser'@'localhost'` dan `'appuser'@'%'` adalah dua akun berbeda (password & grant terpisah). Socket konek = `localhost`; `-h 127.0.0.1` = TCP (cocok ke `127.0.0.1`/`localhost`/`%`).

## Akses remote

```bash
f=/etc/mysql/mysql.conf.d/99-custom.cnf   # MariaDB Debian: /etc/mysql/mariadb.conf.d/99-custom.cnf ; RHEL: /etc/my.cnf.d/99-custom.cnf
[ -f "$f" ] && cp -a "$f" "$f.bak.$(date +%F-%H%M%S)"
cat > "$f" <<'EOF'
[mysqld]
bind-address = 0.0.0.0
EOF
mysqld --validate-config 2>&1 | tail -n 5     # MySQL saja
systemctl restart mysql                        # konfirmasi: memutus koneksi
mysql -e "CREATE USER 'appuser'@'10.0.0.%' IDENTIFIED BY '<PASSWORD>'; GRANT ALL ON appdb.* TO 'appuser'@'10.0.0.%';"
ufw allow from 10.0.0.0/24 to any port 3306 proto tcp
```

Batasi host user (`10.0.0.%`) dan firewall ke IP tertentu; hindari `'%'` + 3306 terbuka ke internet. Debian MariaDB default `bind-address = 127.0.0.1` di `50-server.cnf`; file `99-` dibaca belakangan sehingga menimpa.

## Plugin autentikasi

- MySQL 8.x default `caching_sha2_password`. Klien lama (PHP < 7.4, driver lama) error `Authentication plugin 'caching_sha2_password' cannot be loaded`.
- Solusi utama: update klien/driver. Darurat: `ALTER USER 'u'@'h' IDENTIFIED WITH mysql_native_password BY '<PASSWORD>';` — di MySQL 8.4 plugin ini nonaktif default, tambah `mysql_native_password=ON` di `[mysqld]` + restart. MySQL 9 sudah menghapusnya.
- JDBC `Public Key Retrieval is not allowed`: pakai TLS atau `allowPublicKeyRetrieval=true`.
- MariaDB pakai `mysql_native_password`/`unix_socket`/`ed25519`; tidak ada caching_sha2.

## Backup & restore

```bash
set -o pipefail; install -d -m 700 /var/backups/mysql
mysqldump --single-transaction --routines --triggers --events --no-tablespaces appdb | gzip > /var/backups/mysql/appdb-$(date +%F).sql.gz
mysqldump --single-transaction --routines --events --all-databases | gzip > /var/backups/mysql/all-$(date +%F).sql.gz
gunzip -t /var/backups/mysql/appdb-$(date +%F).sql.gz && ls -lh /var/backups/mysql | tail -n 5
# Restore ke db (db harus ada; isi tabel yang sama akan DITIMPA -> konfirmasi)
gunzip < /var/backups/mysql/appdb-<tgl>.sql.gz | mysql appdb
```

MariaDB 11+: nama utama `mariadb-dump`/`mariadb` (alias `mysql*` bisa tidak ada). `--single-transaction` konsisten hanya untuk InnoDB. `--no-tablespaces` menghindari error PROCESS privilege untuk user non-root.

## Slow query log

```bash
mysql -e "SET GLOBAL slow_query_log=1; SET GLOBAL long_query_time=1; SELECT @@slow_query_log_file;"
mysqldumpslow -s t -t 10 "$(mysql -Nse 'select @@slow_query_log_file')" 2>/dev/null | head -n 60
mysql -e "SHOW FULL PROCESSLIST" | head -n 40
```

SET GLOBAL hilang setelah restart: MySQL bisa `SET PERSIST`, MariaDB tulis ke `99-custom.cnf`.

## Masalah umum

| Gejala                                                                             | Penyebab                                             | Perbaikan                                                                                                                                              |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Access denied for user 'x'@'host' (using password: YES)`                          | Password salah / akun host berbeda / grant kurang    | `select user,host,plugin from mysql.user where user='x'`; buat akun untuk host itu; reset password                                                     |
| `Access denied for user 'root'@'localhost' (using password: NO)`                   | Root pakai password, belum ada `.my.cnf`             | buat `/root/.my.cnf`, atau jalankan sebagai root OS (socket auth)                                                                                      |
| `Can't connect to local MySQL server through socket '/var/run/mysqld/mysqld.sock'` | Service mati / gagal start                           | `systemctl status mysql --no-pager -l`, error log; sering disk penuh atau config salah                                                                 |
| `Too many connections`                                                             | `max_connections` (default 151) habis, koneksi bocor | `SHOW PROCESSLIST`; `SET GLOBAL max_connections=300` (+ persist); turunkan `wait_timeout`; perbaiki pool app                                           |
| Gagal start setelah crash, log `InnoDB: ... corruption`                            | Data rusak                                           | stop, salin datadir dulu, `innodb_force_recovery = 1` di `[mysqld]`, start, dump semua, lalu hapus setting. Nilai ≥4 berisiko — hanya dengan izin user |
| Gagal start, `No space left on device`                                             | Disk penuh (binlog sering)                           | `du -sh /var/lib/mysql/*bin*`; `PURGE BINARY LOGS BEFORE NOW() - INTERVAL 3 DAY` (cek replika dulu); set `binlog_expire_logs_seconds`                  |
| `Different lower_case_table_names settings for server and data dictionary`         | MySQL 8: hanya bisa diset saat inisialisasi          | kembalikan nilai lama; mengganti = reinit datadir + dump/restore (destruktif)                                                                          |
| `Can't create/write to file` / gagal start di RHEL dengan datadir custom           | Permission/SELinux                                   | `chown -R mysql:mysql <dir>`; `semanage fcontext -a -t mysqld_db_t "<dir>(/.*)?"; restorecon -Rv <dir>`                                                |
| `Host 'x' is blocked because of many connection errors`                            | `max_connect_errors`                                 | `FLUSH HOSTS` (MySQL 8.0.23+: `TRUNCATE performance_schema.host_cache`)                                                                                |
| `Lock wait timeout exceeded` / deadlock                                            | Transaksi panjang                                    | `SHOW ENGINE INNODB STATUS\G` (ambil bagian TRANSACTIONS), `select * from information_schema.innodb_trx`                                               |

## MySQL/MariaDB di Docker

```bash
docker exec <c> sh -c 'exec mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines appdb' | gzip > /root/backup/appdb-$(date +%F).sql.gz
gunzip < /root/backup/appdb.sql.gz | docker exec -i <c> sh -c 'exec mysql -uroot -p"$MYSQL_ROOT_PASSWORD" appdb'
```

Image MariaDB: `MARIADB_ROOT_PASSWORD` dan `mariadb-dump`/`mariadb`. Env password hanya dipakai saat volume pertama kali dibuat. Jangan publish 3306 ke 0.0.0.0.

## Verifikasi

```bash
mysql -h 127.0.0.1 -u appuser -p'<PASSWORD>' -e 'select current_user(), database()' appdb
ss -ltnp | grep 3306; systemctl is-active mysql mysqld mariadb 2>/dev/null
```

## Jangan / hati-hati

- `DROP DATABASE`, `DROP USER`, restore ke DB berisi data, `PURGE BINARY LOGS`, `innodb_force_recovery` ≥ 4, hapus datadir: wajib konfirmasi user + backup dulu.
- Jangan hapus file `ib_logfile*`/`ibdata1`/`#innodb_redo` untuk "memperbaiki" start — data hilang.
- Password di command line terlihat di `ps`; utamakan `/root/.my.cnf` (chmod 600).
- Restart memutus koneksi; ubah variabel dinamis via `SET GLOBAL` bila bisa.
