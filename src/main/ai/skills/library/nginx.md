---
name: nginx
title: Nginx: web server & reverse proxy
description: Install/konfigurasi Nginx, reverse proxy, websocket, PHP-FPM, SPA; error 502/504/413/403/404, "address already in use", nginx -t gagal, SELinux.
tags: [nginx, reverse proxy, web server, vhost, server block, 502, "bad gateway", 504, "gateway timeout", 413, 403, 404, websocket, php-fpm, spa, "address already in use", default_server, server_name, selinux, client_max_body_size]
---

# Nginx: web server & reverse proxy

## Kapan dipakai

- Pasang Nginx, bikin site baru (reverse proxy ke app Node/Python/Go, PHP-FPM, SPA, static).
- Site error 502/504/413/403/404, Nginx gagal start/reload, domain nyasar ke site lain.

## Cek cepat (hanya baca)

```bash
. /etc/os-release; echo "$ID $VERSION_ID"
nginx -v 2>&1; systemctl is-active nginx
nginx -t 2>&1 | tail -n 20
ss -ltnp | grep -E ':(80|443)\b'
ls -l /etc/nginx/sites-enabled/ 2>/dev/null; ls -l /etc/nginx/conf.d/
# Ringkasan semua server block aktif
nginx -T 2>/dev/null | grep -nE '^\s*(# configuration file|server_name|listen|root|proxy_pass|fastcgi_pass)' | head -n 80
tail -n 30 /var/log/nginx/error.log
journalctl -u nginx -n 50 --no-pager
```

## Instalasi

```bash
# Debian/Ubuntu
DEBIAN_FRONTEND=noninteractive apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y nginx
ufw status | grep -q active && ufw allow 'Nginx Full'
# RHEL/Rocky/Alma
dnf install -y nginx && systemctl enable --now nginx
firewall-cmd --permanent --add-service=http --add-service=https && firewall-cmd --reload
```

Versi distro cukup untuk umumnya. Butuh versi terbaru: repo resmi nginx.org (mainline/stable) dengan keyring di `/etc/apt/keyrings` / `.repo` di `/etc/yum.repos.d`.

## Layout konfigurasi

- Debian/Ubuntu: file di `/etc/nginx/sites-available/<domain>`, aktifkan dengan symlink ke `sites-enabled/`. Default site: `/etc/nginx/sites-enabled/default` (hapus symlink-nya saja bila mengganggu).
- RHEL: file `*.conf` di `/etc/nginx/conf.d/`. `nginx.conf` RHEL sudah berisi server default port 80.
- Snippet umum (map, upstream) taruh di `/etc/nginx/conf.d/` (di-include dalam konteks `http`).
- Log: `/var/log/nginx/access.log`, `error.log` (bisa per-site via `access_log`/`error_log`).

Map websocket (sekali saja, kalau didefinisikan dua kali → `duplicate "connection_upgrade" variable`):

```bash
cat > /etc/nginx/conf.d/websocket-map.conf <<'EOF'
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}
EOF
```

## Template server block

Reverse proxy (app di 127.0.0.1:3000):

```bash
cat > /etc/nginx/sites-available/example.com <<'EOF'
server {
    listen 80;
    listen [::]:80;
    server_name example.com www.example.com;
    client_max_body_size 50m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_read_timeout 300s;
    }
}
EOF
ln -sfn /etc/nginx/sites-available/example.com /etc/nginx/sites-enabled/example.com
```

RHEL: tulis ke `/etc/nginx/conf.d/example.com.conf`, tanpa symlink.

PHP-FPM (Laravel/WordPress style):

```nginx
server {
    listen 80;
    server_name example.com;
    root /var/www/example/public;
    index index.php index.html;
    location / { try_files $uri $uri/ /index.php?$query_string; }
    location ~ \.php$ {
        include snippets/fastcgi-php.conf;            # Debian/Ubuntu
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;   # cek: ls /run/php/
        # RHEL: include fastcgi_params;
        #       fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
        #       fastcgi_pass unix:/run/php-fpm/www.sock;
    }
    location ~ /\.(?!well-known) { deny all; }
}
```

SPA (React/Vue/Svelte build) + API:

```nginx
server {
    listen 80;
    server_name app.example.com;
    root /var/www/app/dist;
    index index.html;
    location / { try_files $uri $uri/ /index.html; }
    location /assets/ { expires 30d; add_header Cache-Control "public, immutable"; }
    location /api/ { proxy_pass http://127.0.0.1:3000; include /etc/nginx/proxy_params; }
}
```

Catatan `proxy_pass`: `http://127.0.0.1:3000;` meneruskan path apa adanya (`/api/x`); `http://127.0.0.1:3000/;` (ada slash) membuang prefix `/api/`. Salah pilih = 404 dari backend. `/etc/nginx/proxy_params` hanya ada di Debian/Ubuntu.

Static: cukup `root`, `index index.html;`, `location / { try_files $uri $uri/ =404; }`.

HTTP/2: nginx >= 1.25.1 pakai `http2 on;`; versi lama `listen 443 ssl http2;` (di versi baru muncul warning deprecated, tidak fatal). SSL lihat skill `ssl-certbot`.

## Alur ubah konfigurasi (wajib)

```bash
f=/etc/nginx/sites-available/example.com
cp -a "$f" "$f.bak.$(date +%F-%H%M%S)"
# ... tulis perubahan ...
nginx -t && systemctl reload nginx
```

Jangan taruh file backup `.bak` di `sites-enabled/` atau `conf.d/*.conf` (ikut ter-load → duplicate server). Backup di `sites-available/` aman karena hanya symlink yang dibaca.

## Masalah umum

| Gejala                                                             | Penyebab                                                            | Perbaikan                                                                                                                                     |
| ------------------------------------------------------------------ | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 502 Bad Gateway, log `connect() failed (111: Connection refused)`  | App/upstream mati atau port salah                                   | `ss -ltnp \| grep 3000`, cek service app (`systemctl status app --no-pager -l`, `pm2 ls`, `docker ps`), samakan port di `proxy_pass`          |
| 502, `connect() to unix:/run/php/...sock failed (2: No such file)` | Versi socket FPM salah / FPM mati                                   | `ls /run/php/`, `systemctl status php8.3-fpm --no-pager`                                                                                      |
| 502, `(13: Permission denied)` ke socket                           | `listen.owner/group` pool bukan user nginx (`www-data`/`nginx`)     | ubah pool `listen.owner = www-data`, `listen.group = www-data`, reload FPM                                                                    |
| 502/`(13: Permission denied) while connecting to upstream` di RHEL | SELinux blok koneksi keluar                                         | `setsebool -P httpd_can_network_connect 1`                                                                                                    |
| 502 `upstream sent too big header`                                 | Header/cookie besar                                                 | `proxy_buffer_size 16k; proxy_buffers 8 16k;`                                                                                                 |
| 504 Gateway Time-out                                               | Backend lambat > 60s                                                | naikkan `proxy_read_timeout 300s;` (PHP: `fastcgi_read_timeout 300s;`), dan cari kenapa backend lambat                                        |
| 413 Request Entity Too Large                                       | `client_max_body_size` default 1m                                   | set di `http`/`server`, mis. `client_max_body_size 100m;` (PHP juga `upload_max_filesize`)                                                    |
| 403 Forbidden                                                      | Tidak ada index & autoindex off, atau permission                    | `namei -l /var/www/app/dist/index.html` — tiap direktori perlu `x` untuk user nginx; file perlu `r`. RHEL: `ls -Z`, `restorecon -Rv /var/www` |
| 404 padahal file ada                                               | `root` salah / `alias` vs `root` tertukar / site lain yang melayani | `nginx -T \| grep -n root`, tes dengan `curl -H 'Host: domain'`                                                                               |
| Domain menampilkan site lain                                       | `server_name` tidak cocok → jatuh ke default_server                 | cek ejaan & `listen` sama (80 vs 443) di kedua block                                                                                          |
| `bind() to 0.0.0.0:80 failed (98: Address already in use)`         | Apache/proses lain di port 80                                       | `ss -ltnp 'sport = :80'`; hentikan/disable apache2/httpd bila memang tak dipakai (tanya dulu)                                                 |
| `a duplicate default server for 0.0.0.0:80`                        | Dua block punya `default_server`                                    | sisakan satu (sering `default` + site baru)                                                                                                   |
| `conflicting server name "x" on 0.0.0.0:80, ignored`               | server_name sama di dua file (sering file .bak)                     | hapus duplikat / pindahkan .bak keluar dir enabled                                                                                            |
| `unknown "connection_upgrade" variable`                            | Map websocket belum ada                                             | buat `conf.d/websocket-map.conf` di atas                                                                                                      |
| Websocket putus 60 detik                                           | Timeout idle proxy                                                  | `proxy_read_timeout 3600s;` di location ws                                                                                                    |
| RHEL: port custom (mis. 8081) gagal listen/proxy                   | SELinux port type                                                   | `semanage port -a -t http_port_t -p tcp 8081`                                                                                                 |
| RHEL: 403 untuk root di `/srv` atau `/home`                        | Label SELinux salah                                                 | `semanage fcontext -a -t httpd_sys_content_t "/srv/www(/.*)?"; restorecon -Rv /srv/www`                                                       |

Cek SELinux denial: `ausearch -m avc -ts recent 2>/dev/null | tail -n 20`.

## Verifikasi

```bash
nginx -t && systemctl is-active nginx
curl -sS -o /dev/null -w '%{http_code}\n' -H 'Host: example.com' http://127.0.0.1/
curl -sSI http://example.com | head -n 5
tail -n 20 /var/log/nginx/error.log
```

## Jangan / hati-hati

- Selalu `nginx -t` sebelum reload; pakai `reload`, bukan `restart` (restart memutus koneksi dan gagal total bila config rusak).
- Jangan hapus file di `sites-available` milik site lain; untuk menonaktifkan cukup hapus symlink di `sites-enabled`.
- Jangan pakai `chmod -R 777` untuk mengatasi 403; perbaiki owner/permission direktori yang tepat.
- Jangan matikan SELinux (`setenforce 0`) sebagai solusi permanen; pakai boolean/label yang benar.
- Menghentikan Apache atau service lain yang memakai port 80 harus dikonfirmasi ke user.
