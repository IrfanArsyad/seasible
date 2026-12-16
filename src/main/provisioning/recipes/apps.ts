import { createHash } from 'node:crypto'
import {
  accessInfo,
  aptInstall,
  DEFAULT_REMOTE_USER,
  HOST_ADDRESS,
  ensureDocker,
  panelOption,
  PATTERNS,
  portOption,
  serviceRunning,
  type AnsibleTask,
  type Recipe
} from '../recipe'

/**
 * Resep tambahan yang umum dibutuhkan di VPS Ubuntu/Debian. Setiap resep memakai cara pasang
 * resmi dari proyeknya dan idempoten: aman dijalankan ulang.
 */

const DOMAIN = {
  pattern: '^[A-Za-z0-9.-]*$',
  patternMessage: 'Isi nama domain saja, misalnya app.contoh.com.'
}
const UPSTREAM = {
  pattern: '^[A-Za-z0-9.:\\[\\]-]*$',
  patternMessage: 'Isi port (3000) atau alamat:port (127.0.0.1:3000).'
}
const TOKEN = {
  pattern: '^[A-Za-z0-9._=+/-]*$',
  patternMessage: 'Token hanya berisi huruf, angka, dan . _ = + / -'
}
const SSH_KEY_LINE =
  /^(ssh-(ed25519|rsa|dss)|ecdsa-sha2-nistp\d+|sk-[a-z0-9@.-]+) [A-Za-z0-9+/=]+( [A-Za-z0-9@._+:=/ -]*)?$/

/** Port saja berarti layanan di server itu sendiri. */
function upstreamAddress(value: string): string {
  return /^\d+$/.test(value) ? `127.0.0.1:${value}` : value
}

/**
 * Jalankan container. Bila sudah ada dengan pengaturan sama, cukup pastikan berjalan; bila
 * pengaturannya berubah (misalnya port), container dibuat ulang. Data di named volume tetap aman.
 */
function dockerContainer(name: string, runArgs: string): AnsibleTask {
  const register = `seasible_${name.replace(/-/g, '_')}`
  const want = createHash('sha256').update(runArgs).digest('hex').slice(0, 16)
  return {
    name: `Jalankan container ${name}`,
    'ansible.builtin.shell': [
      `if docker inspect ${name} >/dev/null 2>&1; then`,
      `  if docker inspect ${name} | grep -q '"seasible.args": *"${want}"'; then`,
      `    docker start ${name} >/dev/null`,
      '    exit 0',
      '  fi',
      `  docker rm -f ${name} >/dev/null`,
      '  echo "Pengaturan berubah: container dibuat ulang (data volume tetap)."',
      'fi',
      `docker run -d --name ${name} --restart=unless-stopped --label seasible.args=${want} ${runArgs}`,
      'echo SEASIBLE_CHANGED'
    ].join('\n'),
    register,
    changed_when: `'SEASIBLE_CHANGED' in ${register}.stdout`
  }
}

function panelInfo(
  name: string,
  port: number,
  publicPanel: boolean,
  options: { scheme?: 'http' | 'https'; note?: string; username?: string } = {}
): AnsibleTask {
  const scheme = options.scheme ?? 'http'
  const privateNote = `Panel hanya terbuka di server. Buka dari Seasible: menu Terminal, bagian "Panel web di server", port ${port}.`
  return accessInfo({
    title: name,
    url: `${scheme}://${publicPanel ? HOST_ADDRESS : '127.0.0.1'}:${port}`,
    username: options.username,
    note: [publicPanel ? '' : privateNote, options.note ?? ''].filter(Boolean).join(' ')
  })
}

/* ---------- Sistem ---------- */

export const sudoUserRecipe: Recipe = {
  meta: {
    id: 'sudo-user',
    label: 'User admin (sudo)',
    description:
      'Buat user baru dengan akses sudo dan login SSH memakai key. Lebih aman daripada login root.',
    category: 'system',
    options: [
      { key: 'username', label: 'Nama user', type: 'text', default: 'admin', ...PATTERNS.unixUser },
      {
        key: 'publicKeys',
        label: 'Public key SSH',
        type: 'textarea',
        default: '',
        placeholder: 'ssh-ed25519 AAAA... laptop',
        hint: 'Satu key per baris. Kosongkan untuk menyalin key user SSH yang sekarang dipakai Seasible.'
      },
      {
        key: 'nopasswd',
        label: 'sudo tanpa password',
        type: 'boolean',
        default: true,
        hint: 'Praktis untuk otomasi. Matikan bila ingin sudo selalu meminta password.'
      }
    ]
  },
  tasks(v) {
    const user = v.text('username')
    if (!user) throw new Error('User admin: nama user wajib diisi.')
    const keys = v
      .text('publicKeys')
      .split('\n')
      .map((k) => k.trim())
      .filter(Boolean)
    const bad = keys.find((k) => !SSH_KEY_LINE.test(k))
    if (bad)
      throw new Error(`User admin: "${bad.slice(0, 40)}..." bukan public key SSH yang valid.`)

    const source = keys.length
      ? `KEYS=$(cat <<'SEASIBLE_KEYS'\n${keys.join('\n')}\nSEASIBLE_KEYS\n)`
      : `SRC=$(getent passwd "${DEFAULT_REMOTE_USER}" | cut -d: -f6)\nKEYS=$(cat "$SRC/.ssh/authorized_keys" 2>/dev/null || true)`

    const tasks: AnsibleTask[] = [
      {
        name: `Buat user ${user}`,
        'ansible.builtin.user': {
          name: user,
          groups: 'sudo',
          append: true,
          shell: '/bin/bash',
          create_home: true
        }
      },
      {
        name: `Pasang key SSH untuk ${user}`,
        'ansible.builtin.shell': {
          cmd: [
            'set -eu',
            `H=$(getent passwd ${user} | cut -d: -f6)`,
            `install -d -m 700 -o ${user} -g ${user} "$H/.ssh"`,
            'AUTH="$H/.ssh/authorized_keys"',
            `touch "$AUTH" && chown ${user}:${user} "$AUTH" && chmod 600 "$AUTH"`,
            source,
            `printf '%s\\n' "$KEYS" | while IFS= read -r KEY; do`,
            '  [ -n "$KEY" ] || continue',
            '  grep -qxF "$KEY" "$AUTH" || { echo "$KEY" >> "$AUTH"; echo SEASIBLE_CHANGED; }',
            'done',
            '[ -s "$AUTH" ] || { echo "Tidak ada key SSH yang bisa dipasang." >&2; exit 1; }'
          ].join('\n'),
          executable: '/bin/bash'
        },
        register: 'seasible_keys',
        changed_when: "'SEASIBLE_CHANGED' in seasible_keys.stdout"
      }
    ]
    tasks.push(
      v.bool('nopasswd')
        ? {
            name: `sudo tanpa password untuk ${user}`,
            'ansible.builtin.copy': {
              dest: `/etc/sudoers.d/90-seasible-${user}`,
              content: `${user} ALL=(ALL) NOPASSWD:ALL\n`,
              mode: '0440',
              validate: 'visudo -cf %s'
            }
          }
        : {
            name: `Hapus sudo tanpa password untuk ${user}`,
            'ansible.builtin.file': { path: `/etc/sudoers.d/90-seasible-${user}`, state: 'absent' }
          }
    )
    tasks.push(
      accessInfo({
        title: `Login SSH ${user}`,
        url: `ssh -p {{ ansible_port | default(22) }} ${user}@${HOST_ADDRESS}`,
        username: user,
        note: v.bool('nopasswd')
          ? 'Login memakai key SSH. sudo tanpa password.'
          : 'Login memakai key SSH. sudo meminta password user ini (atur dulu dengan passwd).'
      })
    )
    return tasks
  }
}

export const cleanupRecipe: Recipe = {
  meta: {
    id: 'cleanup',
    label: 'Bersihkan sistem',
    description:
      'Hapus paket tak terpakai, cache apt, dan log journal lama untuk mengosongkan disk.',
    category: 'system',
    options: [
      {
        key: 'journal',
        label: 'Batas ukuran log journal',
        type: 'text',
        default: '200M',
        pattern: '^\\d+[KMG]$',
        patternMessage: 'Contoh: 200M atau 1G'
      },
      {
        key: 'docker',
        label: 'Bersihkan image dan container Docker yang tidak dipakai',
        type: 'boolean',
        default: false
      }
    ]
  },
  tasks(v) {
    return [
      {
        name: 'Bersihkan paket, cache, dan log',
        'ansible.builtin.shell': [
          'BEFORE=$(df -k --output=avail / | tail -n 1)',
          'DEBIAN_FRONTEND=noninteractive apt-get autoremove -y --purge -q',
          'apt-get clean',
          `journalctl --vacuum-size=${v.text('journal')} >/dev/null 2>&1 || true`,
          ...(v.bool('docker')
            ? ['command -v docker >/dev/null 2>&1 && docker system prune -af >/dev/null || true']
            : []),
          'AFTER=$(df -k --output=avail / | tail -n 1)',
          'echo "Ruang kosong bertambah $(( (AFTER - BEFORE) / 1024 )) MB"'
        ].join('\n'),
        register: 'seasible_cleanup'
      },
      {
        name: 'Hasil pembersihan',
        'ansible.builtin.debug': { msg: '{{ seasible_cleanup.stdout_lines | last }}' }
      }
    ]
  }
}

/* ---------- Keamanan ---------- */

export const autoUpdatesRecipe: Recipe = {
  meta: {
    id: 'auto-updates',
    label: 'Update keamanan otomatis',
    description: 'Pasang patch keamanan setiap hari secara otomatis (unattended-upgrades).',
    category: 'security',
    options: [
      {
        key: 'reboot',
        label: 'Reboot otomatis bila dibutuhkan',
        type: 'boolean',
        default: false,
        hint: 'Beberapa update kernel butuh reboot. Bila mati, reboot manual saat sempat.'
      },
      {
        key: 'rebootTime',
        label: 'Jam reboot',
        type: 'text',
        default: '03:00',
        pattern: '^([01]\\d|2[0-3]):[0-5]\\d$',
        patternMessage: 'Format jam 24, misalnya 03:00.'
      }
    ]
  },
  tasks(v) {
    return [
      aptInstall('Pasang unattended-upgrades', 'unattended-upgrades'),
      {
        name: 'Aktifkan update harian',
        'ansible.builtin.copy': {
          dest: '/etc/apt/apt.conf.d/20auto-upgrades',
          content:
            'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n',
          mode: '0644'
        }
      },
      {
        name: 'Atur reboot otomatis',
        'ansible.builtin.copy': {
          dest: '/etc/apt/apt.conf.d/52seasible-unattended',
          content: `Unattended-Upgrade::Automatic-Reboot "${v.bool('reboot')}";\nUnattended-Upgrade::Automatic-Reboot-Time "${v.text('rebootTime') || '03:00'}";\n`,
          mode: '0644'
        }
      }
    ]
  }
}

export const sshHardeningRecipe: Recipe = {
  meta: {
    id: 'ssh-hardening',
    label: 'Amankan SSH',
    description:
      'Matikan login password dan batasi login root. Dicek dulu supaya Anda tidak terkunci dari server.',
    category: 'security',
    options: [
      {
        key: 'disablePassword',
        label: 'Matikan login dengan password',
        type: 'boolean',
        default: true,
        hint: 'Login hanya dengan key. Menutup serangan tebak password.'
      },
      {
        key: 'rootLogin',
        label: 'Login root',
        type: 'select',
        default: 'prohibit-password',
        choices: [
          { value: 'prohibit-password', label: 'Hanya dengan key' },
          { value: 'no', label: 'Dilarang sama sekali' },
          { value: 'keep', label: 'Biarkan seperti sekarang' }
        ]
      },
      {
        key: 'maxAuthTries',
        label: 'Maksimal percobaan login',
        type: 'text',
        default: '3',
        pattern: '^[1-9]\\d?$',
        patternMessage: 'Angka 1 sampai 99.'
      }
    ]
  },
  tasks(v) {
    const root = v.text('rootLogin')
    const lines = [
      '# Dibuat oleh Seasible.',
      ...(v.bool('disablePassword')
        ? ['PasswordAuthentication no', 'KbdInteractiveAuthentication no']
        : []),
      ...(root !== 'keep' ? [`PermitRootLogin ${root}`] : []),
      `MaxAuthTries ${v.text('maxAuthTries') || '3'}`,
      'PubkeyAuthentication yes'
    ]
    const user = DEFAULT_REMOTE_USER
    return [
      {
        name: 'Cek supaya tidak terkunci',
        'ansible.builtin.shell': [
          'set -eu',
          'grep -Eq "^Include /etc/ssh/sshd_config.d/" /etc/ssh/sshd_config || { echo "sshd_config tidak memakai folder sshd_config.d (versi OpenSSH lama). Tidak diubah." >&2; exit 1; }',
          `H=$(getent passwd "${user}" | cut -d: -f6)`,
          `[ -s "$H/.ssh/authorized_keys" ] || { echo "User ${user} belum punya key SSH di authorized_keys. Login password tidak dimatikan supaya Anda tidak terkunci." >&2; exit 1; }`,
          ...(root === 'no'
            ? [
                `[ "${user}" != root ] || { echo "Seasible login sebagai root. Buat user admin dulu (resep User admin) sebelum melarang login root." >&2; exit 1; }`
              ]
            : [])
        ].join('\n'),
        changed_when: false
      },
      {
        name: 'Terapkan pengaturan SSH',
        block: [
          {
            name: 'Tulis pengaturan SSH',
            'ansible.builtin.copy': {
              dest: '/etc/ssh/sshd_config.d/10-seasible.conf',
              content: `${lines.join('\n')}\n`,
              mode: '0644'
            },
            register: 'seasible_sshd'
          },
          {
            name: 'Uji konfigurasi SSH',
            'ansible.builtin.command': 'sshd -t',
            changed_when: false
          },
          {
            name: 'Muat ulang SSH',
            'ansible.builtin.shell': 'systemctl reload ssh 2>/dev/null || systemctl reload sshd',
            when: 'seasible_sshd.changed'
          }
        ],
        rescue: [
          {
            name: 'Batalkan pengaturan SSH',
            'ansible.builtin.file': {
              path: '/etc/ssh/sshd_config.d/10-seasible.conf',
              state: 'absent'
            }
          },
          {
            name: 'Gagal mengamankan SSH',
            'ansible.builtin.fail': {
              msg: "Konfigurasi SSH ditolak, jadi dikembalikan seperti semula: {{ ansible_failed_result.stderr | default(ansible_failed_result.msg) | default('') }}"
            }
          }
        ]
      }
    ]
  }
}

/* ---------- Web server ---------- */

export const caddyRecipe: Recipe = {
  meta: {
    id: 'caddy',
    label: 'Caddy',
    description:
      'Web server dengan HTTPS otomatis. Cukup isi domain dan port aplikasi. Jangan dipasang bersama Nginx di port 80/443.',
    category: 'webserver',
    options: [
      {
        key: 'domain',
        label: 'Domain',
        type: 'text',
        default: '',
        placeholder: 'app.contoh.com',
        hint: 'Kosongkan untuk memasang Caddy saja. Domain harus sudah mengarah ke IP server.',
        ...DOMAIN
      },
      {
        key: 'upstream',
        label: 'Teruskan ke aplikasi',
        type: 'text',
        default: '3000',
        placeholder: '3000 atau 127.0.0.1:3000',
        ...UPSTREAM
      }
    ]
  },
  tasks(v) {
    const domain = v.text('domain')
    const tasks: AnsibleTask[] = [
      aptInstall('Pasang prasyarat repo Caddy', [
        'debian-keyring',
        'debian-archive-keyring',
        'apt-transport-https',
        'curl',
        'gnupg'
      ]),
      {
        name: 'Tambah repo resmi Caddy',
        'ansible.builtin.shell': {
          cmd: [
            "curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg",
            "curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list",
            'chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list'
          ].join('\n'),
          creates: '/etc/apt/sources.list.d/caddy-stable.list'
        }
      },
      {
        name: 'Pasang Caddy',
        'ansible.builtin.apt': { name: 'caddy', state: 'present', update_cache: true }
      }
    ]
    if (domain) {
      tasks.push(
        {
          name: `Atur ${domain}`,
          'ansible.builtin.copy': {
            dest: '/etc/caddy/Caddyfile',
            content: `# Dibuat oleh Seasible.\n${domain} {\n\treverse_proxy ${upstreamAddress(v.text('upstream') || '3000')}\n}\n`,
            mode: '0644',
            validate: 'caddy validate --adapter caddyfile --config %s'
          },
          register: 'seasible_caddyfile'
        },
        {
          name: 'Muat ulang Caddy',
          'ansible.builtin.service': { name: 'caddy', state: 'reloaded' },
          when: 'seasible_caddyfile.changed'
        }
      )
    }
    tasks.push(serviceRunning('Pastikan Caddy berjalan', 'caddy'))
    if (domain)
      tasks.push(
        accessInfo({
          title: `Situs ${domain}`,
          url: `https://${domain}`,
          note: `Caddy meneruskan ke ${upstreamAddress(v.text('upstream') || '3000')} dan mengurus sertifikat HTTPS otomatis.`
        })
      )
    return tasks
  }
}

/** Jenis aplikasi di belakang Nginx; tiap jenis butuh blok `location` yang berbeda. */
type SiteKind = 'proxy' | 'php' | 'spa' | 'static'

const PROXY_HEADERS = [
  '        proxy_http_version 1.1;',
  '        proxy_set_header Upgrade $http_upgrade;',
  '        proxy_set_header Connection $seasible_connection_upgrade;',
  '        proxy_set_header Host $host;',
  '        proxy_set_header X-Real-IP $remote_addr;',
  '        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;',
  '        proxy_set_header X-Forwarded-Proto $scheme;',
  '        proxy_read_timeout 300s;'
]

/** Aset dengan hash di nama file aman di-cache lama oleh browser. */
const ASSET_CACHE = [
  '    location ~* \\.(?:css|js|mjs|map|png|jpe?g|gif|svg|ico|webp|avif|woff2?|ttf)$ {',
  '        expires 30d;',
  '        add_header Cache-Control "public";',
  '        access_log off;',
  '        try_files $uri =404;',
  '    }'
]

const DENY_HIDDEN = ['    location ~ /\\.(?!well-known) {', '        deny all;', '    }']

function siteLocations(kind: SiteKind, upstream: string, root: string): string[] {
  switch (kind) {
    case 'proxy':
      return [
        '    location / {',
        `        proxy_pass http://${upstream};`,
        ...PROXY_HEADERS,
        '    }'
      ]
    case 'php':
      return [
        `    root ${root};`,
        '    index index.php index.html;',
        '    location / {',
        '        try_files $uri $uri/ /index.php?$query_string;',
        '    }',
        '    location ~ \\.php$ {',
        '        include snippets/fastcgi-php.conf;',
        // Socket PHP-FPM dideteksi di server (versi apa pun yang terpasang).
        '        fastcgi_pass unix:{{ seasible_php_sock.stdout }};',
        '        fastcgi_read_timeout 300s;',
        '    }',
        ...DENY_HIDDEN
      ]
    case 'spa':
      return [
        `    root ${root};`,
        '    index index.html;',
        ...ASSET_CACHE,
        '    location / {',
        '        try_files $uri $uri/ /index.html;',
        '    }',
        ...DENY_HIDDEN
      ]
    case 'static':
      return [
        `    root ${root};`,
        '    index index.html index.htm;',
        ...ASSET_CACHE,
        '    location / {',
        '        try_files $uri $uri/ =404;',
        '    }',
        ...DENY_HIDDEN
      ]
  }
}

export const nginxSiteRecipe: Recipe = {
  meta: {
    id: 'nginx-site',
    label: 'Situs Nginx (domain ke aplikasi)',
    description:
      'Arahkan domain ke aplikasi: Node/Go/Python lewat port, PHP/Laravel lewat PHP-FPM, React/Vue (SPA), atau folder statis.',
    category: 'webserver',
    options: [
      {
        key: 'domain',
        label: 'Domain',
        type: 'text',
        default: '',
        placeholder: 'app.contoh.com',
        ...DOMAIN
      },
      {
        key: 'mode',
        label: 'Jenis aplikasi',
        type: 'select',
        default: 'proxy',
        choices: [
          { value: 'proxy', label: 'Aplikasi di port (Node.js, Go, Python, Java, Docker)' },
          { value: 'php', label: 'PHP (Laravel, WordPress, CodeIgniter)' },
          { value: 'spa', label: 'Single-page app (hasil build React, Vue, Angular)' },
          { value: 'static', label: 'Folder HTML statis' }
        ]
      },
      {
        key: 'upstream',
        label: 'Port aplikasi',
        type: 'text',
        default: '3000',
        placeholder: '3000 atau 127.0.0.1:3000',
        hint: 'Untuk "Aplikasi di port". Contoh: Node 3000, Go 8080, Django/Gunicorn 8000.',
        ...UPSTREAM
      },
      {
        key: 'root',
        label: 'Folder web',
        type: 'text',
        default: '',
        placeholder: '/var/www/<domain>',
        hint: 'Untuk PHP, SPA, dan statis. Laravel: arahkan ke folder public, misalnya /var/www/app/public. SPA: folder hasil build (dist).',
        pattern: '^(/[A-Za-z0-9._/-]*)?$',
        patternMessage: 'Path absolut, misalnya /var/www/contoh.'
      },
      {
        key: 'www',
        label: 'Sertakan www.<domain>',
        type: 'boolean',
        default: false,
        hint: 'Pastikan DNS www juga mengarah ke server ini.'
      },
      {
        key: 'maxBody',
        label: 'Batas ukuran upload',
        type: 'text',
        default: '64M',
        placeholder: '64M',
        pattern: '^[0-9]+[kKmMgG]?$',
        patternMessage: 'Contoh: 64M, 512M, 1G.'
      }
    ]
  },
  tasks(v) {
    const domain = v.text('domain')
    if (!domain) throw new Error('Situs Nginx: domain wajib diisi.')
    const kind = (v.text('mode') || 'proxy') as SiteKind
    const root = v.text('root') || `/var/www/${domain}`
    const names = v.bool('www') ? `${domain} www.${domain}` : domain
    const upstream = upstreamAddress(v.text('upstream') || '3000')

    const config = [
      `# Dibuat oleh Seasible (${kind}).`,
      'server {',
      '    listen 80;',
      '    listen [::]:80;',
      `    server_name ${names};`,
      `    client_max_body_size ${v.text('maxBody') || '64M'};`,
      ...siteLocations(kind, upstream, root),
      '}',
      ''
    ].join('\n')

    const available = `/etc/nginx/sites-available/${domain}.conf`
    const enabled = `/etc/nginx/sites-enabled/${domain}.conf`
    const prepare: AnsibleTask[] = []
    if (kind === 'proxy') {
      // Variabel bernama unik supaya tidak bentrok dengan map $connection_upgrade buatan lain.
      prepare.push({
        name: 'Siapkan header WebSocket Nginx',
        'ansible.builtin.copy': {
          dest: '/etc/nginx/conf.d/seasible-websocket.conf',
          content:
            "# Dibuat oleh Seasible: header Connection untuk WebSocket.\nmap $http_upgrade $seasible_connection_upgrade {\n    default upgrade;\n    '' close;\n}\n",
          mode: '0644'
        }
      })
    } else {
      prepare.push({
        name: `Buat folder ${root} bila belum ada`,
        'ansible.builtin.file': { path: root, state: 'directory', mode: '0755' }
      })
    }
    if (kind === 'php') {
      prepare.push(
        {
          name: 'Cari socket PHP-FPM',
          'ansible.builtin.shell':
            "ls /run/php/php*-fpm.sock 2>/dev/null | grep -v '/php-fpm.sock$' | sort -V | tail -n 1",
          register: 'seasible_php_sock',
          changed_when: false,
          failed_when: false
        },
        {
          name: 'PHP-FPM belum terpasang',
          'ansible.builtin.fail': {
            msg: 'Socket PHP-FPM tidak ditemukan di /run/php. Pasang paket PHP (dengan ekstensi fpm) dulu, misalnya tambahkan langkah PHP sebelum Situs Nginx.'
          },
          when: "seasible_php_sock.stdout | default('') == ''"
        }
      )
    }

    return [
      aptInstall('Pasang Nginx bila belum ada', 'nginx'),
      ...prepare,
      {
        name: `Terapkan situs ${domain}`,
        block: [
          {
            name: `Tulis konfigurasi ${domain}`,
            'ansible.builtin.copy': { dest: available, content: config, mode: '0644' },
            register: 'seasible_site'
          },
          {
            name: `Aktifkan ${domain}`,
            'ansible.builtin.file': { src: available, dest: enabled, state: 'link' },
            register: 'seasible_site_link'
          },
          {
            name: 'Uji konfigurasi Nginx',
            'ansible.builtin.command': 'nginx -t',
            changed_when: false
          },
          {
            name: 'Muat ulang Nginx',
            'ansible.builtin.service': { name: 'nginx', state: 'reloaded' },
            when: 'seasible_site.changed or seasible_site_link.changed'
          }
        ],
        rescue: [
          {
            name: `Nonaktifkan ${domain} karena konfigurasinya ditolak`,
            'ansible.builtin.file': { path: enabled, state: 'absent' }
          },
          {
            name: 'Gagal memasang situs',
            'ansible.builtin.fail': {
              msg: "Konfigurasi Nginx ditolak, situs dinonaktifkan supaya situs lain tetap jalan: {{ ansible_failed_result.stderr | default(ansible_failed_result.msg) | default('') }}"
            }
          }
        ]
      },
      accessInfo({
        title: `Situs ${domain}`,
        url: `http://${domain}`,
        note:
          kind === 'proxy'
            ? `Meneruskan ke ${upstream}. Pastikan aplikasinya berjalan (misalnya lewat PM2 atau systemd). Untuk HTTPS, tambahkan Certbot dengan domain ${domain}.`
            : `File situs di ${root}. Upload file aplikasi ke folder itu. Untuk HTTPS, tambahkan Certbot dengan domain ${domain}.`
      })
    ]
  }
}

/* ---------- Bahasa & runtime ---------- */

export const goRecipe: Recipe = {
  meta: {
    id: 'go',
    label: 'Go',
    description: 'Bahasa Go dari go.dev, dipasang di /usr/local/go.',
    category: 'runtime',
    options: [
      {
        key: 'version',
        label: 'Versi',
        type: 'text',
        default: '',
        placeholder: 'Kosongkan untuk versi terbaru',
        pattern: '^(go)?[0-9.]*$',
        patternMessage: 'Contoh: 1.23.4'
      }
    ]
  },
  tasks(v) {
    const version = v.text('version').replace(/^go/, '')
    return [
      {
        name: 'Pasang Go',
        'ansible.builtin.shell': {
          cmd: [
            'set -eu',
            'ARCH=$(dpkg --print-architecture)',
            version
              ? `V=go${version}`
              : "V=$(curl -fsSL 'https://go.dev/VERSION?m=text' | head -n 1)",
            'if /usr/local/go/bin/go version 2>/dev/null | grep -q "$V "; then echo "$V sudah terpasang"; exit 0; fi',
            'curl -fsSL "https://go.dev/dl/$V.linux-$ARCH.tar.gz" -o /tmp/seasible-go.tgz',
            'rm -rf /usr/local/go && tar -C /usr/local -xzf /tmp/seasible-go.tgz && rm -f /tmp/seasible-go.tgz',
            'echo SEASIBLE_CHANGED; /usr/local/go/bin/go version'
          ].join('\n'),
          executable: '/bin/bash'
        },
        register: 'seasible_go',
        changed_when: "'SEASIBLE_CHANGED' in seasible_go.stdout"
      },
      {
        name: 'Tambahkan Go ke PATH',
        'ansible.builtin.copy': {
          dest: '/etc/profile.d/go.sh',
          content: 'export PATH="$PATH:/usr/local/go/bin:$HOME/go/bin"\n',
          mode: '0644'
        }
      }
    ]
  }
}

export const javaRecipe: Recipe = {
  meta: {
    id: 'java',
    label: 'Java (OpenJDK)',
    description: 'Java runtime dan compiler dari repo distro.',
    category: 'runtime',
    options: [
      {
        key: 'version',
        label: 'Versi',
        type: 'select',
        default: 'default',
        choices: [
          { value: 'default', label: 'Bawaan distro (paling aman)' },
          { value: '17', label: 'OpenJDK 17 (LTS)' },
          { value: '21', label: 'OpenJDK 21 (LTS, Ubuntu 22.04+)' }
        ]
      }
    ]
  },
  tasks(v) {
    const version = v.text('version')
    return [
      aptInstall(
        'Pasang Java',
        version === 'default' ? 'default-jdk-headless' : `openjdk-${version}-jdk-headless`
      )
    ]
  }
}

export const pm2Recipe: Recipe = {
  meta: {
    id: 'pm2',
    label: 'PM2',
    description:
      'Process manager untuk aplikasi Node.js: auto-restart dan jalan saat server boot. Butuh Node.js.',
    category: 'runtime',
    options: [
      {
        key: 'user',
        label: 'User yang menjalankan aplikasi',
        type: 'text',
        default: '',
        placeholder: 'Kosongkan untuk user SSH',
        ...PATTERNS.unixUser
      }
    ]
  },
  tasks(v) {
    const user = v.text('user') || DEFAULT_REMOTE_USER
    return [
      {
        name: 'Cek Node.js',
        'ansible.builtin.shell': 'command -v npm',
        changed_when: false,
        register: 'seasible_npm',
        failed_when: false
      },
      {
        name: 'Node.js belum terpasang',
        'ansible.builtin.fail': {
          msg: 'PM2 butuh Node.js. Centang Node.js juga lalu jalankan lagi.'
        },
        when: 'seasible_npm.rc != 0'
      },
      {
        name: 'Pasang PM2',
        'ansible.builtin.shell': { cmd: 'npm install -g pm2', creates: '/usr/bin/pm2' },
        environment: { PATH: '/usr/local/bin:/usr/bin:/bin' }
      },
      {
        name: 'Jalankan PM2 saat server boot',
        'ansible.builtin.shell': {
          cmd: `H=$(getent passwd "${user}" | cut -d: -f6); env PATH="$PATH:/usr/bin" pm2 startup systemd -u "${user}" --hp "$H"`,
          creates: `/etc/systemd/system/pm2-${user}.service`
        }
      }
    ]
  }
}

/* ---------- Tools ---------- */

export const portainerRecipe: Recipe = {
  meta: {
    id: 'portainer',
    label: 'Portainer',
    description:
      'Panel web untuk mengelola container Docker. Docker dipasang otomatis bila belum ada.',
    category: 'tools',
    options: [panelOption(9443), portOption(9443, 'Port panel')]
  },
  tasks(v) {
    const publicPanel = v.text('panel') === 'public'
    const bind = publicPanel ? '' : '127.0.0.1:'
    const port = v.port('port', 9443, 'Port panel')
    return [
      ...ensureDocker(),
      dockerContainer(
        'portainer',
        `-p ${bind}${port}:9443 -v /var/run/docker.sock:/var/run/docker.sock -v portainer_data:/data portainer/portainer-ce:lts`
      ),
      panelInfo('Portainer', port, publicPanel, {
        scheme: 'https',
        note: 'Buat akun admin dalam 5 menit setelah pertama jalan. Sertifikatnya self-signed: lanjutkan saat browser memberi peringatan.'
      })
    ]
  }
}

export const uptimeKumaRecipe: Recipe = {
  meta: {
    id: 'uptime-kuma',
    label: 'Uptime Kuma',
    description:
      'Pantau website dan server, kirim notifikasi (Telegram, WhatsApp, email) saat down.',
    category: 'tools',
    options: [panelOption(3001), portOption(3001, 'Port panel')]
  },
  tasks(v) {
    const publicPanel = v.text('panel') === 'public'
    const port = v.port('port', 3001, 'Port panel')
    return [
      ...ensureDocker(),
      dockerContainer(
        'uptime-kuma',
        `-p ${publicPanel ? '' : '127.0.0.1:'}${port}:3001 -v uptime-kuma:/app/data louislam/uptime-kuma:1`
      ),
      panelInfo('Uptime Kuma', port, publicPanel, {
        note: 'Buat akun admin saat pertama membuka panel.'
      })
    ]
  }
}

export const netdataRecipe: Recipe = {
  meta: {
    id: 'netdata',
    label: 'Netdata',
    description:
      'Monitoring real-time yang sangat detail (CPU, disk, network, service) lewat panel web.',
    category: 'tools',
    options: [panelOption(19999), portOption(19999, 'Port panel')]
  },
  tasks(v) {
    const publicPanel = v.text('panel') === 'public'
    const port = v.port('port', 19999, 'Port panel')
    return [
      {
        name: 'Pasang Netdata',
        'ansible.builtin.shell': {
          cmd: 'curl -fsSL https://get.netdata.cloud/kickstart.sh -o /tmp/netdata-kickstart.sh && sh /tmp/netdata-kickstart.sh --non-interactive --stable-channel --disable-telemetry; rm -f /tmp/netdata-kickstart.sh',
          creates: '/usr/sbin/netdata'
        }
      },
      {
        name: 'Atur alamat panel Netdata',
        'community.general.ini_file': {
          path: '/etc/netdata/netdata.conf',
          section: 'web',
          option: 'bind to',
          value: publicPanel ? '*' : '127.0.0.1',
          mode: '0644'
        },
        register: 'seasible_netdata_conf'
      },
      {
        name: `Atur port panel Netdata ${port}`,
        'community.general.ini_file': {
          path: '/etc/netdata/netdata.conf',
          section: 'web',
          option: 'default port',
          value: String(port),
          mode: '0644'
        },
        register: 'seasible_netdata_port'
      },
      {
        name: 'Muat ulang Netdata',
        'ansible.builtin.service': { name: 'netdata', state: 'restarted' },
        when: 'seasible_netdata_conf.changed or seasible_netdata_port.changed'
      },
      serviceRunning('Pastikan Netdata berjalan', 'netdata'),
      panelInfo('Netdata', port, publicPanel, { note: 'Tanpa login.' })
    ]
  }
}

/* ---------- VPN & jaringan ---------- */

export const tailscaleRecipe: Recipe = {
  meta: {
    id: 'tailscale',
    label: 'Tailscale',
    description:
      'VPN mesh tanpa buka port: akses server dari laptop/HP lewat jaringan pribadi Tailscale.',
    category: 'network',
    options: [
      {
        key: 'authKey',
        label: 'Auth key',
        type: 'text',
        default: '',
        placeholder: 'tskey-auth-...',
        hint: 'Buat di admin Tailscale (Settings, Keys). Disarankan key sekali pakai. Kosongkan untuk login manual lewat Terminal: sudo tailscale up',
        ...TOKEN
      },
      {
        key: 'ssh',
        label: 'Aktifkan Tailscale SSH',
        type: 'boolean',
        default: false
      },
      {
        key: 'exitNode',
        label: 'Jadikan exit node',
        type: 'boolean',
        default: false,
        hint: 'Perangkat lain bisa memakai internet lewat server ini.'
      }
    ]
  },
  tasks(v) {
    const key = v.text('authKey')
    const flags = [
      ...(v.bool('ssh') ? ['--ssh'] : []),
      ...(v.bool('exitNode') ? ['--advertise-exit-node'] : [])
    ].join(' ')
    const tasks: AnsibleTask[] = [
      {
        name: 'Pasang Tailscale',
        'ansible.builtin.shell': {
          cmd: 'curl -fsSL https://tailscale.com/install.sh | sh',
          creates: '/usr/bin/tailscale'
        }
      },
      serviceRunning('Pastikan Tailscale berjalan', 'tailscaled')
    ]
    if (v.bool('exitNode')) {
      tasks.push({
        name: 'Aktifkan IP forwarding untuk exit node',
        'ansible.builtin.shell': [
          "printf 'net.ipv4.ip_forward = 1\\nnet.ipv6.conf.all.forwarding = 1\\n' > /etc/sysctl.d/99-tailscale.conf",
          'sysctl -p /etc/sysctl.d/99-tailscale.conf >/dev/null'
        ].join('\n'),
        changed_when: false
      })
    }
    if (key) {
      tasks.push({
        name: 'Hubungkan ke Tailscale',
        'ansible.builtin.shell': `tailscale status >/dev/null 2>&1 && echo sudah-terhubung || tailscale up --auth-key=${key} ${flags}`,
        register: 'seasible_ts',
        changed_when: "'sudah-terhubung' not in seasible_ts.stdout",
        no_log: true
      })
    } else {
      tasks.push({
        name: 'Langkah berikutnya',
        'ansible.builtin.debug': {
          msg: `Tailscale terpasang. Untuk login, buka Terminal ke server ini lalu jalankan: sudo tailscale up ${flags}`.trim()
        }
      })
    }
    return tasks
  }
}

/**
 * Pasang cloudflared sebagai service dengan token tunnel. Bila server sudah memakai tunnel lain,
 * service-nya diganti; bila tokennya sama, tidak ada yang berubah. `token` boleh berupa ekspresi
 * Jinja (misalnya variabel dari file vars rahasia). Token tidak pernah tampil di log.
 */
export function cloudflaredServiceTasks(token: string): AnsibleTask[] {
  return [
    {
      name: 'Sambungkan server ke tunnel',
      'ansible.builtin.shell': {
        cmd: [
          'set -eu',
          'UNIT=/etc/systemd/system/cloudflared.service',
          'if [ -f "$UNIT" ] && grep -qF -- "$SEASIBLE_CF_TOKEN" "$UNIT"; then echo SEASIBLE_SAME; exit 0; fi',
          'if [ -f "$UNIT" ]; then',
          '  cloudflared service uninstall >/dev/null 2>&1 || true',
          '  rm -f "$UNIT"',
          '  systemctl daemon-reload',
          'fi',
          'cloudflared service install "$SEASIBLE_CF_TOKEN"',
          'echo SEASIBLE_CHANGED'
        ].join('\n'),
        executable: '/bin/bash'
      },
      environment: { SEASIBLE_CF_TOKEN: token },
      register: 'seasible_cf',
      changed_when: "'SEASIBLE_CHANGED' in seasible_cf.stdout",
      failed_when: false,
      no_log: true
    },
    {
      name: 'Gagal menyambungkan tunnel',
      'ansible.builtin.fail': {
        msg: "cloudflared gagal dipasang sebagai service: {{ ((seasible_cf.stderr | default('') | replace(seasible_cf_token, '***')) if seasible_cf_token is defined else (seasible_cf.stderr | default('')))[-600:] }}"
      },
      when: 'seasible_cf.rc | default(1) != 0'
    },
    serviceRunning('Pastikan tunnel berjalan', 'cloudflared')
  ]
}

export const cloudflaredRecipe: Recipe = {
  meta: {
    id: 'cloudflared',
    label: 'Cloudflare Tunnel',
    description:
      'Online-kan aplikasi lewat Cloudflare tanpa membuka port dan tanpa IP publik. Atur domain di dashboard Cloudflare Zero Trust.',
    category: 'network',
    options: [
      {
        key: 'token',
        label: 'Token tunnel',
        type: 'text',
        default: '',
        placeholder: 'eyJhIjoi...',
        hint: 'Dari Cloudflare Zero Trust, Networks, Tunnels, Create tunnel. Kosongkan untuk memasang saja.',
        ...TOKEN
      }
    ]
  },
  tasks(v) {
    const token = v.text('token')
    const tasks: AnsibleTask[] = [
      {
        name: 'Tambah repo resmi Cloudflare',
        'ansible.builtin.shell': {
          cmd: [
            'mkdir -p --mode=0755 /usr/share/keyrings',
            'curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg > /usr/share/keyrings/cloudflare-main.gpg',
            "echo 'deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main' > /etc/apt/sources.list.d/cloudflared.list"
          ].join('\n'),
          creates: '/etc/apt/sources.list.d/cloudflared.list'
        }
      },
      {
        name: 'Pasang cloudflared',
        'ansible.builtin.apt': { name: 'cloudflared', state: 'present', update_cache: true }
      }
    ]
    if (token) tasks.push(...cloudflaredServiceTasks(token))
    return tasks
  }
}
