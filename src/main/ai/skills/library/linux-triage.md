---
name: linux-triage
title: Triage awal server Linux
description: Server lambat, hang, down, tidak bisa diakses atau masalah belum jelas; checklist 60 detik untuk load, CPU, RAM, disk, log error, service gagal, port.
tags:
  [
    triage,
    slow,
    lambat,
    down,
    hang,
    load average,
    iowait,
    steal,
    dmesg,
    journalctl,
    systemctl failed,
    unknown,
    first response,
    health check
  ]
---

# Triage awal server Linux

## Kapan dipakai

- Laporan samar: "server lambat", "web down", "tidak bisa login", "ada yang aneh".
- Sebelum memilih skill spesifik. Skill ini mengumpulkan fakta, lalu menunjuk ke skill berikutnya.

Metode: **kumpulkan fakta → bentuk hipotesis → verifikasi → baru ubah sesuatu**. Jangan restart/hapus apa pun sebelum ada bukti. Catat jam kejadian; korelasikan dengan log di jam itu.

## Cek cepat (hanya baca)

Jalankan berurutan; semuanya aman dan outputnya kecil.

```bash
# 0. Identitas & distro
hostname; . /etc/os-release && echo "$PRETTY_NAME"; uname -r; nproc
# 1. Uptime & load (bandingkan dengan nproc)
uptime
# 2. Pesan kernel terbaru (OOM, I/O error, disk, NIC, segfault)
dmesg -T 2>/dev/null | tail -n 30 || journalctl -k -n 30 --no-pager
# 3. Error sejak boot
journalctl -p err -b -n 40 --no-pager
# 4. Memori & swap
free -h
# 5. Disk & inode
df -hT -x tmpfs -x devtmpfs -x overlay -x squashfs; df -i -x tmpfs -x devtmpfs -x squashfs | awk 'NR==1 || $5+0>80'
# 6. Proses teratas (CPU), plus snapshot iowait/steal di header
top -bn1 -o %CPU | head -n 20
ps -eo pid,user,%mem,rss,cmd --sort=-%mem | head -n 10
# 7. vmstat 5 sampel: r (antrian run), b (blocked I/O), si/so (swap), wa, st
vmstat 1 5
# 8. Port yang listen
ss -tlnp | head -n 40
# 9. Service gagal
systemctl --failed --no-pager
# 10. Login & perubahan terbaru
last -n 10 -a 2>/dev/null | head -n 12; who
ls -lt /etc | head -n 10
grep -hE ' (install|upgrade|remove) ' /var/log/dpkg.log 2>/dev/null | tail -n 15   # Debian/Ubuntu
dnf history list 2>/dev/null | head -n 10                                       # RHEL family
```

## Membaca hasil

**Load average** = rata-rata jumlah proses runnable + yang menunggu I/O (state D) selama 1/5/15 menit.

- Bandingkan dengan `nproc`. Load 4 di 4 core = penuh; load 12 di 4 core = antre 3x.
- 1 menit >> 15 menit: masalah baru mulai. 15 menit tinggi tapi 1 menit turun: sedang pulih.
- Load tinggi tapi `%us`/`%sy` rendah: biasanya **iowait** (proses state D menunggu disk/NFS).

**Baris `%Cpu(s)` di top:**

- `us` tinggi → aplikasi user (cek proses teratas).
- `sy` tinggi → kernel: banyak syscall, context switch, atau tekanan memori.
- `wa` (iowait) > ~10-20% konsisten → disk lambat/penuh antrean → skill `memory-cpu-performance` (iostat) dan `disk-storage`.
- `st` (steal) > ~5-10% → host VM overcommit/CPU credit habis (burstable instance). Bukan bisa diperbaiki di dalam VM; resize/pindah instance.
- `si` softirq tinggi → trafik jaringan berat.

**free -h:** lihat kolom `available`, bukan `free`. Cache Linux normal memakan "free". Masalah jika `available` kecil dan swap terus bertambah atau `vmstat` si/so tidak nol terus-menerus.

**dmesg:** cari `Out of memory`, `oom-kill`, `I/O error`, `EXT4-fs error`, `XFS ... corruption`, `blk_update_request`, `nf_conntrack: table full`, `link is down`, `segfault`, `hung_task`.

**ss -tlnp:** service listen di `127.0.0.1` hanya bisa diakses lokal; `0.0.0.0`/`[::]` dari luar. Service yang seharusnya ada tapi tidak listen = service mati atau salah config.

## Cek tambahan sesuai gejala

```bash
# Proses state D (menunggu I/O)
ps -eo state,pid,cmd | awk '$1=="D"' | head -n 20
# Jumlah koneksi per state (banyak TIME_WAIT/SYN-RECV?)
ss -s
# Waktu & sinkronisasi (TLS/token error sering karena jam salah)
timedatectl status --no-pager | head -n 8
# Reboot terakhir & apakah reboot dibutuhkan
who -b; [ -f /var/run/reboot-required ] && cat /var/run/reboot-required; needs-restarting -r 2>/dev/null
# Log aplikasi tertentu
journalctl -u <service> -n 100 --no-pager --since "1 hour ago"
```

## Memilih skill berikutnya

| Temuan                                                              | Skill berikut                                                                 |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `No space left on device`, df >90%, inode penuh                     | `disk-storage`                                                                |
| OOM di dmesg, available rendah, swap penuh, CPU/load tinggi, iowait | `memory-cpu-performance`                                                      |
| `systemctl --failed` ada isinya, service crash loop                 | `systemd-services`                                                            |
| Error apt/dnf, dpkg lock, NO_PUBKEY                                 | `package-management`                                                          |
| Login asing, proses aneh, CPU 100% oleh binary tak dikenal          | `ssh-access-security`                                                         |
| Port tidak bisa diakses dari luar, timeout, DNS                     | `firewall-network`                                                            |
| 502/504 dari web server                                             | cek upstream service dulu (`systemd-services`), lalu skill web server terkait |

## Masalah umum

- Load tinggi, CPU idle → iowait/proses D → cek `iostat -xz 1 3`, disk penuh, NFS hang.
- SSH sangat lambat login tapi server sehat → reverse DNS (`UseDNS no`) atau disk `/` penuh (pam/lastlog gagal tulis).
- Semua tampak normal tapi web down → service mati/listen di alamat salah, atau firewall/security group.
- `fork: Cannot allocate memory` / `Resource temporarily unavailable` → RAM habis atau limit proses (nproc/pids) → `memory-cpu-performance`.
- Jam kacau, error TLS/`certificate not yet valid` → `timedatectl set-ntp true`.
- `Read-only file system` → kernel me-remount ro karena error FS; lihat dmesg, jangan paksa remount rw tanpa fsck; laporkan ke user.

## Verifikasi

Setelah tindakan apa pun: ulangi `uptime`, `free -h`, `df -h`, `systemctl --failed --no-pager`, dan uji fungsi nyata (mis. `curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1`).

## Jangan / hati-hati

- Jangan reboot sebagai langkah pertama: bukti (proses, dmesg, state) hilang. Tanyakan user dulu.
- Jangan `kill -9` proses database/aplikasi tanpa izin.
- Jangan jalankan perintah interaktif (`top` tanpa `-b`, `htop`, `less`, editor).
- Laporkan fakta beserta angka (load X di N core, disk Y%) sebelum menyarankan perbaikan.
