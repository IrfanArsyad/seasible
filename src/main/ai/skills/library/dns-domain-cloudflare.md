---
name: dns-domain-cloudflare
title: DNS, domain & Cloudflare (record, SSL mode, error 52x, tunnel, email DNS)
description: Pakai untuk masalah domain/DNS (record A/CNAME/MX, propagasi), Cloudflare error 521/522/525/526, redirect loop, Tunnel, SPF/DKIM/DMARC, atau resolver server gagal
tags:
  [
    dns,
    domain,
    dig,
    cloudflare,
    521,
    522,
    523,
    524,
    525,
    526,
    too-many-redirects,
    redirect-loop,
    ssl-mode,
    cloudflared,
    tunnel,
    spf,
    dkim,
    dmarc,
    mx,
    caa,
    systemd-resolved,
    resolv.conf,
    nxdomain,
    servfail
  ]
---

# DNS, domain & Cloudflare

## Kapan dipakai

- Domain tidak mengarah ke server, record baru belum muncul, subdomain baru.
- Error Cloudflare 52x, `ERR_TOO_MANY_REDIRECTS`, IP visitor di log selalu IP Cloudflare.
- Email masuk spam / ditolak (SPF/DKIM/DMARC), server sendiri tidak bisa resolve nama.

## Cek cepat (hanya baca)

```bash
dig +short A <domain> @1.1.1.1; dig +short AAAA <domain> @1.1.1.1; dig +short CNAME www.<domain> @1.1.1.1
dig +short NS <domain> @1.1.1.1; whois <domain> 2>/dev/null | grep -iE 'name server|expir' | head
dig +noall +answer <domain> @8.8.8.8          # TTL ada di kolom kedua
dig +short MX <domain>; dig +short TXT <domain>; dig +short TXT _dmarc.<domain>
curl -4 -s ifconfig.me; echo; ip -br addr | head      # IP publik server
curl -sI https://<domain> | grep -iE '^(server|cf-ray|location)'
resolvectl status --no-pager 2>/dev/null | head -n 25; cat /etc/resolv.conf
```

Tidak ada `dig`: Debian `apt-get install -y dnsutils` (baru: `bind9-dnsutils`), RHEL `dnf install -y bind-utils`.

## Record DNS

| Tipe     | Fungsi                         | Catatan                                                                                                                   |
| -------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| A / AAAA | nama -> IPv4 / IPv6            | AAAA yang salah bikin sebagian user gagal (IPv6 diutamakan)                                                               |
| CNAME    | alias ke nama lain             | Tidak boleh di apex (`@`) dan tidak boleh berdampingan dengan record lain di nama sama; Cloudflare pakai CNAME flattening |
| MX       | server email domain            | Menunjuk ke hostname (bukan IP), dengan priority                                                                          |
| TXT      | SPF, DKIM, DMARC, verifikasi   | Satu domain hanya satu record SPF (`v=spf1`)                                                                              |
| CAA      | CA yang boleh menerbitkan cert | Kalau ada CAA, Let's Encrypt harus diizinkan: `0 issue "letsencrypt.org"`                                                 |

- Apex vs www: buat keduanya (`@` A ke IP, `www` CNAME ke apex) lalu redirect salah satu di web server.
- Telusuri dari root: `dig +trace <domain> | tail -n 20` (lihat NS mana yang menjawab).
- Bandingkan jawaban authoritative: `dig +short <domain> @<ns1-dari-NS-record>`.

## Propagasi & TTL

- Perubahan terlihat setelah TTL lama habis di cache resolver. Turunkan TTL (mis. 300) sehari sebelum migrasi.
- Ganti nameserver di registrar bisa sampai 24-48 jam (TTL NS di TLD).
- `NXDOMAIN` = nama tidak ada; `SERVFAIL` sering karena DNSSEC rusak (DS record di registrar tidak cocok setelah pindah DNS): cek `dig +dnssec <domain>`, hapus/ganti DS.
- Cache lokal: `resolvectl flush-caches`.

## Cloudflare proxy & SSL mode

- Orange cloud (Proxied): trafik lewat Cloudflare, IP asli tersembunyi, hanya port HTTP/HTTPS tertentu (443, 80, 8443, 2053, 2083, 2087, 2096, 8080, 8880...). SSH/DB/mail ke nama yang di-proxy TIDAK akan jalan: pakai record grey cloud terpisah (mis. `direct.<domain>`), MX host harus grey.
- Grey cloud (DNS only): langsung ke server.
- SSL/TLS mode:
  - Flexible: CF -> origin via HTTP. Kalau origin redirect HTTP->HTTPS = `ERR_TOO_MANY_REDIRECTS`. Hindari.
  - Full: CF -> origin HTTPS, cert tidak divalidasi.
  - Full (strict): cert origin harus valid (Let's Encrypt atau Cloudflare Origin CA). Rekomendasi.
- Let's Encrypt di belakang orange cloud: HTTP-01 tetap bisa (CF meneruskan `/.well-known/acme-challenge/` lewat port 80) asal tidak ada rule "Always Use HTTPS" yang bermasalah; alternatif DNS-01 dengan API token Cloudflare (`certbot-dns-cloudflare`).

## Error Cloudflare

| Kode                        | Arti                                               | Cek / perbaikan                                                                                                             |
| --------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 521 Web server is down      | Origin menolak koneksi                             | Web server mati / firewall memblok IP Cloudflare: `systemctl status nginx`, `ss -ltnp                                       | grep -E ':80                         | :443'`, `ufw status`/`firewall-cmd --list-all` |
| 522 Connection timed out    | TCP ke origin timeout                              | IP A record salah, firewall DROP, server overload; tes `curl -sv --resolve <domain>:443:<IP> https://<domain> -o /dev/null` |
| 523 Origin unreachable      | Routing ke origin gagal                            | A record ke IP privat / IP salah                                                                                            |
| 524 A timeout occurred      | Origin terima tapi respon > 100 detik              | Optimasi endpoint, jalankan job lama di background                                                                          |
| 525 SSL handshake failed    | Origin tidak bisa TLS di 443 (Full/Strict)         | Pastikan nginx listen 443 ssl dengan cert untuk nama itu, SNI cocok                                                         |
| 526 Invalid SSL certificate | Strict: cert origin expired/self-signed/nama salah | Pasang cert valid atau Origin CA; `openssl s_client -connect <IP>:443 -servername <domain> </dev/null 2>/dev/null           | openssl x509 -noout -dates -subject` |
| Too many redirects          | Flexible + redirect HTTPS di origin                | Ubah ke Full (strict)                                                                                                       |

Daftar IP Cloudflare: `curl -s https://www.cloudflare.com/ips-v4; curl -s https://www.cloudflare.com/ips-v6`.

## IP visitor asli di nginx

```bash
sudo cp -a /etc/nginx/conf.d/cloudflare-realip.conf /etc/nginx/conf.d/cloudflare-realip.conf.bak.$(date +%F-%H%M%S) 2>/dev/null
{ for ip in $(curl -s https://www.cloudflare.com/ips-v4) $(curl -s https://www.cloudflare.com/ips-v6); do echo "set_real_ip_from $ip;"; done
  echo 'real_ip_header CF-Connecting-IP;'; } | sudo tee /etc/nginx/conf.d/cloudflare-realip.conf >/dev/null
sudo nginx -t && sudo systemctl reload nginx
```

Perbarui daftar IP berkala. Setelah ini fail2ban/rate limit melihat IP asli. Apache: `mod_remoteip` dengan `RemoteIPHeader CF-Connecting-IP`.

## Cloudflare Tunnel (cloudflared)

Tanpa membuka port masuk; token dibuat user di dashboard Zero Trust > Networks > Tunnels.

```bash
# Debian/Ubuntu: repo resmi pkg.cloudflare.com dengan keyring
sudo mkdir -p --mode=0755 /usr/share/keyrings
curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg | sudo tee /usr/share/keyrings/cloudflare-main.gpg >/dev/null
echo 'deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main' | sudo tee /etc/apt/sources.list.d/cloudflared.list
sudo apt-get update && sudo DEBIAN_FRONTEND=noninteractive apt-get install -y cloudflared
# RHEL: curl -fsSL https://pkg.cloudflare.com/cloudflared-ascii.repo | sudo tee /etc/yum.repos.d/cloudflared.repo && sudo dnf install -y cloudflared
sudo cloudflared service install <TUNNEL_TOKEN>
systemctl status cloudflared --no-pager -l | head -n 15; journalctl -u cloudflared -n 50 --no-pager
```

Public hostname di dashboard diarahkan ke `http://localhost:<port>`. Error 502 dari tunnel = service lokal mati/port salah. Setelah tunnel jalan, port 80/443 bisa ditutup di firewall (konfirmasi user).

## Email DNS

- SPF: `v=spf1 mx include:<provider> -all` (maks 10 DNS lookup; `~all` softfail saat transisi).
- DKIM: TXT `<selector>._domainkey.<domain>` dari provider/OpenDKIM. Cek: `dig +short TXT <selector>._domainkey.<domain>`.
- DMARC: TXT `_dmarc.<domain>` mulai `v=DMARC1; p=none; rua=mailto:dmarc@<domain>`, lalu naik ke `quarantine`/`reject`.
- PTR (reverse DNS) IP server = hostname mail; diatur di panel VPS/provider: `dig +short -x <IP>`.
- Port 25 keluar sering diblok provider cloud.

## Resolver di server

```bash
resolvectl status --no-pager | head -n 30; ls -l /etc/resolv.conf
resolvectl query <domain>; getent hosts <domain>
```

- Ubuntu: `/etc/resolv.conf` symlink ke `/run/systemd/resolve/stub-resolv.conf` (127.0.0.53). Ubah DNS lewat netplan (`nameservers:`) atau drop-in `/etc/systemd/resolved.conf.d/dns.conf` berisi `[Resolve]` + `DNS=1.1.1.1 9.9.9.9`, lalu `systemctl restart systemd-resolved`.
- RHEL: NetworkManager: `nmcli con mod <con> ipv4.dns "1.1.1.1 9.9.9.9" ipv4.ignore-auto-dns yes && nmcli con up <con>`.
- Cek juga `/etc/hosts` (override lama) dan firewall yang blok UDP/TCP 53 keluar.

## Masalah umum

| Gejala                                           | Penyebab                                                   | Perbaikan                                                    |
| ------------------------------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------ |
| Domain masih ke IP lama                          | TTL/cache, atau NS di registrar bukan provider yang diedit | `dig NS`, edit di provider yang benar, tunggu TTL            |
| Certbot gagal `unauthorized`/`NXDOMAIN`          | A/AAAA salah, AAAA ke IP lain, CAA blok                    | Perbaiki record, hapus AAAA salah, tambah CAA letsencrypt    |
| `Temporary failure in name resolution` di server | resolv.conf rusak / resolved mati                          | `systemctl status systemd-resolved`, set DNS seperti di atas |
| Email ditolak / spam                             | SPF/DKIM/DMARC/PTR kurang                                  | Lengkapi record, cek header `Authentication-Results`         |

## Verifikasi

```bash
dig +short A <domain> @1.1.1.1; dig +short A <domain> @8.8.8.8
curl -sS -o /dev/null -w '%{http_code} %{remote_ip}\n' https://<domain>/
echo | openssl s_client -connect <domain>:443 -servername <domain> 2>/dev/null | openssl x509 -noout -issuer -enddate
```

## Jangan / hati-hati

- Perubahan DNS/nameserver/DNSSEC/SSL mode berdampak ke seluruh domain (termasuk email): jelaskan dampak dan minta izin user.
- Jangan proxy (orange) record MX/mail/SSH.
- Jangan hapus record yang tidak dipahami (verifikasi, DKIM) tanpa tanya.
- Jangan tulis API token/tunnel token ke file world-readable atau log.
