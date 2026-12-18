---
name: package-management
title: Manajemen paket apt/dnf
description: Error apt/dpkg/dnf, "Could not get lock", dpkg interrupted, broken dependency, NO_PUBKEY, tambah repo + keyring, held packages, unattended-upgrades, needrestart, EPEL.
tags:
  [
    apt,
    dpkg,
    dnf,
    yum,
    rpm,
    'could not get lock',
    lock-frontend,
    'dpkg was interrupted',
    broken packages,
    unmet dependencies,
    no_pubkey,
    keyring,
    signed-by,
    deb822,
    repo,
    unattended-upgrades,
    needrestart,
    epel,
    snap,
    held,
    kept back
  ]
---

# Manajemen paket apt/dnf

## Kapan dipakai

- Install/update gagal, lock dpkg, dependency rusak, error GPG/repo.
- Menambah repo pihak ketiga (Docker, Node, PostgreSQL, dsb), mengatur update otomatis.

## Deteksi distro

```bash
. /etc/os-release; echo "$ID $VERSION_ID $VERSION_CODENAME"; echo "like: $ID_LIKE"
command -v apt-get >/dev/null && echo apt; command -v dnf >/dev/null && echo dnf
```

Debian/Ubuntu → apt. RHEL/Rocky/Alma/Fedora → dnf (`yum` hanya alias ke dnf di 8+).

## Cek cepat (hanya baca)

```bash
# Debian/Ubuntu
ps -eo pid,etime,cmd | grep -E '[a]pt|[d]pkg|[u]nattended' | head
fuser -v /var/lib/dpkg/lock-frontend /var/lib/dpkg/lock /var/lib/apt/lists/lock 2>&1 | head
dpkg --audit | head -n 20
apt-mark showhold
ls /etc/apt/sources.list.d/; ls /etc/apt/keyrings/ /usr/share/keyrings/ 2>/dev/null
tail -n 30 /var/log/apt/term.log
# RHEL family
dnf repolist --enabled
dnf history list | head -n 10
dnf versionlock list 2>/dev/null
```

## Pola install non-interaktif

```bash
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a
apt-get update -q
apt-get install -y -q -o DPkg::Lock::Timeout=300 \
  -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold <paket>
# RHEL family
dnf install -y <paket>
```

- `DPkg::Lock::Timeout=300` membuat apt menunggu lock (mis. unattended-upgrades) alih-alih gagal.
- `--force-confold` mempertahankan config lama saat ada prompt conffile.
- `NEEDRESTART_MODE=a` mencegah prompt needrestart (Ubuntu 22.04+); permanen: `echo "\$nrconf{restart} = 'a';" > /etc/needrestart/conf.d/50-auto.conf`.
- Pakai `apt-get` (stabil untuk skrip), bukan `apt` (CLI interaktif, output berubah-ubah).

## Lock dpkg

Pesan: `Could not get lock /var/lib/dpkg/lock-frontend. It is held by process 1234 (unattended-upgr)`.

1. Identifikasi proses (perintah di cek cepat). Biasanya `unattended-upgrade`, `apt.systemd.daily`, atau apt lain yang sedang jalan setelah boot.
2. **Tunggu**, jangan hapus lock:

```bash
timeout 900 bash -c 'while fuser /var/lib/dpkg/lock-frontend /var/lib/dpkg/lock >/dev/null 2>&1; do sleep 10; done'; echo exit=$?
```

3. Jika prosesnya mati/hang lama (cek `etime` dan `/var/log/unattended-upgrades/`), tanya user sebelum `kill` prosesnya, lalu `dpkg --configure -a`.
   Menghapus file lock saat dpkg masih jalan dapat merusak database paket.

## Paket rusak / setengah terpasang

```bash
dpkg --configure -a
apt-get -f install -y                     # perbaiki dependency
apt-get install -y --reinstall <paket>
dpkg -l | awk '$1 !~ /^(ii|rc)$/ && NR>5' | head -n 20   # status tidak normal (iU, iF, ...)
```

Postinst gagal → baca `tail -n 50 /var/log/apt/term.log`, biasanya karena service gagal start (lihat skill `systemd-services`) atau disk penuh.
RHEL: `dnf check`, `dnf distro-sync -y`, `rpm --rebuilddb` bila rpmdb error.

## Repo pihak ketiga yang benar (Debian/Ubuntu, deb822)

`apt-key` sudah deprecated dan dihapus di apt baru. Key disimpan per repo di `/etc/apt/keyrings/`, dirujuk dengan `Signed-By`.

```bash
install -d -m 0755 /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
. /etc/os-release
cat > /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: ${VERSION_CODENAME}
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
apt-get update -q 2>&1 | tail -n 10
```

- Key ASCII (`.asc`) bisa langsung dipakai; key biner pakai ekstensi `.gpg` (`gpg --dearmor -o file.gpg`).
- Format satu baris lama tetap valid: `deb [signed-by=/etc/apt/keyrings/x.gpg arch=amd64] URL suite comp` di file `.list`.
- Ubuntu 24.04+ memakai `/etc/apt/sources.list.d/ubuntu.sources` (deb822); Debian 13 juga mendukung `debian.sources`.
- Selalu pakai repo dari dokumentasi resmi vendor; cek vendor mendukung codename distro (rilis baru sering belum didukung).

**NO_PUBKEY**: `The following signatures couldn't be verified because the public key is not available: NO_PUBKEY ABCD...` → download ulang key resmi vendor ke `/etc/apt/keyrings/`, pastikan `Signed-By` di source menunjuk file itu. **Legacy keyring** (`Key is stored in legacy trusted.gpg keyring`) → pindahkan ke keyring per repo dengan cara di atas.

## RHEL family: repo & EPEL

```bash
dnf install -y dnf-plugins-core
dnf config-manager --add-repo https://download.docker.com/linux/rhel/docker-ce.repo
# EPEL di Rocky/Alma
dnf install -y epel-release && dnf config-manager --set-enabled crb
# EPEL di RHEL: aktifkan CodeReady Builder via subscription-manager, lalu
dnf install -y "https://dl.fedoraproject.org/pub/epel/epel-release-latest-$(rpm -E %rhel).noarch.rpm"
rpm --import <url-gpg-key>        # bila "GPG check FAILED"
dnf makecache
```

## Held / versionlock

```bash
apt-mark hold <paket>; apt-mark unhold <paket>; apt-mark showhold
dnf install -y 'dnf-command(versionlock)'; dnf versionlock add <paket>; dnf versionlock delete <paket>
```

`The following packages have been kept back` di Ubuntu sering karena **phased updates** (normal, tunggu) atau butuh dependency baru (`apt-get install <paket>` eksplisit).

## Update otomatis keamanan

```bash
# Debian/Ubuntu
apt-get install -y unattended-upgrades
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF
unattended-upgrade --dry-run -d 2>&1 | tail -n 15
# RHEL family
dnf install -y dnf-automatic
sed -i 's/^upgrade_type.*/upgrade_type = security/; s/^apply_updates.*/apply_updates = yes/' /etc/dnf/automatic.conf
systemctl enable --now dnf-automatic.timer
```

Reboot otomatis: `Unattended-Upgrade::Automatic-Reboot "false";` adalah default; aktifkan hanya atas permintaan user.

## Snap

`snap list`, `snap changes | tail`, `snap refresh --hold=72h <snap>`. Snap update sendiri di background; loop device `/dev/loopN` 100% di df itu normal (squashfs read-only).

## Masalah umum

| Pesan                                                               | Penyebab                         | Perbaikan                                                                                       |
| ------------------------------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------- |
| `Could not get lock ...`                                            | apt lain/unattended jalan        | tunggu (lihat di atas)                                                                          |
| `dpkg was interrupted, you must manually run 'dpkg --configure -a'` | proses terputus                  | `dpkg --configure -a`                                                                           |
| `Unmet dependencies` / `held broken packages`                       | repo campur, hold, versi bentrok | `apt-get -f install -y`, `apt-cache policy <pkg>`, cek repo PPA/pihak ketiga                    |
| `NO_PUBKEY` / `EXPKEYSIG`                                           | key hilang/expired               | ambil key baru vendor ke `/etc/apt/keyrings`                                                    |
| `Conflicting values set for option Signed-By`                       | repo sama didefinisikan 2x       | hapus file source duplikat                                                                      |
| `Hash Sum mismatch` / `File has unexpected size`                    | mirror/proxy cache               | `rm -rf /var/lib/apt/lists/* && apt-get update`                                                 |
| `Release file ... is not valid yet`                                 | jam server salah                 | `timedatectl set-ntp true`                                                                      |
| `404 ... Release` untuk rilis lama                                  | rilis EOL                        | user harus upgrade rilis; sementara old-releases.ubuntu.com / archive.debian.org                |
| `Failed to download metadata for repo` (dnf)                        | jaringan/mirror/repo mati        | `dnf clean all; dnf makecache`, nonaktifkan repo rusak `dnf config-manager --set-disabled <id>` |
| `GPG check FAILED` (dnf)                                            | key belum diimport               | `rpm --import <url>`                                                                            |
| `No space left` saat install                                        | /var atau /boot penuh            | skill `disk-storage` (hapus kernel lama)                                                        |

## Verifikasi

```bash
apt-get check && dpkg --audit && echo OK         # Debian/Ubuntu
dnf check && echo OK                              # RHEL family
apt-cache policy <paket> | head -n 8; dpkg -s <paket> | grep -E '^(Status|Version)'
rpm -q <paket>
```

## Jangan / hati-hati

- Jangan `rm /var/lib/dpkg/lock*` saat proses apt/dpkg hidup.
- Jangan `apt-key add`, `curl ... | sudo bash` dari sumber tak resmi, atau `[trusted=yes]`.
- Jangan campur repo distro lain (repo Debian di Ubuntu, repo el8 di el9).
- Release upgrade (`do-release-upgrade`, ganti codename Debian, `dnf system-upgrade`/leapp) berisiko tinggi dan butuh interaksi: jangan dilakukan otomatis; sarankan snapshot/backup dan lakukan atas perintah eksplisit user.
- `apt-get autoremove` bisa menghapus paket yang dipakai manual; tampilkan dulu `apt-get -s autoremove | grep ^Remv`.
- Upgrade penuh di produksi (kernel, DB) bisa butuh restart/reboot: informasikan user.
