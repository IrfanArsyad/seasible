---
name: disk-storage
title: Disk penuh, inode, LVM, mount & swap
description: Disk penuh atau "No space left on device", inode habis, file terhapus masih terbuka, log membengkak, perluas disk/LVM setelah resize cloud, mount disk baru, swap.
tags:
  [
    disk,
    storage,
    'no space left on device',
    inode,
    df,
    du,
    lsof,
    journald,
    logrotate,
    docker prune,
    lvm,
    growpart,
    resize2fs,
    xfs_growfs,
    fstab,
    mount,
    swap
  ]
---

# Disk penuh, inode, LVM, mount & swap

## Kapan dipakai

- Error `No space left on device`, aplikasi gagal tulis, DB berhenti, apt/dnf gagal.
- `df` menunjukkan ruang tersisa tapi tetap gagal tulis (inode habis).
- Setelah disk diperbesar di panel cloud, menambah disk baru, atau perlu swap.

## Cek cepat (hanya baca)

```bash
df -hT -x tmpfs -x devtmpfs -x squashfs -x overlay
df -i -x tmpfs -x devtmpfs -x squashfs
lsblk -o NAME,SIZE,FSTYPE,TYPE,MOUNTPOINTS
# Direktori terbesar di satu filesystem (-x = tidak menyeberang mount)
du -xh --max-depth=1 / 2>/dev/null | sort -rh | head -n 15
du -xh --max-depth=2 /var 2>/dev/null | sort -rh | head -n 15
# File terhapus tapi masih dipegang proses (ruang belum kembali)
lsof -nP +L1 2>/dev/null | awk 'NR==1 || $7>10485760' | head -n 20
# Pemakai besar umum
journalctl --disk-usage
du -sh /var/log /var/cache/apt /var/cache/dnf /var/lib/docker /var/lib/containerd /tmp 2>/dev/null
# Inode: direktori dengan file terbanyak
for d in /var /tmp /home /usr; do printf '%s ' "$d"; find "$d" -xdev 2>/dev/null | wc -l; done
```

## Membebaskan ruang (urut dari paling aman)

```bash
# Journald: batasi ukuran
journalctl --vacuum-size=200M
# Permanen: SystemMaxUse=500M di drop-in
mkdir -p /etc/systemd/journald.conf.d
cat > /etc/systemd/journald.conf.d/size.conf <<'EOF'
[Journal]
SystemMaxUse=500M
EOF
systemctl restart systemd-journald

# Cache paket
apt-get clean                       # Debian/Ubuntu
dnf clean all                       # RHEL family

# Kernel lama
DEBIAN_FRONTEND=noninteractive apt-get autoremove --purge -y   # Debian/Ubuntu
dnf remove -y $(dnf repoquery --installonly --latest-limit=-2 -q)   # RHEL: sisakan 2 kernel terbaru

# Log rotasi lama yang sudah dikompres
find /var/log -type f \( -name '*.gz' -o -name '*.[0-9]' \) -mtime +7 -print | head -n 20   # lihat dulu
find /var/log -type f \( -name '*.gz' -o -name '*.[0-9]' \) -mtime +7 -delete
```

**File log aktif yang besar**: jangan `rm` (proses tetap memegang inode, ruang tidak kembali). Kosongkan isinya:

```bash
truncate -s 0 /var/log/app/huge.log
```

**Deleted-but-open** (dari `lsof +L1`): restart/reload service pemiliknya (`systemctl restart <svc>`), atau sebagai darurat kosongkan via fd: `: > /proc/<PID>/fd/<FD>` (tanya user dulu).

### Docker

```bash
docker system df
docker image prune -f              # image dangling saja, aman
docker builder prune -f            # build cache
# Log container membengkak
du -sh /var/lib/docker/containers/*/*-json.log 2>/dev/null | sort -rh | head
```

- `docker system prune -a --volumes` **MENGHAPUS volume tak terpakai = data hilang**. Jangan tanpa izin eksplisit user.
- Batasi log permanen di `/etc/docker/daemon.json`: `{"log-driver":"json-file","log-opts":{"max-size":"50m","max-file":"3"}}` lalu `systemctl restart docker` (container ikut restart; hanya berlaku untuk container baru dibuat).

### Logrotate untuk log aplikasi

```bash
cat > /etc/logrotate.d/myapp <<'EOF'
/var/log/myapp/*.log {
    daily
    rotate 14
    compress
    delaycompress
    missingok
    notifempty
    copytruncate
}
EOF
logrotate -d /etc/logrotate.d/myapp 2>&1 | tail -n 20   # dry-run
```

## Memperluas disk setelah resize di cloud

```bash
lsblk; df -hT /
# 1) Perbesar partisi (paket: cloud-guest-utils di Debian/Ubuntu, cloud-utils-growpart di RHEL)
growpart /dev/sda 1            # NVMe: growpart /dev/nvme0n1 1  (spasi sebelum nomor partisi)
# 2a) Tanpa LVM: perbesar filesystem
resize2fs /dev/sda1            # ext4
xfs_growfs /                   # xfs: argumen = mount point
# 2b) Dengan LVM
pvresize /dev/sda3
lvextend -r -l +100%FREE /dev/mapper/ubuntu--vg-ubuntu--lv   # -r ikut resize filesystem
```

Ubuntu installer sering membuat LV hanya ~50% dari VG: cek `vgs` (kolom VFree) sebelum minta disk baru.
Jika kernel belum melihat ukuran baru: `echo 1 > /sys/class/block/sda/device/rescan`.

## Mount disk baru

```bash
lsblk -f                                   # pastikan disk KOSONG (tanpa FSTYPE/partisi)
mkfs.ext4 -L data /dev/sdb                 # DESTRUKTIF: hapus semua isi disk itu
mkdir -p /data
blkid /dev/sdb                             # ambil UUID
cp -a /etc/fstab /etc/fstab.bak.$(date +%F-%H%M%S)
echo 'UUID=<uuid> /data ext4 defaults,nofail 0 2' >> /etc/fstab
systemctl daemon-reload
mount -a && findmnt /data
```

Risiko fstab: entri salah (UUID typo, fs tidak ada) bisa membuat boot masuk emergency mode dan server tidak bisa SSH. Selalu pakai UUID (bukan /dev/sdX yang bisa berubah), `nofail` untuk disk non-root, dan uji `mount -a` + `findmnt --verify` sebelum reboot.

## Swap file

```bash
swapon --show; free -h
fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
chmod 600 /swapfile
mkswap /swapfile && swapon /swapfile
grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
sysctl vm.swappiness=10; echo 'vm.swappiness=10' > /etc/sysctl.d/99-swappiness.conf
```

Btrfs butuh langkah khusus (`btrfs filesystem mkswapfile`); XFS lama kadang menolak file `fallocate` → pakai `dd`.

## Masalah umum

| Gejala                             | Penyebab                                                    | Perbaikan                                                                                          |
| ---------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `No space left on device`, df 100% | log/cache/docker/backup                                     | du per direktori, bersihkan sesuai bagian di atas                                                  |
| `No space left` tapi df ada sisa   | inode habis (banyak file kecil: session, cache, mail queue) | `df -i`, cari direktori dengan file terbanyak, hapus file lama dengan `find ... -mtime +N -delete` |
| df penuh tapi du jauh lebih kecil  | file terhapus masih terbuka                                 | `lsof +L1`, restart service pemilik                                                                |
| df penuh tapi du kecil, tanpa lsof | data tersembunyi di bawah mount point                       | `mount --bind / /mnt/root && du -xh --max-depth=1 /mnt/root`                                       |
| Disk sudah diperbesar, df tetap    | partisi/FS belum di-grow                                    | growpart + resize2fs/xfs_growfs/lvextend -r                                                        |
| Boot ke emergency mode             | fstab salah                                                 | lewat console provider: perbaiki/komentari baris, `mount -a`                                       |
| 5% ruang "hilang" di ext4          | reserved blocks root                                        | `tune2fs -m 1 /dev/sdX` (hanya untuk disk data)                                                    |

## Verifikasi

```bash
df -h /; df -i /; findmnt --verify 2>&1 | tail -n 5; swapon --show
```

Uji aplikasi bisa menulis lagi (mis. cek service yang tadi gagal: `systemctl status <svc> --no-pager -l`).

## Jangan / hati-hati

- Jangan `rm -rf` di `/var/lib/*` (mysql, postgresql, docker) atau `/var/lib/dpkg`/`rpm` untuk cari ruang.
- Jangan hapus file log yang sedang ditulis; pakai `truncate`.
- `mkfs`, `prune --volumes`, `lvreduce`, mengubah partisi: destruktif → minta konfirmasi user, sarankan snapshot dulu.
- Jangan resize2fs pada XFS (dan XFS tidak bisa dikecilkan).
