---
name: git-deploy-cicd
title: Git deploy & CI/CD (deploy key, release symlink, GitHub Actions runner)
description: Pakai untuk setup deploy dari Git (deploy key, script deploy, zero-downtime, rollback, GitHub Actions runner/SSH) atau error Permission denied (publickey), dubious ownership
tags:
  [
    git,
    deploy,
    cicd,
    github,
    gitlab,
    deploy-key,
    ssh-key,
    github-actions,
    runner,
    rollback,
    symlink,
    zero-downtime,
    publickey,
    host-key-verification-failed,
    dubious-ownership,
    safe-directory,
    detached-head
  ]
---

# Git deploy & CI/CD

## Kapan dipakai

- Server perlu `git clone/pull` dari repo private, atau setup pipeline deploy otomatis.
- Deploy gagal karena SSH key, host key, ownership, atau perlu rollback.

## Cek cepat (hanya baca)

```bash
cd /srv/<app> && sudo -u <appuser> -H git -C /srv/<app> status -sb | head -n 20
sudo -u <appuser> -H git -C /srv/<app> remote -v
sudo -u <appuser> -H git -C /srv/<app> log --oneline -n 5
stat -c '%U:%G %n' /srv/<app> /srv/<app>/.git
sudo -u <appuser> -H ls -la ~<appuser>/.ssh 2>/dev/null
sudo -u <appuser> -H ssh -T -o BatchMode=yes git@github.com 2>&1 | tail -n 2
systemctl list-units --type=service --no-pager | grep -i actions.runner
```

## Deploy key (read-only, per repo)

```bash
sudo -u <appuser> -H bash -lc 'mkdir -p ~/.ssh && chmod 700 ~/.ssh && test -f ~/.ssh/deploy_<app> || ssh-keygen -t ed25519 -N "" -C "deploy@$(hostname)-<app>" -f ~/.ssh/deploy_<app>'
sudo -u <appuser> -H bash -lc 'ssh-keyscan -t ed25519 github.com >> ~/.ssh/known_hosts 2>/dev/null; sort -u -o ~/.ssh/known_hosts ~/.ssh/known_hosts'
sudo -u <appuser> -H bash -lc 'cat >> ~/.ssh/config <<EOF
Host github-<app>
  HostName github.com
  User git
  IdentityFile ~/.ssh/deploy_<app>
  IdentitiesOnly yes
EOF
chmod 600 ~/.ssh/config'
sudo -u <appuser> -H cat ~<appuser>/.ssh/deploy_<app>.pub
```

- Beri public key ke user: GitHub repo > Settings > Deploy keys > Add (biarkan "Allow write access" mati). GitLab: Settings > Repository > Deploy keys.
- Satu deploy key hanya untuk satu repo di GitHub; repo kedua = key + Host alias kedua.
- Clone: `sudo -u <appuser> -H git clone git@github-<app>:<org>/<repo>.git /srv/<app>`.
- Fingerprint resmi GitHub bisa dibandingkan dengan `ssh-keygen -lf ~/.ssh/known_hosts`.

## Script deploy sederhana (git pull)

```bash
cat <<'EOF' | sudo tee /usr/local/bin/deploy-<app> >/dev/null
#!/usr/bin/env bash
set -euo pipefail
APP=/srv/<app>; BRANCH=main
cd "$APP"
git fetch --prune origin
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "ABORT: ada perubahan lokal, cek 'git status'"; exit 1
fi
git merge --ff-only "origin/$BRANCH"
# langkah build sesuai stack, contoh:
# npm ci && npm run build
# composer install --no-dev --optimize-autoloader --no-interaction
git log --oneline -n 1
EOF
sudo chmod 755 /usr/local/bin/deploy-<app>
sudo -u <appuser> -H /usr/local/bin/deploy-<app> 2>&1 | tail -n 40
sudo systemctl restart <app>
```

Kalau `--ff-only` gagal karena perubahan lokal/divergen: tampilkan `git status` + `git diff --stat` ke user. `git reset --hard origin/<branch>` dan `git clean -fd` MENGHAPUS perubahan lokal permanen: hanya dengan persetujuan eksplisit user (atau backup dulu: `git stash` / `tar czf`).

## Pola releases + symlink (zero-downtime)

```
/srv/<app>/releases/20261218-1030/   # tiap deploy folder baru
/srv/<app>/shared/.env, storage/     # data persist, di-symlink ke release
/srv/<app>/current -> releases/...   # web root / WorkingDirectory menunjuk ke sini
```

```bash
R=/srv/<app>/releases/$(date +%Y%m%d-%H%M%S)
sudo -u <appuser> -H bash -lc "git clone --depth 1 -b main git@github-<app>:<org>/<repo>.git $R && ln -sfn /srv/<app>/shared/.env $R/.env"
# build di $R ... lalu switch atomik:
sudo -u <appuser> -H bash -lc "ln -sfn $R /srv/<app>/current.tmp && mv -Tf /srv/<app>/current.tmp /srv/<app>/current"
sudo systemctl reload <app> 2>/dev/null || sudo systemctl restart <app>   # PHP: reload php-fpm (opcache)
# simpan 5 release terakhir:
ls -1dt /srv/<app>/releases/* | tail -n +6
```

Hapus release lama (`... | tail -n +6 | xargs -r rm -rf`) hanya setelah daftar dicek. Rollback: arahkan `current` ke release sebelumnya dengan `ln -sfn` + `mv -Tf` yang sama, lalu restart. Migrasi DB tidak ikut ter-rollback.

## Rollback di mode git pull

```bash
sudo -u <appuser> -H git -C /srv/<app> log --oneline -n 10
sudo -u <appuser> -H git -C /srv/<app> checkout <commit_sebelumnya>   # jadi detached HEAD, sementara
# rebuild + restart; kembali normal: git checkout main && git merge --ff-only origin/main
```

## GitHub Actions self-hosted runner

Token registrasi diambil user dari repo > Settings > Actions > Runners > New (berlaku ~1 jam).

```bash
sudo useradd -m -s /bin/bash gha 2>/dev/null || true
sudo -u gha -H bash -lc 'mkdir -p ~/actions-runner && cd ~/actions-runner && curl -fsSL -o runner.tgz -L https://github.com/actions/runner/releases/download/v<VERSI>/actions-runner-linux-x64-<VERSI>.tar.gz && tar xzf runner.tgz'
sudo -u gha -H bash -lc 'cd ~/actions-runner && ./config.sh --unattended --url https://github.com/<org>/<repo> --token <TOKEN> --name $(hostname) --labels prod --replace'
cd /home/gha/actions-runner && sudo ./svc.sh install gha && sudo ./svc.sh start && sudo ./svc.sh status | head -n 15
```

- Dependensi: `sudo ./bin/installdependencies.sh`. Runner sebagai user non-root; beri sudo terbatas kalau perlu (`/etc/sudoers.d/gha` dengan perintah spesifik, validasi `visudo -cf`).
- Unit: `actions.runner.<org>-<repo>.<name>.service`; log `journalctl -u 'actions.runner.*' -n 100 --no-pager`.
- Jangan pasang self-hosted runner di repo publik (PR dari fork bisa menjalankan kode di server).

## Deploy via SSH dari CI

- Buat user `deploy` + key khusus CI; simpan private key di secret CI (`SSH_PRIVATE_KEY`), `known_hosts` dari `ssh-keyscan -H <host>` juga sebagai secret.
- Batasi key di `authorized_keys`: `restrict,command="/usr/local/bin/deploy-<app>" ssh-ed25519 AAAA... ci`.
- Di job: `ssh -o BatchMode=yes deploy@<host> 'sudo -u <appuser> /usr/local/bin/deploy-<app>'`.

## Masalah umum

| Gejala / error                                                   | Penyebab                                                                           | Perbaikan                                                                                                                     |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `Permission denied (publickey)`                                  | Key belum didaftarkan, key salah dipakai, atau dijalankan sebagai user lain (root) | `sudo -u <appuser> -H ssh -vT git@github-<app> 2>&1                                                                           | grep -E 'Offering | Authenticated | denied'`; pastikan remote pakai alias Host |
| `Host key verification failed`                                   | known_hosts belum berisi host git                                                  | `ssh-keyscan -t ed25519 github.com >> ~/.ssh/known_hosts` (sebagai app user)                                                  |
| `fatal: detected dubious ownership in repository`                | Repo dimiliki user lain dari yang menjalankan git                                  | Jalankan sebagai owner, atau `chown -R <appuser>: /srv/<app>`; terakhir `git config --global --add safe.directory /srv/<app>` |
| `ERROR: Repository not found`                                    | Deploy key repo lain / URL salah                                                   | Cek `git remote -v`, key di repo yang benar                                                                                   |
| `You are in 'detached HEAD' state`                               | Checkout commit/tag                                                                | `git checkout <branch>` lalu `git merge --ff-only origin/<branch>`                                                            |
| `Not possible to fast-forward` / `would be overwritten by merge` | Perubahan lokal di server                                                          | Tunjukkan diff ke user; reset hanya dengan izin                                                                               |
| File jadi milik root setelah deploy                              | Deploy dijalankan sebagai root                                                     | `chown -R <appuser>:<group> /srv/<app>`; selalu `sudo -u <appuser>`                                                           |
| `Bad owner or permissions on ~/.ssh/config`                      | Mode terlalu longgar                                                               | `chmod 700 ~/.ssh; chmod 600 ~/.ssh/config ~/.ssh/deploy_*`                                                                   |
| Runner offline                                                   | Service mati / token kadaluwarsa                                                   | `sudo ./svc.sh status`; re-config dengan token baru `--replace`                                                               |

## Verifikasi

```bash
sudo -u <appuser> -H git -C /srv/<app> log --oneline -n 1
sudo -u <appuser> -H git -C /srv/<app> status -sb | head -n 3
readlink -f /srv/<app>/current 2>/dev/null
systemctl is-active <app>; curl -sS -o /dev/null -w '%{http_code}\n' https://<domain>/
```

## Jangan / hati-hati

- Jangan simpan `.env`/secret di repo; jangan beri deploy key akses write tanpa alasan.
- Jangan `git reset --hard`, `git clean -fdx`, atau hapus release lama tanpa persetujuan user.
- Jangan `git pull` sebagai root di folder app.
- Jangan matikan host key checking (`StrictHostKeyChecking=no`) permanen; pakai `ssh-keyscan` sekali.
- Token runner/CI jangan ditulis ke log atau file world-readable.
