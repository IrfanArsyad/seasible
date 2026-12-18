---
name: memory-cpu-performance
title: Memori, CPU & performa
description: RAM habis, OOM killer, proses mati mendadak, memory leak, swap penuh, CPU 100%, load tinggi, iowait, "too many open files", kapan scale up.
tags:
  [
    memory,
    ram,
    oom,
    oom-killer,
    'out of memory',
    'killed process',
    leak,
    swap,
    cpu,
    high load,
    iowait,
    vmstat,
    iostat,
    pidstat,
    iotop,
    ulimit,
    limitnofile,
    'too many open files',
    sysctl,
    performance
  ]
---

# Memori, CPU & performa

## Kapan dipakai

- Proses/DB mati mendadak, `Killed`, exit code 137, `Out of memory` di dmesg.
- Server lambat, load tinggi, CPU 100%, iowait tinggi, swap terus naik.
- Error `Too many open files`, `fork: Resource temporarily unavailable`.

## Cek cepat (hanya baca)

```bash
nproc; uptime; free -h; swapon --show
vmstat 1 5                      # r>nproc = CPU antre; b>0 = I/O blok; si/so>0 terus = swapping; wa, st
ps -eo pid,ppid,user,%cpu,%mem,rss,etime,cmd --sort=-%cpu | head -n 12
ps -eo pid,user,rss,vsz,etime,cmd --sort=-rss | head -n 12
# Bukti OOM
journalctl -k --no-pager | grep -iE 'out of memory|oom-kill|killed process' | tail -n 20
dmesg -T 2>/dev/null | grep -iE 'oom|killed process' | tail -n 10
# Kernel memory pressure (PSI) bila tersedia
cat /proc/pressure/memory /proc/pressure/cpu /proc/pressure/io 2>/dev/null
# Pemakaian per service (cgroup)
systemd-cgtop -b -n 1 --order=memory 2>/dev/null | head -n 15
```

Tools tambahan: paket `sysstat` (iostat, pidstat, sar) dan `iotop`:

```bash
DEBIAN_FRONTEND=noninteractive apt-get install -y sysstat iotop   # Debian/Ubuntu
dnf install -y sysstat iotop                                     # RHEL family
```

## Memori

- Lihat `available` di `free -h`. Buffer/cache bukan masalah.
- **OOM killer**: dmesg berisi `Out of memory: Killed process <pid> (<nama>)` + `oom_score_adj`. Container/systemd dengan `MemoryMax=` bisa kena OOM cgroup (`memory cgroup out of memory`) walaupun RAM host masih ada.
- Service yang dibunuh OOM di systemd: `systemctl status x` menunjukkan `Result: oom-kill` atau `status=9/KILL`.
- **Memory leak**: RSS proses naik terus seiring waktu tanpa turun. Pantau:

```bash
for i in 1 2 3 4 5 6; do ps -o pid,rss,etime,cmd -p <PID> | tail -n 1; sleep 10; done
pidstat -r -p <PID> 5 6
```

Mitigasi sementara: `MemoryMax=`/`MemoryHigh=` + `Restart=on-failure` di unit (lihat skill `systemd-services`); perbaikan sejati ada di aplikasi. Kebiasaan umum: PHP-FPM `pm.max_children` terlalu besar, Java `-Xmx` > RAM, worker Node/Python terlalu banyak, MySQL `innodb_buffer_pool_size` terlalu besar.

- **Hitung kapasitas**: total RSS worker × jumlah worker harus < RAM - (DB + OS ~ 300-500 MB).
- **Swap**: menyelamatkan dari OOM mendadak, tapi swapping aktif (si/so tinggi terus) = RAM kurang. Tambah swap via skill `disk-storage`; `vm.swappiness=10` untuk server.
- Lindungi proses penting dari OOM: drop-in unit `OOMScoreAdjust=-500` (jangan -1000 untuk aplikasi yang bisa leak).

## CPU & load

```bash
top -bn1 -o %CPU | head -n 20
pidstat -u 2 3 | tail -n 25          # rata-rata CPU per proses
mpstat -P ALL 1 2 | tail -n 20       # satu core 100% = aplikasi single-thread
ps -eLo pid,tid,%cpu,comm --sort=-%cpu | head -n 10   # thread terpanas
```

- `us` tinggi: aplikasi sibuk (traffic, loop, regex, crypto miner?). Proses tidak dikenal di /tmp, nama acak → skill `ssh-access-security`.
- `sy` tinggi: banyak syscall/context switch (`vmstat` kolom cs), atau reclaim memori.
- `st` tinggi: steal dari hypervisor / CPU credit habis (AWS t-series, dsb) → ganti tipe instance.
- Banyak proses yang sama (php-fpm, gunicorn) masing-masing kecil tapi total besar: cek jumlah worker dan traffic (`ss -s`, log akses).

## I/O

```bash
iostat -xz 1 3 | tail -n 25          # %util ~100 dan r_await/w_await tinggi = disk jenuh
pidstat -d 2 3 | tail -n 20          # proses penulis/pembaca terbesar
iotop -boPa -n 3 -d 2 | head -n 25   # batch mode, akumulasi
ps -eo state,pid,cmd | awk '$1=="D"' | head
```

Penyebab umum: backup/cron berat, DB tanpa index, swapping, log debug, disk cloud dengan IOPS kecil/burst habis. Turunkan prioritas job: `ionice -c3 nice -n19 <cmd>`.

## Limits

```bash
cat /proc/<PID>/limits | grep -iE 'open files|processes'
ls /proc/<PID>/fd | wc -l
cat /proc/sys/fs/file-nr               # dipakai / - / maks seluruh sistem
systemctl show <svc> -p LimitNOFILE -p TasksMax -p MemoryMax
```

- Untuk service systemd, `ulimit` dan `/etc/security/limits.conf` **tidak berlaku**; set di unit:

```bash
mkdir -p /etc/systemd/system/<svc>.service.d
cat > /etc/systemd/system/<svc>.service.d/limits.conf <<'EOF'
[Service]
LimitNOFILE=65535
EOF
systemctl daemon-reload && systemctl restart <svc>
```

- limits.conf berlaku untuk sesi login PAM (user shell).

## sysctl dasar

```bash
sysctl vm.swappiness vm.overcommit_memory fs.file-max net.core.somaxconn
cat > /etc/sysctl.d/99-tuning.conf <<'EOF'
vm.swappiness = 10
net.core.somaxconn = 4096
EOF
sysctl --system | tail -n 5
```

Ubah hanya parameter yang terbukti relevan; catat nilai lama sebelum mengganti.

## Masalah umum

| Gejala                                   | Penyebab                             | Perbaikan                                                       |
| ---------------------------------------- | ------------------------------------ | --------------------------------------------------------------- |
| Exit 137 / `Killed` / `oom-kill`         | RAM/cgroup limit habis               | kurangi worker/heap, tambah swap/RAM, set MemoryMax wajar       |
| MySQL/Postgres mati berkala              | OOM killer memilih DB (RSS terbesar) | turunkan buffer DB / worker app, `OOMScoreAdjust`               |
| Load 20, CPU idle                        | proses D, disk/NFS lambat            | iostat, cek NFS mount, disk penuh                               |
| `Too many open files`                    | LimitNOFILE kecil atau fd leak       | naikkan LimitNOFILE; jika fd naik terus = leak                  |
| `fork: Resource temporarily unavailable` | TasksMax/nproc/pid_max atau RAM      | `systemctl show -p TasksMax`, cek jumlah thread                 |
| CPU 100% proses tak dikenal              | miner/malware                        | skill `ssh-access-security` (jangan cuma kill)                  |
| Lambat periodik tiap jam/hari            | cron/backup/logrotate                | `systemctl list-timers --no-pager`, `crontab -l`, `/etc/cron.*` |

## Kapan scale

- `available` < 10% RAM terus-menerus setelah tuning, atau swapping aktif → tambah RAM.
- Load rata-rata 15 menit > nproc di jam sibuk dan `us` tinggi → tambah vCPU/instance.
- iostat %util ~100% dengan await tinggi → disk lebih cepat (IOPS lebih tinggi) atau pindahkan DB.
- Steal tinggi → ganti tipe instance (non-burstable).
  Sajikan angka ke user sebagai dasar rekomendasi.

## Verifikasi

Ulangi `vmstat 1 5`, `free -h`, `uptime`, dan cek tidak ada OOM baru: `journalctl -k --since "30 min ago" --no-pager | grep -ci oom`.

## Jangan / hati-hati

- Jangan `echo 3 > /proc/sys/vm/drop_caches` sebagai "perbaikan" — hanya menyembunyikan gejala.
- Jangan `kill -9` DB; coba `systemctl stop` dan tanya user.
- Jangan matikan OOM killer (`vm.overcommit_memory=2` atau `oom_score_adj=-1000` massal) tanpa paham dampaknya.
- `perf`, `strace` pada proses produksi menambah overhead; batasi durasi (`timeout 10 strace -c -p <PID>`).
