---
name: firewall-network
title: Firewall & jaringan
description: Port tidak bisa diakses, connection refused/timeout, ufw/firewalld/nftables, Docker menembus ufw, security group cloud, DNS gagal, routing, MTU, IPv6.
tags:
  [
    firewall,
    ufw,
    firewalld,
    iptables,
    nftables,
    docker-user,
    security group,
    port,
    'connection refused',
    'connection timed out',
    timeout,
    network,
    dns,
    dig,
    curl,
    nc,
    ss,
    mtr,
    traceroute,
    mtu,
    ipv6,
    routing,
    conntrack
  ]
---

# Firewall & jaringan

## Kapan dipakai

- Service jalan tapi tidak bisa diakses dari luar, `Connection refused`, `timed out`, situs hanya bisa dibuka dari server itu sendiri.
- Membuka/menutup port, mengaktifkan firewall, Docker port terbuka ke publik padahal ufw deny.
- DNS tidak resolve, koneksi keluar gagal, koneksi besar macet (MTU), masalah IPv6.

## Cek cepat (hanya baca)

```bash
ip -br addr; ip route; ip -6 route | head -n 5
ss -tulnp | head -n 40
command -v ufw >/dev/null && ufw status verbose
systemctl is-active firewalld 2>/dev/null && firewall-cmd --list-all
nft list ruleset 2>/dev/null | head -n 80
iptables -S 2>/dev/null | head -n 40
resolvectl status 2>/dev/null | head -n 20 || cat /etc/resolv.conf
getent hosts example.com; curl -sS -o /dev/null -w '%{http_code} %{time_total}s\n' -m 10 https://example.com
```

## Diagnosis berlapis (dari dalam ke luar)

1. **Service listen?** `ss -tlnp | grep ':<port>'`. Tidak ada → service mati/port salah (skill `systemd-services`).
2. **Alamat listen**: `127.0.0.1:3000` / `[::1]` hanya lokal; `0.0.0.0` / `*` / `[::]` semua interface. Aplikasi di 127.0.0.1 sebaiknya diakses lewat reverse proxy, bukan dibuka ke publik.
3. **Uji lokal**: `curl -sv -m 5 http://127.0.0.1:<port>/ -o /dev/null 2>&1 | tail -n 15`.
4. **Uji via IP publik dari server**: `curl -sv -m 5 http://<ip-publik>:<port>/ -o /dev/null 2>&1 | tail -n 5` (beberapa cloud tidak mendukung hairpin; hasil gagal di sini belum tentu masalah).
5. **Firewall host** (ufw/firewalld/nftables) — lihat bagian di bawah.
6. **Firewall di luar VM**: security group (AWS), VPC firewall (GCP), NSG (Azure), Cloud Firewall (DigitalOcean/Hetzner). Tidak terlihat dari dalam VM; minta user cek panel provider.
7. **Uji dari luar** (host lain): `nc -zv -w 5 <ip> <port>`.

Membaca hasil: **refused** = paket sampai host tapi tidak ada listener (atau REJECT). **timeout** = paket di-DROP (firewall host, security group, routing) atau host mati.

## ufw (Ubuntu/Debian)

```bash
ufw allow OpenSSH            # atau: ufw allow 22/tcp  (port SSH aktual!) — SELALU sebelum enable
ufw default deny incoming; ufw default allow outgoing
ufw allow 'Nginx Full'       # profil: ufw app list
ufw allow 443/tcp
ufw allow from 203.0.113.10 to any port 5432 proto tcp
ufw limit 22/tcp             # rate-limit brute force
ufw --force enable           # tanpa --force, ufw meminta konfirmasi (y/n)
ufw status numbered
ufw --force delete 5         # hapus rule nomor 5 (cek nomor dulu; nomor bergeser setelah hapus)
```

IPv6 ikut diatur bila `IPV6=yes` di `/etc/default/ufw` (default).

## firewalld (RHEL family)

```bash
firewall-cmd --get-active-zones
firewall-cmd --zone=public --list-all
firewall-cmd --permanent --zone=public --add-service=https
firewall-cmd --permanent --zone=public --add-port=8080/tcp
firewall-cmd --permanent --zone=public --add-rich-rule='rule family="ipv4" source address="203.0.113.10/32" port port="5432" protocol="tcp" accept'
firewall-cmd --permanent --zone=public --remove-port=8080/tcp
firewall-cmd --reload && firewall-cmd --zone=public --list-all
```

Tanpa `--permanent` perubahan hilang saat reload/reboot; dengan `--permanent` baru aktif setelah `--reload`. Pastikan interface ada di zona yang benar.
RHEL + SELinux: port non-standar untuk service juga perlu `semanage port -a -t http_port_t -p tcp 8080`.

## iptables / nftables

- Distro modern memakai backend nftables; `iptables` adalah lapisan kompatibilitas (`iptables -V` menampilkan `nf_tables`).
- Baca: `nft list ruleset`, `iptables -L INPUT -n -v --line-numbers | head -n 30` (kolom pkts menunjukkan rule yang kena).
- Jangan campur ufw/firewalld dengan rule iptables manual; rule manual hilang saat reboot kecuali disimpan (`netfilter-persistent save` di Debian/Ubuntu).

## Docker menembus ufw/firewalld

Port yang dipublish (`-p 5432:5432`) di-DNAT Docker di chain nat/FORWARD sebelum rule INPUT ufw, jadi **terbuka ke internet walau ufw deny**.
Perbaikan (prioritas):

1. Publish hanya ke loopback dan akses lewat reverse proxy: `-p 127.0.0.1:8080:80` / di compose `"127.0.0.1:8080:80"`.
2. Jangan publish port DB/Redis sama sekali; gunakan network internal Docker.
3. Filter di chain `DOCKER-USER` (dievaluasi sebelum rule Docker), contoh hanya izinkan satu IP ke port container 5432:

```bash
iptables -I DOCKER-USER -i eth0 ! -s 203.0.113.10 -p tcp -m conntrack --ctorigdstport 5432 --ctdir ORIGINAL -j DROP
```

Rule ini tidak persisten; simpan via netfilter-persistent atau unit systemd. Ganti `eth0` dengan interface publik (`ip -br link`).
Cek eksposur: `ss -tlnp | grep docker-proxy` dan `docker ps --format '{{.Names}} {{.Ports}}'`.

## DNS, routing, MTU

```bash
dig +short A example.com; dig +short AAAA example.com; dig @1.1.1.1 +short example.com
resolvectl query example.com 2>/dev/null
ip route get 1.1.1.1
mtr -rwnc 10 example.com              # mode report, non-interaktif
traceroute -n -T -p 443 example.com   # TCP traceroute (butuh root)
ping -c 3 -M do -s 1472 example.com   # 1472+28=1500; gagal = MTU path lebih kecil
openssl s_client -connect example.com:443 -servername example.com </dev/null 2>/dev/null | openssl x509 -noout -subject -dates
```

Gejala MTU: koneksi terbentuk, request kecil OK, tapi TLS handshake/transfer besar menggantung (umum di VPN, WireGuard, PPPoE). Turunkan MTU interface tunnel atau aktifkan MSS clamping.

## IPv6 gotchas

- Domain punya AAAA tapi service/firewall/security group tidak menerima IPv6 → sebagian klien gagal; Let's Encrypt HTTP-01 juga memvalidasi via IPv6 bila AAAA ada. Perbaiki listen `[::]:80` dan buka rule v6, atau hapus AAAA.
- Server tanpa IPv6 yang berfungsi tapi resolver memberi AAAA → apt/curl menggantung: `curl -4`, `apt-get -o Acquire::ForceIPv4=true update`.
- Security group cloud mengatur IPv4 dan IPv6 terpisah (`::/0`).

## Masalah umum

| Gejala                                              | Penyebab                              | Perbaikan                                                                         |
| --------------------------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------- |
| Lokal OK, dari luar timeout                         | ufw/firewalld atau security group     | buka port di firewall host dan panel cloud                                        |
| Dari luar `refused`                                 | listen di 127.0.0.1 atau service mati | ubah bind ke 0.0.0.0 / pakai reverse proxy                                        |
| Port DB terbuka publik walau ufw deny               | Docker publish                        | bind 127.0.0.1 / DOCKER-USER                                                      |
| `Temporary failure in name resolution`              | resolver mati/salah                   | `resolvectl status`, `systemctl restart systemd-resolved`, cek `/etc/resolv.conf` |
| Kirim email port 25 timeout                         | diblokir provider cloud               | pakai port 587 relay / minta unblock                                              |
| `nf_conntrack: table full, dropping packet` (dmesg) | trafik/koneksi tinggi                 | naikkan `net.netfilter.nf_conntrack_max` via sysctl.d                             |
| SSH putus setelah `ufw enable`                      | lupa allow SSH                        | console provider: `ufw allow 22/tcp` atau `ufw disable`                           |
| Perubahan firewalld hilang setelah reboot           | lupa `--permanent`                    | ulangi dengan `--permanent` + `--reload`                                          |

## Verifikasi

```bash
ss -tlnp | grep ':<port>'
ufw status numbered 2>/dev/null || firewall-cmd --list-all
curl -sS -o /dev/null -w '%{http_code}\n' -m 5 http://127.0.0.1:<port>/
```

Minta user (atau host lain) menguji dari luar: `nc -zv -w 5 <ip> <port>` atau buka di browser.

## Jangan / hati-hati

- Sebelum `ufw enable`, `default deny`, menghapus rule, atau mengubah zona firewalld: pastikan port SSH aktual diizinkan (cek `sshd -T | grep ^port`). Terkunci = hanya bisa lewat console provider.
- Jangan `iptables -F` / `nft flush ruleset` di server remote (policy DROP + flush = terkunci, juga menghapus rule Docker).
- Jangan buka port DB (3306, 5432, 6379, 27017) ke `0.0.0.0/0`; batasi ke IP tertentu atau pakai SSH tunnel/VPN.
- Jangan menjalankan ufw dan firewalld bersamaan.
- Perubahan firewall berdampak ke semua user; jelaskan ke user apa yang dibuka/ditutup.
