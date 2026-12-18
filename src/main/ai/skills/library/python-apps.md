---
name: python-apps
title: Aplikasi Python (venv, gunicorn/uvicorn, Django, FastAPI, Celery)
description: Pakai untuk deploy app Python (Django/FastAPI/Flask) dengan venv + gunicorn/uvicorn + systemd, Celery, atau error ModuleNotFoundError, externally-managed-environment, 502
tags:
  [
    python,
    venv,
    pip,
    pipx,
    gunicorn,
    uvicorn,
    django,
    fastapi,
    flask,
    celery,
    systemd,
    modulenotfounderror,
    externally-managed-environment,
    pep668,
    502,
    504,
    worker-timeout,
    collectstatic
  ]
---

# Aplikasi Python (venv, gunicorn/uvicorn, Django, FastAPI, Celery)

## Kapan dipakai

- Deploy/jalankan app Django, FastAPI, Flask di belakang nginx.
- Error pip (PEP 668), modul tidak ketemu di service, 502/504 dari gunicorn, worker Celery.

## Cek cepat (hanya baca)

```bash
python3 --version; command -v python3 pip3 pipx gunicorn uvicorn 2>/dev/null
ls -la /srv/<app> 2>/dev/null | head; ls /srv/<app>/venv/bin 2>/dev/null | head -n 30
systemctl list-units --type=service --no-pager | grep -iE 'gunicorn|uvicorn|celery|<app>'
ss -ltnpx | grep -E 'gunicorn|uvicorn|python|\.sock' | head
journalctl -u <app> -n 60 --no-pager
```

## Instalasi dasar

```bash
# Debian/Ubuntu
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y python3 python3-venv python3-dev build-essential libpq-dev pipx
# RHEL/Rocky/Alma
sudo dnf install -y python3 python3-devel gcc libpq-devel && sudo dnf install -y pipx || true
```

Butuh versi Python lain (mis. 3.13 di distro 3.12): pakai `uv` (`uv python install 3.13`) atau paket distro (`python3.12` di RHEL 9). Jangan menimpa `/usr/bin/python3` sistem.

## venv & dependensi

```bash
sudo useradd -r -m -d /srv/<app> -s /bin/bash <appuser> 2>/dev/null || true
sudo -u <appuser> -H bash -lc 'cd /srv/<app> && python3 -m venv venv && venv/bin/pip install -U pip wheel'
sudo -u <appuser> -H bash -lc 'cd /srv/<app> && venv/bin/pip install -r requirements.txt gunicorn'
sudo -u <appuser> -H bash -lc '/srv/<app>/venv/bin/pip check'
```

- Selalu panggil `venv/bin/pip` / `venv/bin/python` (path absolut), tidak perlu `activate` di skrip.
- Tool CLI global (mis. `httpie`, `ansible`): `pipx install <tool>`, bukan `pip install` ke sistem.

## Environment

```bash
sudo install -m 640 -o root -g <appuser> /dev/null /etc/<app>.env
cat <<'EOF' | sudo tee /etc/<app>.env >/dev/null
DJANGO_SETTINGS_MODULE=project.settings
SECRET_KEY=<SECRET_KEY>
DATABASE_URL=<DATABASE_URL>
ALLOWED_HOSTS=example.com,www.example.com
DEBUG=False
EOF
```

Format EnvironmentFile: `KEY=value`, tanpa `export`, tanpa spasi di sekitar `=`.

## Gunicorn/Uvicorn di systemd

Unix socket (disarankan dengan nginx di host yang sama):

```bash
cat <<'EOF' | sudo tee /etc/systemd/system/<app>.service >/dev/null
[Unit]
Description=<app> gunicorn
After=network-online.target
Wants=network-online.target

[Service]
User=<appuser>
Group=www-data
WorkingDirectory=/srv/<app>
EnvironmentFile=/etc/<app>.env
RuntimeDirectory=<app>
RuntimeDirectoryMode=0750
ExecStart=/srv/<app>/venv/bin/gunicorn project.wsgi:application \
  --workers 3 --timeout 60 --bind unix:/run/<app>/gunicorn.sock --umask 007 \
  --access-logfile - --error-logfile -
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload && sudo systemctl enable --now <app>
systemctl status <app> --no-pager -l | head -n 20
```

- RHEL: group nginx = `nginx`, bukan `www-data`. Nginx: `proxy_pass http://unix:/run/<app>/gunicorn.sock;`.
- Port TCP: `--bind 127.0.0.1:8000`, nginx `proxy_pass http://127.0.0.1:8000;`.
- FastAPI (ASGI): `gunicorn app.main:app -k uvicorn.workers.UvicornWorker --workers 3 --bind 127.0.0.1:8000` (install `uvicorn`), atau `uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 3 --proxy-headers`.
- Flask: `gunicorn 'app:create_app()'` atau `gunicorn app:app`.
- Jumlah worker: mulai dari `2*CPU+1` untuk sync; kurangi kalau RAM kecil.

## Django spesifik

```bash
D='cd /srv/<app> && set -a && . /etc/<app>.env && set +a && venv/bin/python manage.py'
sudo -u <appuser> -H bash -lc "$D check --deploy" | tail -n 30
sudo -u <appuser> -H bash -lc "$D migrate --noinput"
sudo -u <appuser> -H bash -lc "$D collectstatic --noinput" | tail -n 3
```

- `STATIC_ROOT=/srv/<app>/staticfiles` lalu nginx: `location /static/ { alias /srv/<app>/staticfiles/; }` (pakai trailing slash di keduanya). Media: `location /media/ { alias /srv/<app>/media/; }`.
- Nginx harus bisa traverse folder: `namei -l /srv/<app>/staticfiles` (butuh `x` di tiap direktori).
- Di belakang proxy HTTPS: `SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')`, `CSRF_TRUSTED_ORIGINS = ['https://example.com']`.
- Superuser non-interaktif: `DJANGO_SUPERUSER_PASSWORD=<PASS> manage.py createsuperuser --noinput --username admin --email a@example.com`.

## Celery

```bash
cat <<'EOF' | sudo tee /etc/systemd/system/<app>-celery.service >/dev/null
[Unit]
Description=<app> celery worker
After=network-online.target redis-server.service

[Service]
User=<appuser>
WorkingDirectory=/srv/<app>
EnvironmentFile=/etc/<app>.env
ExecStart=/srv/<app>/venv/bin/celery -A project worker --loglevel=INFO --concurrency=2
Restart=on-failure
KillSignal=SIGTERM
TimeoutStopSec=60

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload && sudo systemctl enable --now <app>-celery
```

Beat (jadwal): unit terpisah dengan `celery -A project beat --loglevel=INFO` (hanya 1 instance). Cek: `venv/bin/celery -A project inspect ping`.

## Masalah umum

| Gejala / error                                                     | Penyebab                                                                            | Perbaikan                                                                                                          |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `error: externally-managed-environment`                            | PEP 668: pip ke Python sistem diblok                                                | Pakai venv (`python3 -m venv`) atau `pipx`; jangan `--break-system-packages`                                       |
| `ModuleNotFoundError` hanya di service                             | `ExecStart` pakai python/gunicorn sistem, bukan venv; atau `WorkingDirectory` salah | `ExecStart=/srv/<app>/venv/bin/gunicorn`; cek `venv/bin/pip show <pkg>`                                            |
| `No module named 'project'`                                        | Modul WSGI salah / cwd salah                                                        | Sesuaikan `project.wsgi:application` dan `WorkingDirectory` atau `--chdir`                                         |
| nginx 502 + `connect() to unix:... failed (13: Permission denied)` | nginx tak bisa akses socket                                                         | Group socket = group nginx, `--umask 007`, folder `/run/<app>` 0750 group sama                                     |
| nginx 502 + `(2: No such file or directory)` socket                | Service mati / path socket beda                                                     | `systemctl status <app>`, samakan path                                                                             |
| `[CRITICAL] WORKER TIMEOUT` lalu 502/504                           | Request lebih lama dari `--timeout` (default 30)                                    | Naikkan `--timeout`, juga `proxy_read_timeout`; pindahkan kerja berat ke Celery                                    |
| Worker `SIGKILL` / OOM                                             | Worker terlalu banyak untuk RAM                                                     | Kurangi `--workers`, cek `dmesg -T                                                                                 | grep -i oom | tail` |
| Django `DisallowedHost` / 400 Bad Request                          | Domain tak ada di `ALLOWED_HOSTS`                                                   | Tambah domain, restart                                                                                             |
| CSS/JS 404 di Django                                               | `collectstatic` belum jalan / alias nginx salah                                     | Jalankan collectstatic, cek `alias` dan permission                                                                 |
| `CSRF verification failed` di HTTPS                                | `CSRF_TRUSTED_ORIGINS` / proxy header                                               | Set origin `https://...` dan `SECURE_PROXY_SSL_HEADER`                                                             |
| `pip` gagal build (`pg_config`, `Python.h`)                        | Header dev belum ada                                                                | Install `python3-dev`/`libpq-dev` (Debian) atau `python3-devel`/`libpq-devel` (RHEL), atau pakai `psycopg[binary]` |
| Celery `Connection refused` ke broker                              | Redis/RabbitMQ mati / URL salah                                                     | `systemctl status redis-server` (RHEL: `redis`), cek `CELERY_BROKER_URL`                                           |

## Verifikasi

```bash
systemctl is-active <app> <app>-celery
curl -sS --unix-socket /run/<app>/gunicorn.sock -o /dev/null -w '%{http_code}\n' http://localhost/
curl -sS -o /dev/null -w '%{http_code}\n' https://<domain>/
journalctl -u <app> -n 30 --no-pager
```

## Jangan / hati-hati

- Jangan `sudo pip install` ke Python sistem atau `--break-system-packages`; bisa merusak apt/dnf.
- Jangan jalankan app sebagai root; jangan `DEBUG=True` di produksi.
- `migrate` mengubah skema DB: backup DB dulu dan konfirmasi user untuk migrasi besar/irreversible.
- Ganti versi Python = buat ulang venv (venv terikat ke interpreter).
- Jangan expose port gunicorn ke publik; bind ke 127.0.0.1 atau socket.
