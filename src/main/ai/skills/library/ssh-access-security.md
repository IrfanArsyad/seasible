---
name: ssh-access-security
title: SSH, akses & keamanan server
description: Hardening SSH, user sudo, fail2ban, brute force, update keamanan otomatis, audit user/key/cron/port, curiga diretas, crypto miner, respons insiden.
tags:
  [
    ssh,
    sshd,
    hardening,
    permitrootlogin,
    passwordauthentication,
    authorized_keys,
    sudo,
    visudo,
    fail2ban,
    unban,
    brute force,
    'failed password',
    audit,
    compromise,
    hacked,
    malware,
    miner,
    cryptominer,
    incident response,
    security
  ]
---

# SSH, akses & keamanan server

## Kapan dipakai

- Mengamankan server baru, membuat user admin, memasang fail2ban.
- Banyak `Failed password` di log, user tidak bisa login, curiga server diretas (CPU 100% proses asing, trafik keluar aneh, file baru di /tmp).

**Aturan utama**: Seasible sendiri terhubung lewat SSH. Jangan pernah memutus akses sendiri. Sebelum mengubah sshd/firewall: pastikan ada login key yang berfungsi untuk user yang dipakai, sesi saat ini tetap terbuka, `sshd -t` lolos, dan uji koneksi baru setelah reload.

## Cek cepat (hanya baca)

```bash
. /etc/os-release; echo "$PRETTY_NAME"
sshd -T 2>/dev/null | grep -Ei '^(port|permitrootlogin|passwordauthentication|kbdinteractiveauthentication|pubkeyauthentication|allowusers|allowgroups) '
ls -l /etc/ssh/sshd_config.d/ 2>/dev/null
awk -F: '$3==0 {print "UID0:",$1}' /etc/passwd
awk -F: '$7 !~ /(nologin|false|sync|halt|shutdown)$/ {print $1,$3,$6,$7}' /etc/passwd
getent group sudo wheel; ls -l /etc/sudoers.d/
for h in /root /home/*; do f="$h/.ssh/authorized_keys"; [ -f "$f" ] && echo "== $f" && awk '{print $1, $NF}' "$f"; done
last -n 15 -a | head -n 16
journalctl -u ssh -u sshd --since "24 hours ago" --no-pager | grep -cE 'Failed password|Invalid user'
journalctl -u ssh -u sshd --since "7 days ago" --no-pager | grep 'Accepted' | tail -n 15
ss -tulnp | head -n 40
```

Nama service: `ssh` di Debian/Ubuntu, `sshd` di RHEL family.

## Hardening SSH

1. Pastikan login key berfungsi untuk user non-root yang punya sudo (lihat bagian user).
2. Tulis drop-in. Di sshd **nilai pertama yang ditemukan menang**, dan cloud-init sering membuat `50-cloud-init.conf` (`PasswordAuthentication yes`), jadi beri nomor lebih kecil:

```bash
cp -a /etc/ssh/sshd_config /etc/ssh/sshd_config.bak.$(date +%F-%H%M%S)
grep -q '^Include /etc/ssh/sshd_config.d' /etc/ssh/sshd_config || echo "WARNING: tidak ada Include drop-in"
cat > /etc/ssh/sshd_config.d/10-hardening.conf <<'EOF'
PermitRootLogin prohibit-password
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
MaxAuthTries 4
LoginGraceTime 30
X11Forwarding no
EOF
sshd -t && echo CONFIG_OK
sshd -T | grep -Ei '^(permitrootlogin|passwordauthentication) '
systemctl reload ssh 2>/dev/null || systemctl reload sshd
```

3. Uji koneksi SSH **baru** (sesi lain) sebelum menutup sesi lama.

- `PermitRootLogin no` hanya bila user sudo non-root sudah terbukti bisa login + sudo.
- Ganti port: RHEL dengan SELinux butuh `semanage port -a -t ssh_port_t -p tcp 2222`; buka port baru di firewall & security group **sebelum** reload. Ubuntu 24.04+ memakai socket activation (`ssh.socket`): setelah ubah Port jalankan `systemctl daemon-reload && systemctl restart ssh.socket`.

## User sudo

```bash
U=deploy
id "$U" >/dev/null 2>&1 || useradd -m -s /bin/bash "$U"
usermod -aG sudo "$U" 2>/dev/null || usermod -aG wheel "$U"     # Debian/Ubuntu: sudo, RHEL: wheel
install -d -m 700 -o "$U" -g "$U" /home/$U/.ssh
echo 'ssh-ed25519 AAAA...kunci-publik... user@host' >> /home/$U/.ssh/authorized_keys
chown "$U:$U" /home/$U/.ssh/authorized_keys && chmod 600 /home/$U/.ssh/authorized_keys
# Sudo tanpa password (opsional, atas permintaan user): validasi dulu baru pasang
echo "$U ALL=(ALL) NOPASSWD:ALL" > /tmp/sudo-$U && visudo -cf /tmp/sudo-$U && install -m 440 /tmp/sudo-$U /etc/sudoers.d/$U
visudo -c
```

Nama file di `/etc/sudoers.d/` tidak boleh mengandung titik atau berakhiran `~` (diabaikan).

## fail2ban

```bash
DEBIAN_FRONTEND=noninteractive apt-get install -y fail2ban      # Debian/Ubuntu
dnf install -y epel-release && dnf install -y fail2ban           # RHEL family (EPEL)
cat > /etc/fail2ban/jail.local <<'EOF'
[DEFAULT]
bantime = 1h
findtime = 10m
maxretry = 5
ignoreip = 127.0.0.1/8 ::1
backend = systemd

[sshd]
enabled = true
EOF
fail2ban-client -t && systemctl enable --now fail2ban && systemctl restart fail2ban
fail2ban-client status sshd
```

- Tambahkan IP admin/kantor ke `ignoreip` agar tidak terkunci.
- `backend = systemd` penting di Debian 12+ (tanpa rsyslog, `/var/log/auth.log` tidak ada).
- Unban: `fail2ban-client set sshd unbanip 203.0.113.4`. Cek apakah IP diblokir: `fail2ban-client status sshd | grep -A2 'Banned'`.

## Update keamanan otomatis

Lihat skill `package-management` (unattended-upgrades / dnf-automatic). Cek reboot tertunda: `/var/run/reboot-required`, `needs-restarting -r`.

## Audit tanda kompromi (hanya baca)

```bash
ps -eo pid,user,%cpu,etime,cmd --sort=-%cpu | head -n 15
ls -l /proc/*/exe 2>/dev/null | grep -E '/tmp/|/dev/shm/|/var/tmp/|\(deleted\)' | head
ls -la /tmp /var/tmp /dev/shm | head -n 40
find /tmp /var/tmp /dev/shm -type f -perm -u+x 2>/dev/null | head
cat /etc/ld.so.preload 2>/dev/null                       # biasanya tidak ada
ls -la /etc/cron.d /var/spool/cron /var/spool/cron/crontabs 2>/dev/null
for u in $(cut -d: -f1 /etc/passwd); do c=$(crontab -l -u "$u" 2>/dev/null | grep -v '^#'); [ -n "$c" ] && echo "== $u" && echo "$c"; done
find /etc/systemd/system /usr/lib/systemd/system /lib/systemd/system -name '*.service' -mtime -14 2>/dev/null | head
find / -xdev -name authorized_keys -mtime -14 2>/dev/null
ss -tanp state established | head -n 30                  # koneksi keluar ke port 3333/4444/14444 = mining pool
debsums -s 2>&1 | head   # Debian (paket debsums);  RHEL: rpm -Va 2>/dev/null | grep '^..5' | head
```

Tanda kuat: proses nama acak/menyamar (`kworkerds`, `.x`, `[kthreadd]` dengan exe di /tmp), CPU 100% oleh user www-data/redis/postgres, cron yang `curl|sh`, key asing di authorized_keys, user UID 0 tambahan, `ld.so.preload` berisi library, binary sistem (ps/ss/top) diubah.

## Respons insiden (urutan)

Hentikan perbaikan otomatis dan **laporkan ke user dulu**; ini keputusan pemilik server.

1. **Isolasi**: batasi akses jaringan ke IP admin saja (security group/firewall), jangan matikan server bila bukti dibutuhkan; ambil snapshot disk lewat provider.
2. **Simpan bukti** sebelum mengubah apa pun:

```bash
D=/root/ir-$(date +%F-%H%M%S); mkdir -p "$D"
ps auxwwf > "$D/ps.txt"; ss -tanup > "$D/ss.txt"; last -F > "$D/last.txt"
journalctl --since "14 days ago" --no-pager > "$D/journal.txt"
cp -a /etc/passwd /etc/shadow /etc/crontab /etc/cron.d /var/spool/cron "$D/" 2>/dev/null
tar czf "$D.tgz" -C /root "$(basename "$D")" && ls -lh "$D.tgz"
```

3. **Hentikan** proses jahat & persistence (cron, unit, key) — hanya setelah bukti tersimpan dan user setuju.
4. **Rotasi kredensial** dari mesin bersih: SSH key, password user, token API, password DB, cloud access key, secret di `.env`.
5. **Bangun ulang** dari image bersih + restore data dari backup sebelum kompromi. Server yang sudah root-compromised tidak bisa dipercaya walau "sudah dibersihkan".
6. Tutup celah masuk (password lemah, aplikasi/plugin usang, port DB/Redis terbuka publik), lalu hardening.

## Masalah umum

| Gejala                                     | Penyebab                                                    | Perbaikan                                                                            |
| ------------------------------------------ | ----------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `Permission denied (publickey)`            | key salah, izin `.ssh` terlalu longgar, home group-writable | `chmod 700 ~/.ssh; chmod 600 authorized_keys; chmod go-w ~`, cek `journalctl -u ssh` |
| Password masih diterima setelah hardening  | file drop-in lain (50-cloud-init) menang                    | `sshd -T                                                                             | grep passwordauth`, nomori drop-in lebih kecil |
| `sshd -t` error `Bad configuration option` | typo/opsi usang                                             | perbaiki sebelum reload                                                              |
| Tiba-tiba tidak bisa SSH dari IP sendiri   | fail2ban ban                                                | unban via console/IP lain, tambah `ignoreip`                                         |
| Ribuan `Invalid user`                      | brute force internet                                        | fail2ban + key-only; bukan kompromi bila tak ada `Accepted` asing                    |
| SELinux menolak key (RHEL)                 | context salah                                               | `restorecon -Rv ~/.ssh`                                                              |

## Verifikasi

```bash
sshd -T | grep -Ei '^(permitrootlogin|passwordauthentication|pubkeyauthentication) '
systemctl is-active ssh 2>/dev/null || systemctl is-active sshd
fail2ban-client status sshd | head -n 10
```

Plus satu login SSH baru yang berhasil.

## Jangan / hati-hati

- Jangan matikan PasswordAuthentication/root login sebelum login key + sudo user lain terbukti berjalan.
- Jangan restart sshd bila `sshd -t` gagal; restart dengan config rusak = terkunci.
- Jangan hapus authorized_keys/user tanpa konfirmasi; bisa jadi milik tim.
- Jangan "bersihkan" server yang diretas lalu lanjut produksi tanpa persetujuan user; rekomendasikan rebuild.
- Jangan tampilkan isi private key, `/etc/shadow`, atau secret di output.
