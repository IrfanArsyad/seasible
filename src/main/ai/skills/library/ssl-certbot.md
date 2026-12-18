---
name: ssl-certbot
title: SSL/TLS dengan Certbot (Let's Encrypt)
description: Pasang/renew sertifikat SSL Let's Encrypt (certbot nginx/apache/webroot/DNS Cloudflare, wildcard), renew gagal, sertifikat expired, cek tanggal kedaluwarsa.
tags:
  [
    ssl,
    tls,
    https,
    certbot,
    letsencrypt,
    "let's encrypt",
    renew,
    expired,
    'certificate has expired',
    wildcard,
    dns-01,
    cloudflare,
    acme,
    'too many certificates',
    rate limit,
    openssl,
    'connection refused'
  ]
---

# SSL/TLS dengan Certbot (Let's Encrypt)

## Kapan dipakai

- Pasang HTTPS untuk domain baru, wildcard, atau server di belakang Cloudflare.
- Browser bilang sertifikat expired / tidak valid, `certbot renew` gagal.

## Cek cepat (hanya baca)

```bash
. /etc/os-release; echo "$ID $VERSION_ID"
command -v certbot && certbot --version 2>&1
certbot certificates 2>/dev/null | grep -E 'Certificate Name|Domains|Expiry' | head -n 40
systemctl list-timers --all --no-pager | grep -Ei 'certbot|snap.certbot'
ls /etc/letsencrypt/renewal/ 2>/dev/null
tail -n 40 /var/log/letsencrypt/letsencrypt.log 2>/dev/null
# Sertifikat yang benar-benar disajikan server (dari luar/lokal)
echo | openssl s_client -connect example.com:443 -servername example.com 2>/dev/null | openssl x509 -noout -subject -issuer -dates -ext subjectAltName
# DNS mengarah ke server ini?
dig +short A example.com; dig +short AAAA example.com; curl -s4 https://ifconfig.me; echo
```

## Instalasi

```bash
# Debian/Ubuntu (apt)
DEBIAN_FRONTEND=noninteractive apt-get install -y certbot python3-certbot-nginx   # atau python3-certbot-apache
# Plugin Cloudflare DNS: python3-certbot-dns-cloudflare
# RHEL/Rocky/Alma (EPEL)
dnf install -y epel-release && dnf install -y certbot python3-certbot-nginx
systemctl enable --now certbot-renew.timer    # di RHEL timer tidak otomatis aktif
# Alternatif snap (versi terbaru):
snap install --classic certbot && ln -sf /snap/bin/certbot /usr/bin/certbot
snap set certbot trust-plugin-with-root=ok && snap install certbot-dns-cloudflare
```

Jangan campur certbot apt dan snap; pilih satu (cek `which -a certbot`).

## Menerbitkan sertifikat

Syarat HTTP-01: DNS A/AAAA domain menunjuk ke server, port 80 terbuka dari internet, server block dengan `server_name` yang cocok sudah ada.

```bash
# Nginx (edit config otomatis + redirect HTTP->HTTPS)
certbot --nginx -d example.com -d www.example.com --non-interactive --agree-tos -m admin@example.com --redirect
# Apache
certbot --apache -d example.com --non-interactive --agree-tos -m admin@example.com --redirect
# Webroot (web server tetap jalan, config SSL diatur manual)
certbot certonly --webroot -w /var/www/example/public -d example.com --non-interactive --agree-tos -m admin@example.com \
  --deploy-hook 'systemctl reload nginx'
# Standalone (tidak ada web server di port 80)
certbot certonly --standalone -d example.com --non-interactive --agree-tos -m admin@example.com
```

Hasil: `/etc/letsencrypt/live/<nama>/fullchain.pem` dan `privkey.pem`. Di Nginx pakai `ssl_certificate .../fullchain.pem` (bukan `cert.pem`, nanti chain tidak lengkap).

Uji dulu tanpa kena rate limit: tambah `--dry-run` (atau `--test-cert` untuk staging).

## DNS-01 (Cloudflare) & wildcard

Wildcard (`*.example.com`) hanya bisa lewat DNS-01. Buat API Token Cloudflare dengan izin Zone:DNS:Edit untuk zona itu (minta user, jangan ditebak).

```bash
install -d -m 700 /root/.secrets
cat > /root/.secrets/cloudflare.ini <<'EOF'
dns_cloudflare_api_token = <CLOUDFLARE_API_TOKEN>
EOF
chmod 600 /root/.secrets/cloudflare.ini
certbot certonly --dns-cloudflare --dns-cloudflare-credentials /root/.secrets/cloudflare.ini \
  --dns-cloudflare-propagation-seconds 30 -d example.com -d '*.example.com' \
  --non-interactive --agree-tos -m admin@example.com --deploy-hook 'systemctl reload nginx'
```

DNS-01 tidak butuh port 80 dan tetap jalan meski domain di-proxy Cloudflare (orange cloud).

## Renewal

- Timer: apt → `certbot.timer`; snap → `snap.certbot.renew.timer`; RHEL EPEL → `certbot-renew.timer`.
- Saat dijalankan tanpa terminal (seperti dari Seasible/Ansible), `certbot renew` sengaja diam menunggu acak hingga ~8 menit sebelum mulai. Untuk renew manual tambahkan `--no-random-sleep-on-renew`; bila certbot dipanggil lewat skrip/container milik pengguna, beri tahu pengguna bahwa perintahnya bisa lama.
- Renew hanya terjadi kalau sisa masa berlaku < ~30 hari (atau sepertiga masa berlaku). Paksa: `certbot renew --cert-name <nama> --force-renewal` (hemat-hemat, kena rate limit).
- Metode renew disimpan di `/etc/letsencrypt/renewal/<nama>.conf` (`authenticator = nginx|webroot|dns-cloudflare|standalone`).
- Reload web server setelah renew: plugin nginx/apache otomatis; webroot/dns/standalone butuh hook. Global hook:

```bash
cat > /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh <<'EOF'
#!/bin/sh
systemctl reload nginx
EOF
chmod +x /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh
certbot renew --dry-run 2>&1 | tail -n 30
```

## Masalah umum

| Gejala                                                                                                          | Penyebab                                                                    | Perbaikan                                                                                                                                                        |
| --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Timeout during connect (likely firewall problem)`                                                              | Port 80 diblok (ufw/firewalld/security group cloud)                         | `ufw allow 80/tcp` / `firewall-cmd --permanent --add-service=http && firewall-cmd --reload`; cek security group di panel cloud                                   |
| `unauthorized ... Invalid response from http://.../.well-known/acme-challenge/...: 404`                         | Request ACME dilayani block lain/root salah, atau redirect app menelan path | pastikan `server_name` cocok; tambah `location ^~ /.well-known/acme-challenge/ { root /var/www/html; }` sebelum redirect/proxy                                   |
| `DNS problem: NXDOMAIN` / IP lain di error                                                                      | DNS belum/tidak mengarah ke server                                          | cek `dig +short A`, juga AAAA (AAAA salah sering jadi biang); tunggu propagasi                                                                                   |
| Cloudflare: redirect loop (`ERR_TOO_MANY_REDIRECTS`)                                                            | SSL mode Flexible + redirect HTTPS di origin                                | ubah SSL mode ke Full (strict) setelah origin punya sertifikat valid                                                                                             |
| Cloudflare Full (strict) error 526                                                                              | Sertifikat origin expired/tidak valid                                       | renew via DNS-01, atau pakai Cloudflare Origin CA cert                                                                                                           |
| HTTP-01 gagal di balik orange cloud                                                                             | Proxy/WAF/"Always Use HTTPS" mengganggu                                     | pakai DNS-01 (paling stabil) atau sementara grey cloud                                                                                                           |
| `too many certificates (5) already issued for this exact set of identifiers` / `too many failed authorizations` | Rate limit LE                                                               | stop retry, pakai `--dry-run`/staging untuk debug, tunggu jendela limit (jam s/d 7 hari)                                                                         |
| Renew gagal untuk domain yang sudah tidak dipakai/dipindah                                                      | Cert lama masih terdaftar                                                   | konfirmasi ke user, lalu `certbot delete --cert-name <nama> --non-interactive` dan hapus referensinya di config web server dulu (kalau tidak, nginx gagal start) |
| `Could not bind TCP port 80` (standalone)                                                                       | Web server sedang jalan                                                     | pakai `--nginx`/`--webroot`, atau pre/post hook stop/start                                                                                                       |
| Browser masih lihat cert lama setelah renew                                                                     | Web server belum reload                                                     | `systemctl reload nginx`; pasang deploy hook                                                                                                                     |
| `nginx: [warn] "ssl_stapling" ignored, no OCSP responder URL`                                                   | Let's Encrypt sudah menghentikan OCSP (2025)                                | hapus `ssl_stapling`/`ssl_stapling_verify` (tidak fatal)                                                                                                         |
| Error chain di klien lama / `unable to get local issuer certificate`                                            | Pakai `cert.pem` bukan `fullchain.pem`, atau CA store klien usang           | pakai `fullchain.pem`; update `ca-certificates` di klien                                                                                                         |

Catatan Let's Encrypt: chain ke ISRG Root X1 (RSA) / X2 (ECDSA); LE tidak lagi mengirim email peringatan expiry, jadi monitor sendiri. Masa berlaku sertifikat sedang diperpendek bertahap (90 → 64/45 hari) — jangan andalkan renew manual, pastikan timer jalan.

## Apache (ringkas)

`certbot --apache ...` menulis vhost `*-le-ssl.conf`; cek `apachectl configtest`. Butuh `a2enmod ssl` (Debian) / paket `mod_ssl` (RHEL).

## Verifikasi

```bash
certbot certificates 2>/dev/null | grep -E 'Certificate Name|Expiry'
echo | openssl s_client -connect example.com:443 -servername example.com 2>/dev/null | openssl x509 -noout -dates
curl -sSI https://example.com | head -n 3
curl -sSI http://example.com | grep -i '^location'   # harus redirect ke https
```

## Jangan / hati-hati

- `certbot delete` dan `revoke` tidak bisa dibatalkan — tanya user dulu dan pastikan tidak ada config yang masih mereferensikan cert itu.
- Jangan hapus/edit manual isi `/etc/letsencrypt/live` atau `archive` (symlink-nya dikelola certbot).
- Jangan loop `--force-renewal`; satu kegagalan pahami dulu dari log.
- File kredensial DNS wajib `chmod 600`; jangan pernah tampilkan isinya di output.
