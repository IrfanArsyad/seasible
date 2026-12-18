---
name: laravel-wordpress
title: Laravel & WordPress (nginx + php-fpm)
description: Pakai untuk deploy Laravel/WordPress di nginx+php-fpm, error 500, permission storage, APP_KEY, Vite manifest, queue/scheduler, Error establishing a database connection
tags:
  [
    php,
    laravel,
    wordpress,
    wp-cli,
    composer,
    artisan,
    php-fpm,
    nginx,
    500,
    502,
    404,
    permission-denied,
    app_key,
    vite-manifest,
    sqlstate,
    queue,
    scheduler,
    white-screen,
    upload-size
  ]
---

# Laravel & WordPress (nginx + php-fpm)

## Kapan dipakai

- Deploy atau update Laravel/WordPress, setup queue worker dan scheduler.
- Error 500, layar putih, permission storage, koneksi database, 404 permalink, upload gagal.

## Cek cepat (hanya baca)

```bash
php -v | head -n 1; composer --version 2>/dev/null; command -v wp
systemctl list-units --type=service --no-pager | grep -E 'php.*fpm|nginx|supervisor'
ls /run/php/ 2>/dev/null; ls /run/php-fpm/ 2>/dev/null       # socket FPM (Debian / RHEL)
cd /var/www/<app> && ls -la && stat -c '%U:%G %a %n' storage bootstrap/cache .env 2>/dev/null
tail -n 50 /var/www/<app>/storage/logs/laravel.log 2>/dev/null
sudo tail -n 30 /var/log/nginx/error.log
```

## Laravel: deploy

PHP 8.3/8.4 + ekstensi: `php8.3-{fpm,cli,mbstring,xml,curl,zip,bcmath,intl,mysql,pgsql,redis,gd}` (Ubuntu 24.04 bawaan 8.3; versi lain via PPA ondrej/Debian sury). RHEL: `dnf module enable -y php:8.3` lalu `dnf install -y php-fpm php-cli php-mbstring php-xml php-pdo php-mysqlnd php-intl php-zip php-bcmath`.

```bash
APP=/var/www/<app>; U=<appuser>
sudo -u $U -H bash -lc "cd $APP && git pull --ff-only"
sudo -u $U -H bash -lc "cd $APP && composer install --no-dev --optimize-autoloader --no-interaction"
sudo -u $U -H bash -lc "cd $APP && test -f .env || cp .env.example .env"
sudo -u $U -H bash -lc "cd $APP && grep -q '^APP_KEY=base64' .env || php artisan key:generate --force"
sudo -u $U -H bash -lc "cd $APP && npm ci && npm run build"   # kalau pakai Vite
sudo -u $U -H bash -lc "cd $APP && php artisan migrate --force"
sudo -u $U -H bash -lc "cd $APP && php artisan storage:link"
sudo -u $U -H bash -lc "cd $APP && php artisan optimize"      # config+route+view+event cache
sudo systemctl reload php8.3-fpm    # RHEL: php-fpm (reset opcache)
sudo -u $U -H bash -lc "cd $APP && php artisan queue:restart"
```

- Composer sebagai app user, bukan root. `.env` minimal: `APP_ENV=production`, `APP_DEBUG=false`, `APP_URL`, `DB_*`.
- Setelah ubah `.env` WAJIB `php artisan config:clear` atau `config:cache` lagi (config cache mengabaikan `.env`).
- Bersihkan semua cache: `php artisan optimize:clear`.

## Laravel: permission

Model aman: file milik app user, group = user php-fpm (`www-data` / RHEL `nginx` atau `apache`, cek `grep -E '^(user|group)' /etc/php/*/fpm/pool.d/www.conf /etc/php-fpm.d/www.conf`).

```bash
sudo chown -R <appuser>:www-data /var/www/<app>
sudo find /var/www/<app> -type f -exec chmod 644 {} + ; sudo find /var/www/<app> -type d -exec chmod 755 {} +
sudo chmod -R ug+rwX /var/www/<app>/storage /var/www/<app>/bootstrap/cache
sudo find /var/www/<app>/storage /var/www/<app>/bootstrap/cache -type d -exec chmod g+s {} +
sudo chmod 640 /var/www/<app>/.env
```

RHEL SELinux: `sudo semanage fcontext -a -t httpd_sys_rw_content_t '/var/www/<app>/(storage|bootstrap/cache)(/.*)?' && sudo restorecon -Rv /var/www/<app> | tail -n 5`; DB/HTTP keluar: `sudo setsebool -P httpd_can_network_connect_db 1`.

## Nginx untuk Laravel

```nginx
root /var/www/<app>/public;
index index.php;
location / { try_files $uri $uri/ /index.php?$query_string; }
location ~ \.php$ {
    include snippets/fastcgi-php.conf;              # RHEL: include fastcgi_params + fastcgi_param SCRIPT_FILENAME
    fastcgi_pass unix:/run/php/php8.3-fpm.sock;     # RHEL: unix:/run/php-fpm/www.sock
}
location ~ /\.(?!well-known) { deny all; }
client_max_body_size 64M;
```

Root HARUS `public/`, bukan root project (kalau tidak, `.env` bisa bocor).

## Queue worker & scheduler

```bash
cat <<'EOF' | sudo tee /etc/systemd/system/<app>-queue.service >/dev/null
[Unit]
Description=<app> queue worker
After=network-online.target

[Service]
User=<appuser>
Group=www-data
WorkingDirectory=/var/www/<app>
ExecStart=/usr/bin/php artisan queue:work --sleep=3 --tries=3 --max-time=3600
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload && sudo systemctl enable --now <app>-queue
echo '* * * * * <appuser> cd /var/www/<app> && php artisan schedule:run >> /dev/null 2>&1' | sudo tee /etc/cron.d/<app>-scheduler
sudo chmod 644 /etc/cron.d/<app>-scheduler
```

Supervisor (alternatif): `/etc/supervisor/conf.d/<app>-worker.conf` dengan `command=php /var/www/<app>/artisan queue:work`, lalu `supervisorctl reread && supervisorctl update`. Horizon: `ExecStart=/usr/bin/php artisan horizon`.

## WordPress dengan WP-CLI

```bash
curl -fsSL -o /tmp/wp https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar && sudo install -m 755 /tmp/wp /usr/local/bin/wp
W="sudo -u www-data -H wp --path=/var/www/<site>"
$W core download --locale=id_ID
$W config create --dbname=<db> --dbuser=<dbuser> --dbpass='<DBPASS>' --dbhost=localhost
$W core install --url=https://<domain> --title='<Judul>' --admin_user=<admin> --admin_password='<PASS>' --admin_email=<email> --skip-email
$W plugin list; $W core verify-checksums; $W option get siteurl
```

Permission: dir 755, file 644, `wp-config.php` 640; owner `www-data` (atau app user + group www-data). Nginx: `location / { try_files $uri $uri/ /index.php?$args; }`.

## Masalah umum

| Gejala / error                                                                | Penyebab                                                                    | Perbaikan                                                                                                                         |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Laravel 500 tanpa detail                                                      | Lihat log, jangan nyalakan debug di publik                                  | `tail -n 80 storage/logs/laravel.log`, `tail /var/log/nginx/error.log`                                                            |
| `The stream or file ".../laravel.log" could not be opened: Permission denied` | storage tidak writable oleh php-fpm (sering karena artisan dijalankan root) | chown/chmod bagian permission di atas; jalankan artisan sebagai app user                                                          |
| `No application encryption key has been specified`                            | `APP_KEY` kosong atau config cache lama                                     | `php artisan key:generate --force && php artisan config:cache` (jangan ganti key yang sudah ada: data terenkripsi/session hilang) |
| `Vite manifest not found at: public/build/manifest.json`                      | Asset belum di-build                                                        | `npm ci && npm run build`                                                                                                         |
| `SQLSTATE[HY000] [2002] Connection refused`                                   | DB mati / host/port salah / pakai `localhost` vs `127.0.0.1`                | `systemctl status mysql` (RHEL `mysqld`/`mariadb`), cek `DB_HOST`, lalu `config:clear`                                            |
| `SQLSTATE[HY000] [1045] Access denied`                                        | User/password DB salah                                                      | Perbaiki `.env`, `config:cache`                                                                                                   |
| `.env` berubah tapi tidak ngefek                                              | config cache                                                                | `php artisan config:clear` atau `optimize`                                                                                        |
| 502 Bad Gateway                                                               | php-fpm mati / socket path beda                                             | `systemctl status php8.3-fpm`, samakan `fastcgi_pass` dengan `listen` di pool                                                     |
| 404 untuk semua route kecuali `/`                                             | `try_files` salah                                                           | Pakai `try_files ... /index.php?$query_string`                                                                                    |
| Queue job tidak jalan / kode lama                                             | Worker tidak restart setelah deploy                                         | `php artisan queue:restart` / `systemctl restart <app>-queue`                                                                     |
| WP: `Error establishing a database connection`                                | DB mati / kredensial `wp-config.php` salah                                  | `wp db check`, cek `DB_HOST`, status MySQL                                                                                        |
| WP: layar putih (WSOD)                                                        | Fatal error plugin/tema                                                     | `tail /var/log/php*-fpm.log`, `wp plugin deactivate --all` (konfirmasi user) atau per plugin                                      |
| WP: `exceeds the upload_max_filesize` / 413                                   | Limit PHP/nginx                                                             | `upload_max_filesize`, `post_max_size` di php.ini FPM + `client_max_body_size`, reload keduanya                                   |
| WP: permalink 404                                                             | Nginx tanpa `try_files` (htaccess tidak dipakai nginx)                      | `try_files $uri $uri/ /index.php?$args;`                                                                                          |
| WP minta FTP saat install plugin                                              | File tidak milik user php-fpm                                               | Samakan owner, atau `define('FS_METHOD','direct');`                                                                               |

## Verifikasi

```bash
sudo nginx -t && curl -sS -o /dev/null -w '%{http_code}\n' https://<domain>/
sudo -u <appuser> -H bash -lc 'cd /var/www/<app> && php artisan about --only=environment' | head -n 20
systemctl is-active <app>-queue; grep CRON /var/log/syslog 2>/dev/null | grep schedule | tail -n 3
sudo -u www-data -H wp --path=/var/www/<site> core is-installed && echo OK
```

## Jangan / hati-hati

- Jangan `chmod -R 777`. Jangan `composer install`/`artisan` sebagai root.
- Jangan `APP_DEBUG=true` di produksi (bocor env/credential).
- Jangan regenerate `APP_KEY` di app yang sudah berjalan tanpa izin user.
- `migrate --force`, `migrate:fresh`, `wp db reset`, `wp search-replace` mengubah data: backup DB dulu (`mysqldump` / `wp db export`) dan konfirmasi user. `migrate:fresh` menghapus semua tabel.
- Cron di `/etc/cron.d` wajib kolom user dan baris diakhiri newline.
