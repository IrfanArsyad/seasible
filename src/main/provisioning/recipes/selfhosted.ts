import { t } from '../../app/locale'
import { tk, translate } from '@shared/i18n'
import { ensureDocker, panelOption, paramHint, portOption, type Recipe } from '../recipe'
import {
  bindPrefix,
  dockerContainer,
  domainOption,
  panelInfo,
  timezoneOption,
  ufwAllow,
  waitForPort
} from './shared'

/**
 * Aplikasi web self-hosted yang populer. Semuanya memakai image Docker resmi proyeknya dan
 * menyimpan data di named volume, jadi aman dijalankan ulang atau diganti port-nya.
 */

const DOMAIN_HINT_TEXT = tk(
  'Untuk dibuka lewat domain + HTTPS: pasang juga "Situs Nginx (domain ke aplikasi)" ke port {port}, lalu Certbot.'
)
const DOMAIN_HINT = (port: number): string => translate('id', DOMAIN_HINT_TEXT, { port })

export const n8nRecipe: Recipe = {
  meta: {
    id: 'n8n',
    label: 'n8n',
    description: tk(
      'Otomasi alur kerja tanpa koding (seperti Zapier): webhook, API, Google Sheets, Telegram, AI.'
    ),
    category: 'apps',
    options: [
      panelOption(5678),
      portOption(5678, tk('Port panel')),
      domainOption(paramHint(DOMAIN_HINT_TEXT, { port: 5678 })),
      timezoneOption()
    ]
  },
  tasks(v) {
    const publicPanel = v.text('panel') === 'public'
    const port = v.port('port', 5678, 'Port panel')
    const domain = v.text('domain')
    const timezone = v.text('timezone') || 'Asia/Jakarta'
    const env = [
      `-e GENERIC_TIMEZONE=${timezone}`,
      `-e TZ=${timezone}`,
      ...(domain
        ? [`-e N8N_HOST=${domain}`, '-e N8N_PROTOCOL=https', `-e WEBHOOK_URL=https://${domain}/`]
        : []),
      // Tanpa HTTPS, browser menolak cookie aman kecuali dibuka dari localhost (mode tunnel).
      ...(publicPanel && !domain ? ['-e N8N_SECURE_COOKIE=false'] : [])
    ].join(' ')
    return [
      ...ensureDocker(),
      dockerContainer(
        'n8n',
        `-p ${bindPrefix(publicPanel)}${port}:5678 -v n8n_data:/home/node/.n8n ${env} n8nio/n8n:latest`
      ),
      waitForPort('n8n', port),
      panelInfo('n8n', port, publicPanel, {
        note: [
          'Buat akun owner saat pertama membuka panel.',
          domain ? `Webhook memakai https://${domain}/. ${DOMAIN_HINT(port)}` : ''
        ]
          .filter(Boolean)
          .join(' ')
      })
    ]
  }
}

export const giteaRecipe: Recipe = {
  meta: {
    id: 'gitea',
    label: 'Gitea',
    description: tk('Git server sendiri seperti GitHub: repo, issue, pull request, dan CI ringan.'),
    category: 'apps',
    options: [
      panelOption(3300),
      portOption(3300, tk('Port web')),
      {
        key: 'sshPort',
        label: tk('Port SSH Git'),
        type: 'text',
        default: '2222',
        placeholder: '2222',
        hint: tk(
          'Untuk git clone lewat SSH. Bukan port 22, supaya tidak bentrok dengan SSH server.'
        ),
        pattern: '^[0-9]{0,5}$',
        patternMessage: tk('Isi angka port 1–65535.')
      }
    ]
  },
  tasks(v) {
    const publicPanel = v.text('panel') === 'public'
    const port = v.port('port', 3300, 'Port web')
    const sshPort = v.port('sshPort', 2222, 'Port SSH Git')
    if (sshPort === port) throw new Error(t('Gitea: port web dan port SSH tidak boleh sama.'))
    return [
      ...ensureDocker(),
      dockerContainer(
        'gitea',
        `-p ${bindPrefix(publicPanel)}${port}:3000 -p ${sshPort}:22 -v gitea:/data -v /etc/localtime:/etc/localtime:ro -e USER_UID=1000 -e USER_GID=1000 gitea/gitea:latest`
      ),
      waitForPort('Gitea', port),
      panelInfo('Gitea', port, publicPanel, {
        note: `Halaman pertama adalah wizard instalasi: pilih database SQLite3 (paling mudah), isi "Gitea Base URL" dengan alamat yang Anda pakai, "SSH Server Port" ${sshPort}, lalu buat akun admin di bagian bawah. ${DOMAIN_HINT(port)}`
      })
    ]
  }
}

export const vaultwardenRecipe: Recipe = {
  meta: {
    id: 'vaultwarden',
    label: 'Vaultwarden',
    description: tk(
      'Password manager sendiri, kompatibel dengan aplikasi dan ekstensi Bitwarden di HP dan browser.'
    ),
    category: 'apps',
    options: [
      panelOption(8222),
      portOption(8222, tk('Port panel')),
      domainOption({
        hint: tk(
          'Wajib untuk dipakai dari HP atau aplikasi Bitwarden: Bitwarden hanya mau lewat HTTPS.'
        )
      }),
      {
        key: 'signups',
        label: tk('Izinkan daftar akun baru'),
        type: 'boolean',
        default: true,
        hint: tk('Matikan setelah akun Anda dibuat, lalu jalankan resep ini lagi.')
      }
    ]
  },
  tasks(v) {
    const publicPanel = v.text('panel') === 'public'
    const port = v.port('port', 8222, 'Port panel')
    const domain = v.text('domain')
    return [
      ...ensureDocker(),
      dockerContainer(
        'vaultwarden',
        `-p ${bindPrefix(publicPanel)}${port}:80 -v vaultwarden:/data -e SIGNUPS_ALLOWED=${v.bool('signups')}${domain ? ` -e DOMAIN=https://${domain}` : ''} vaultwarden/server:latest`
      ),
      waitForPort('Vaultwarden', port),
      panelInfo('Vaultwarden', port, publicPanel, {
        note: [
          'Browser hanya membuka brankas lewat HTTPS atau localhost; mode aman (lewat Seasible) sudah localhost.',
          domain
            ? `Untuk https://${domain}: ${DOMAIN_HINT(port)}`
            : 'Untuk dipakai dari HP, isi domain lalu pasang Situs Nginx dan Certbot.',
          v.bool('signups') ? 'Pendaftaran akun masih terbuka.' : ''
        ]
          .filter(Boolean)
          .join(' ')
      })
    ]
  }
}

export const adminerRecipe: Recipe = {
  meta: {
    id: 'adminer',
    label: 'Adminer',
    description: tk(
      'Kelola database PostgreSQL dan MariaDB/MySQL lewat browser (seperti phpMyAdmin, satu file ringan).'
    ),
    category: 'apps',
    options: [panelOption(8086), portOption(8086, tk('Port panel'))]
  },
  tasks(v) {
    const publicPanel = v.text('panel') === 'public'
    const port = v.port('port', 8086, 'Port panel')
    const listen = `${publicPanel ? '0.0.0.0' : '127.0.0.1'}:${port}`
    return [
      ...ensureDocker(),
      // Jaringan host: Adminer bisa membuka database yang hanya mendengar di 127.0.0.1.
      dockerContainer('adminer', `--network host adminer php -S ${listen} -t /var/www/html`),
      ufwAllow(
        `Buka port ${port} di firewall`,
        publicPanel ? [`allow ${port}/tcp`] : [],
        'seasible_adminer_ufw'
      ),
      waitForPort('Adminer', port),
      panelInfo('Adminer', port, publicPanel, {
        note: 'Server: 127.0.0.1 untuk PostgreSQL, 127.0.0.1:3306 untuk MariaDB (ganti bila port diubah). Login dengan user database yang punya password (buat di menu Database → Buat user); user postgres dan root bawaan memakai login socket sehingga tidak bisa dipakai di sini.'
      })
    ]
  }
}
