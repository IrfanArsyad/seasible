---
name: nodejs-apps
title: Aplikasi Node.js (install, systemd, PM2, nginx)
description: Pakai untuk install Node.js, deploy/jalankan app Node (Express, NestJS, Next.js) via systemd/PM2, atau error EADDRINUSE, heap out of memory, module not found
tags:
  [
    nodejs,
    node,
    npm,
    pm2,
    nvm,
    nodesource,
    express,
    nestjs,
    nextjs,
    systemd,
    eaddrinuse,
    eacces,
    heap,
    enoent,
    module-not-found,
    502
  ]
---

# Aplikasi Node.js (install, systemd, PM2, nginx)

## Kapan dipakai

- Install/upgrade Node.js di server, atau versi Node salah.
- Deploy app Node (Express, NestJS, Next.js) supaya jalan permanen dan otomatis start saat boot.
- App crash, 502 dari nginx, port bentrok, kehabisan memori, modul hilang setelah deploy.

## Cek cepat (hanya baca)

```bash
command -v node npm pm2; node -v 2>/dev/null; npm -v 2>/dev/null
ls -d /etc/apt/sources.list.d/nodesource* /etc/yum.repos.d/nodesource* 2>/dev/null
ss -ltnp | grep -E 'node|:3000|:8080' | head -n 20
systemctl list-units --type=service --no-pager | grep -iE 'node|pm2|app' | head
ps -eo user,pid,%mem,%cpu,etime,cmd --sort=-%mem | grep -E '[n]ode' | head -n 10
sudo -u <appuser> -H bash -lc 'pm2 ls' 2>/dev/null | tail -n 30
```

## Instalasi Node.js

Pilih LTS: Node 22 atau 24. Jangan pakai `nodejs` bawaan distro kalau app butuh versi baru (biasanya tertinggal).

NodeSource (system-wide, direkomendasikan untuk server). Script setup NodeSource memasang keyring di `/etc/apt/keyrings` (tanpa `apt-key`):

```bash
# Debian/Ubuntu
curl -fsSL https://deb.nodesource.com/setup_24.x -o /tmp/nodesource_setup.sh
sudo bash /tmp/nodesource_setup.sh
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y nodejs
# RHEL/Rocky/Alma
curl -fsSL https://rpm.nodesource.com/setup_24.x -o /tmp/nodesource_setup.sh
sudo bash /tmp/nodesource_setup.sh && sudo dnf install -y nodejs
node -v && npm -v
```

Alternatif RHEL: `sudo dnf module list nodejs` lalu `sudo dnf module install -y nodejs:22` (Rocky/Alma 9); di 10 cek `dnf list --available 'nodejs*'`.

nvm (per user, cocok kalau butuh banyak versi):

```bash
sudo -u <appuser> -H bash -lc 'curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash'
sudo -u <appuser> -H bash -lc 'source ~/.nvm/nvm.sh && nvm install 24 && nvm alias default 24 && node -v'
```

Penting: nvm TIDAK ada di PATH pada shell non-interaktif (systemd, cron, SSH command). Selalu `source ~/.nvm/nvm.sh` dulu, atau pakai path absolut di unit: `/home/<appuser>/.nvm/versions/node/v24.x.y/bin/node`.

## Build & deploy

```bash
cd /srv/<app>
sudo -u <appuser> -H bash -lc 'cd /srv/<app> && npm ci && npm run build'
# produksi tanpa devDependencies (kalau build tidak butuh dev deps):
sudo -u <appuser> -H bash -lc 'cd /srv/<app> && npm ci --omit=dev'
```

- `npm ci` butuh `package-lock.json` dan menghapus `node_modules` lama -> hasil konsisten.
- Jangan jalankan `npm install` sebagai root di folder app (file jadi milik root, `EACCES` nanti).
- Next.js: `npm run build` lalu `next start -p 3000 -H 127.0.0.1`. Kalau `output: 'standalone'`, jalankan `node .next/standalone/server.js` dan copy `public/` + `.next/static/` ke dalam standalone.
- NestJS: build ke `dist/`, start `node dist/main.js`. Express: `node server.js` / `node index.js`.
- Bind ke `127.0.0.1` (bukan 0.0.0.0) kalau di belakang nginx; app harus membaca `process.env.PORT`/`HOST`.

## Menjalankan dengan systemd (direkomendasikan)

```bash
sudo install -d -o <appuser> -g <appuser> -m 750 /srv/<app>
sudo install -m 600 -o root -g root /dev/null /etc/<app>.env
cat <<'EOF' | sudo tee /etc/<app>.env >/dev/null
NODE_ENV=production
PORT=3000
HOST=127.0.0.1
DATABASE_URL=<DATABASE_URL>
EOF
cat <<'EOF' | sudo tee /etc/systemd/system/<app>.service >/dev/null
[Unit]
Description=<app> Node.js
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=<appuser>
Group=<appuser>
WorkingDirectory=/srv/<app>
EnvironmentFile=/etc/<app>.env
Environment=NODE_OPTIONS=--max-old-space-size=1024
ExecStart=/usr/bin/node dist/main.js
Restart=on-failure
RestartSec=5
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
EOF
sudo systemd-analyze verify /etc/systemd/system/<app>.service
sudo systemctl daemon-reload && sudo systemctl enable --now <app>
systemctl status <app> --no-pager -l | head -n 20
```

Untuk `npm start`: `ExecStart=/usr/bin/npm run start` (cek path dengan `command -v npm`).

## Menjalankan dengan PM2

```bash
sudo npm install -g pm2
sudo -u <appuser> -H bash -lc 'cd /srv/<app> && pm2 start dist/main.js --name <app> --time && pm2 save'
# auto-start saat boot (generate unit pm2-<appuser>.service):
sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u <appuser> --hp /home/<appuser>
sudo -u <appuser> -H bash -lc 'pm2 save'
sudo -u <appuser> -H bash -lc 'pm2 ls; pm2 logs <app> --lines 50 --nostream'
```

- Reload tanpa downtime (cluster mode): `pm2 reload <app>`. Update env: `pm2 restart <app> --update-env`.
- Jangan campur PM2 dan unit systemd untuk app yang sama (dua proses rebutan port).
- Ecosystem file (`ecosystem.config.js`) cocok untuk banyak app/env; lalu `pm2 start ecosystem.config.js`.

## Nginx reverse proxy (ringkas)

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}
```

Validasi `sudo nginx -t && sudo systemctl reload nginx`. Express di belakang proxy: `app.set('trust proxy', 1)`.

## Masalah umum

| Gejala / error                                               | Penyebab                                                                                            | Perbaikan                                                                              |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `Error: listen EADDRINUSE :::3000`                           | Port dipakai proses lain (instance lama, PM2 + systemd ganda)                                       | `ss -ltnp 'sport = :3000'` -> hentikan service lama yang dobel, jangan kill acak       |
| `EACCES` listen port 80/443                                  | Port <1024 butuh root                                                                               | Pakai port 3000 + nginx; atau `AmbientCapabilities=CAP_NET_BIND_SERVICE` di unit       |
| `FATAL ERROR: ... JavaScript heap out of memory`             | Heap default kurang (sering saat build)                                                             | `NODE_OPTIONS=--max-old-space-size=2048 npm run build`; cek RAM `free -m`, tambah swap |
| `Cannot find module 'x'` / `MODULE_NOT_FOUND` setelah deploy | `node_modules` tidak di-install ulang / `--omit=dev` padahal butuh, atau build `dist/` belum dibuat | `npm ci && npm run build` sebagai app user, restart                                    |
| `SyntaxError` / `Unexpected token` / fitur tidak dikenal     | Versi Node terlalu lama, atau systemd pakai node lain dari nvm                                      | `node -v` vs `engines` di package.json; set path node absolut di `ExecStart`           |
| `node: not found` / `pm2: command not found` di systemd/cron | nvm tidak di PATH non-interaktif                                                                    | Path absolut atau `bash -lc 'source ~/.nvm/nvm.sh && ...'`                             |
| `EACCES: permission denied` di `node_modules`/`.npm`         | Pernah `npm install` sebagai root                                                                   | `sudo chown -R <appuser>:<appuser> /srv/<app> /home/<appuser>/.npm`                    |
| nginx 502 Bad Gateway                                        | App mati / listen di port/host lain                                                                 | `journalctl -u <app> -n 100 --no-pager`; `curl -sI http://127.0.0.1:3000`              |
| Service restart terus (`start-limit-hit`)                    | App crash saat start (env kurang, DB down)                                                          | Baca log, perbaiki, `systemctl reset-failed <app>` lalu start                          |
| Next.js 404 untuk asset `/_next/static`                      | Standalone tanpa copy `.next/static`                                                                | Copy `.next/static` ke `.next/standalone/.next/static`                                 |

## Log

```bash
journalctl -u <app> -n 100 --no-pager
journalctl -u <app> --since "30 min ago" --no-pager | tail -n 80
sudo -u <appuser> -H bash -lc 'pm2 logs <app> --lines 100 --nostream'
ls -la /home/<appuser>/.pm2/logs/ | tail
```

Log PM2 bisa membengkak: `pm2 install pm2-logrotate` atau logrotate dengan `copytruncate`.

## Verifikasi

```bash
systemctl is-active <app>; ss -ltnp | grep 3000
curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/
curl -fsS -o /dev/null -w '%{http_code}\n' https://<domain>/
sudo systemctl restart <app> && sleep 3 && systemctl is-active <app>
```

## Jangan / hati-hati

- Jangan jalankan app sebagai root; jangan `npm install` / `npm ci` sebagai root di folder app.
- Jangan `pipe curl | bash` tanpa persetujuan user; unduh ke file dulu lalu jalankan.
- Upgrade major Node (mis. 20 -> 24) bisa merusak native module: rebuild (`npm ci`/`npm rebuild`) dan minta konfirmasi user.
- Jangan expose port app (3000) ke publik; firewall hanya 80/443.
- Jangan simpan secret di repo/unit file yang world-readable; pakai EnvironmentFile mode 600.
- `kill -9` / `pm2 delete all` berdampak ke semua app: tanya user dulu.
