---
name: web-apache-php
title: Apache httpd & PHP-FPM
description: Apache2/httpd vhost, mod_rewrite/proxy, install/ganti versi PHP-FPM, php.ini, ekstensi; error 502 socket FPM, "Primary script unknown", white screen, upload limit, timeout.
tags:
  [
    apache,
    apache2,
    httpd,
    vhost,
    a2ensite,
    a2enmod,
    htaccess,
    mod_rewrite,
    php,
    php-fpm,
    php.ini,
    'primary script unknown',
    'white screen',
    500,
    502,
    503,
    upload_max_filesize,
    memory_limit,
    max_execution_time,
    ondrej,
    sury,
    remi,
    wordpress,
    laravel
  ]
---

# Apache httpd & PHP-FPM

## Kapan dipakai

- Pasang/konfigurasi Apache (vhost, rewrite, reverse proxy), pasang PHP-FPM versi tertentu, ekstensi PHP.
- Site PHP blank/500/502/503, upload gagal, script timeout, ganti versi PHP.

## Cek cepat (hanya baca)

```bash
. /etc/os-release; echo "$ID $VERSION_ID"
systemctl list-units --no-pager | grep -Ei 'apache2|httpd|php.*fpm|nginx'
apachectl -v 2>/dev/null | head -n 1; apachectl configtest 2>&1 | tail -n 5
apachectl -S 2>&1 | head -n 40                 # vhost aktif, ServerName, file asalnya
apachectl -M 2>/dev/null | grep -E 'mpm|rewrite|proxy|php|ssl|headers'
php -v | head -n 1; ls /etc/php/ 2>/dev/null; ls /run/php/ /run/php-fpm/ 2>/dev/null
php -i | grep -E '^(Loaded Configuration File|Scan this dir)'
tail -n 30 /var/log/apache2/error.log 2>/dev/null || tail -n 30 /var/log/httpd/error_log
ls /var/log/php*fpm*.log /var/log/php-fpm/ 2>/dev/null; journalctl -u 'php*-fpm' -n 40 --no-pager
```

## Apache: instalasi & vhost

```bash
# Debian/Ubuntu (apache2, user www-data, conf /etc/apache2)
DEBIAN_FRONTEND=noninteractive apt-get install -y apache2
# RHEL (httpd, user apache, conf /etc/httpd/conf.d/*.conf)
dnf install -y httpd && systemctl enable --now httpd
```

Vhost (Debian: `/etc/apache2/sites-available/example.com.conf`; RHEL: `/etc/httpd/conf.d/example.com.conf`):

```bash
cat > /etc/apache2/sites-available/example.com.conf <<'EOF'
<VirtualHost *:80>
    ServerName example.com
    ServerAlias www.example.com
    DocumentRoot /var/www/example/public
    <Directory /var/www/example/public>
        AllowOverride All
        Require all granted
    </Directory>
    <FilesMatch \.php$>
        SetHandler "proxy:unix:/run/php/php8.3-fpm.sock|fcgi://localhost"
    </FilesMatch>
    ErrorLog ${APACHE_LOG_DIR}/example.com-error.log
    CustomLog ${APACHE_LOG_DIR}/example.com-access.log combined
</VirtualHost>
EOF
a2enmod rewrite proxy_fcgi setenvif headers
a2ensite example.com.conf
a2dissite 000-default.conf        # bila default menelan domain (tanya dulu)
apachectl configtest && systemctl reload apache2
```

RHEL: `${APACHE_LOG_DIR}` tidak ada → pakai `logs/example.com-error_log`; socket default `/run/php-fpm/www.sock`; modul diaktifkan lewat `/etc/httpd/conf.modules.d/`.

Reverse proxy ke app (perlu `a2enmod proxy proxy_http proxy_wstunnel headers`):

```apache
ProxyPreserveHost On
ProxyPass / http://127.0.0.1:3000/ upgrade=websocket
ProxyPassReverse / http://127.0.0.1:3000/
RequestHeader set X-Forwarded-Proto "http"
```

(`upgrade=websocket` butuh Apache >= 2.4.47.)

MPM: PHP-FPM → `mpm_event`. `mod_php` (libapache2-mod-php) memaksa `mpm_prefork`; jangan campur. Pindah ke FPM: `a2dismod php8.3 mpm_prefork && a2enmod mpm_event proxy_fcgi setenvif && a2enconf php8.3-fpm`.

## PHP-FPM: repo versi

```bash
# Ubuntu: PPA ondrej
DEBIAN_FRONTEND=noninteractive apt-get install -y software-properties-common && add-apt-repository -y ppa:ondrej/php
# Debian: repo sury
DEBIAN_FRONTEND=noninteractive apt-get install -y curl ca-certificates
curl -fsSLo /tmp/debsuryorg-archive-keyring.deb https://packages.sury.org/debsuryorg-archive-keyring.deb && dpkg -i /tmp/debsuryorg-archive-keyring.deb
. /etc/os-release; echo "deb [signed-by=/usr/share/keyrings/debsuryorg-archive-keyring.gpg] https://packages.sury.org/php/ $VERSION_CODENAME main" > /etc/apt/sources.list.d/php.list
DEBIAN_FRONTEND=noninteractive apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y php8.3-fpm php8.3-cli php8.3-mysql php8.3-pgsql php8.3-curl php8.3-mbstring php8.3-xml php8.3-zip php8.3-gd php8.3-intl php8.3-bcmath php8.3-redis
# RHEL 8/9: remi
dnf install -y epel-release "https://rpms.remirepo.net/enterprise/remi-release-$(rpm -E %rhel).rpm"
dnf module reset -y php && dnf module enable -y php:remi-8.3
dnf install -y php-fpm php-cli php-mysqlnd php-pgsql php-mbstring php-xml php-gd php-intl php-zip php-bcmath php-pecl-redis
systemctl enable --now php-fpm
```

RHEL 10 tidak lagi memakai module stream; ikuti petunjuk remi untuk EL10 (cek `dnf repolist --all | grep -i remi`). Ekstensi terpasang: `php -m`; FPM perlu reload setelah install ekstensi.

## Lokasi file per SAPI

| Item            | Debian/Ubuntu                      | RHEL                      |
| --------------- | ---------------------------------- | ------------------------- |
| php.ini FPM     | `/etc/php/8.3/fpm/php.ini`         | `/etc/php.ini`            |
| php.ini CLI     | `/etc/php/8.3/cli/php.ini`         | `/etc/php.ini`            |
| php.ini mod_php | `/etc/php/8.3/apache2/php.ini`     | `/etc/php.ini`            |
| drop-in         | `/etc/php/8.3/fpm/conf.d/`         | `/etc/php.d/`             |
| pool            | `/etc/php/8.3/fpm/pool.d/www.conf` | `/etc/php-fpm.d/www.conf` |
| socket          | `/run/php/php8.3-fpm.sock`         | `/run/php-fpm/www.sock`   |
| service / test  | `php8.3-fpm` / `php-fpm8.3 -t`     | `php-fpm` / `php-fpm -t`  |

CLI dan FPM punya php.ini berbeda: `php -i` di shell TIDAK mencerminkan FPM. Cek nilai FPM lewat `phpinfo()` sementara atau `php-fpm8.3 -i | grep memory_limit`.

Override nilai lewat drop-in (lebih aman dari edit php.ini):

```bash
cat > /etc/php/8.3/fpm/conf.d/99-custom.ini <<'EOF'
upload_max_filesize = 64M
post_max_size = 64M
memory_limit = 256M
max_execution_time = 120
EOF
php-fpm8.3 -t && systemctl reload php8.3-fpm
```

Upload juga dibatasi web server: Nginx `client_max_body_size`, Apache `LimitRequestBody`.

## Pool FPM

Penting di `www.conf` (atau pool per site `/etc/php/8.3/fpm/pool.d/<site>.conf`):

- `user`/`group` = pemilik file aplikasi (mis. `www-data`); `listen = /run/php/php8.3-fpm-<site>.sock`; `listen.owner`/`listen.group` = user web server (`www-data` Debian; RHEL `listen.acl_users = apache,nginx`).
- `pm = dynamic`, `pm.max_children` ≈ (RAM untuk PHP) / (rata-rata RSS proses). Ukur: `ps -o rss= -C php-fpm8.3 | awk '{s+=$1;n++} END {print n, s/n/1024 " MB avg"}'`.
- Log `WARNING: [pool www] server reached pm.max_children setting` → naikkan `pm.max_children` bila RAM cukup, atau cari request lambat (`request_slowlog_timeout = 5s` + `slowlog`).

## Ganti versi PHP

```bash
DEBIAN_FRONTEND=noninteractive apt-get install -y php8.4-fpm php8.4-cli <ekstensi yang sama: php8.4-...>
# Samakan ekstensi: dpkg -l | awk '/^ii  php8.3-/{print $2}' | sed 's/8.3/8.4/'
# Apache FPM: a2disconf php8.3-fpm && a2enconf php8.4-fpm && apachectl configtest && systemctl reload apache2
# Nginx: ganti fastcgi_pass ke unix:/run/php/php8.4-fpm.sock, nginx -t && systemctl reload nginx
update-alternatives --set php /usr/bin/php8.4     # CLI default
```

Salin override `conf.d/99-custom.ini` dan pool custom ke direktori versi baru. Biarkan versi lama terpasang sampai site terverifikasi.

## Masalah umum

| Gejala                                                                           | Penyebab                                                                                          | Perbaikan                                                                                                                                                   |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 502/503, log `connect() to unix:/run/php/...sock failed (13: Permission denied)` | `listen.owner/group` tidak sesuai user web server                                                 | set `listen.owner = www-data`, `listen.group = www-data`, `php-fpm8.3 -t`, reload FPM                                                                       |
| 503 Apache `AH01079: failed to make connection to backend` / socket not found    | FPM mati / versi socket salah                                                                     | `systemctl status php8.3-fpm --no-pager -l`, `ls /run/php/`, samakan path SetHandler                                                                        |
| `Primary script unknown` / "File not found."                                     | `SCRIPT_FILENAME`/`root` salah atau FPM tidak bisa baca file (permission, `open_basedir`, chroot) | cek root/DocumentRoot, `namei -l /path/index.php`, user pool                                                                                                |
| White screen / 500 tanpa pesan                                                   | Fatal error PHP, `display_errors=Off`                                                             | lihat log FPM, error log web server, log app (`storage/logs/laravel.log`, `wp-content/debug.log`); `Allowed memory size exhausted` → naikkan `memory_limit` |
| Kode PHP terunduh/tampil mentah                                                  | Handler PHP tidak aktif                                                                           | aktifkan `proxy_fcgi` + `a2enconf php8.3-fpm` / FilesMatch SetHandler                                                                                       |
| `Maximum execution time of 30 seconds exceeded`                                  | `max_execution_time`                                                                              | naikkan via drop-in, plus timeout web server (`ProxyTimeout`, nginx `fastcgi_read_timeout`)                                                                 |
| Upload gagal / 413                                                               | `upload_max_filesize`, `post_max_size`, limit web server                                          | naikkan ketiganya                                                                                                                                           |
| `.htaccess` diabaikan (rewrite 404)                                              | `AllowOverride None` / mod_rewrite mati                                                           | `AllowOverride All` di `<Directory>`, `a2enmod rewrite`                                                                                                     |
| `AH00558: Could not reliably determine the server's fully qualified domain name` | Tidak ada ServerName global                                                                       | `echo 'ServerName localhost' > /etc/apache2/conf-available/servername.conf && a2enconf servername` (hanya warning)                                          |
| `AH00072: make_sock: could not bind to address [::]:80`                          | Port 80 dipakai (nginx?)                                                                          | `ss -ltnp 'sport = :80'`; tentukan satu web server di 80 (tanya user)                                                                                       |
| `Call to undefined function mysqli_connect()` / class not found                  | Ekstensi belum terpasang untuk versi aktif                                                        | `apt-get install -y php8.3-mysql`, reload FPM                                                                                                               |
| RHEL: permission denied menulis upload/cache                                     | SELinux                                                                                           | `semanage fcontext -a -t httpd_sys_rw_content_t "/var/www/app/storage(/.*)?"; restorecon -Rv /var/www/app/storage`                                          |

## Verifikasi

```bash
apachectl configtest && systemctl is-active apache2 httpd php8.3-fpm php-fpm 2>/dev/null
curl -sS -o /dev/null -w '%{http_code}\n' -H 'Host: example.com' http://127.0.0.1/
tail -n 20 /var/log/apache2/error.log 2>/dev/null || tail -n 20 /var/log/httpd/error_log
```

## Jangan / hati-hati

- Selalu `apachectl configtest` / `php-fpm8.3 -t` sebelum reload; utamakan `reload`.
- Jangan biarkan file `phpinfo()` di webroot setelah dipakai; hapus segera.
- Jangan `chmod -R 777`; beri write hanya ke folder yang perlu (storage, cache, uploads).
- Jangan hapus versi PHP lama sebelum semua site pindah dan diverifikasi; `apt purge php8.x*` bisa menghapus banyak paket — tunjukkan daftarnya ke user dulu.
- Jangan menonaktifkan site/vhost milik orang lain tanpa konfirmasi.
