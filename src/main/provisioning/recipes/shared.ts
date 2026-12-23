import { tk } from '@shared/i18n'
import { createHash } from 'node:crypto'
import type { RecipeOption } from '@shared/types'
import { accessInfo, HOST_ADDRESS, type AnsibleTask, type OptionHint } from '../recipe'

/**
 * Potongan task yang dipakai banyak resep: container Docker, info panel, password tersimpan di
 * server, dan aturan firewall.
 */

/** Folder rahasia di server (password yang dibuat Seasible), hanya bisa dibaca root. */
export const SECRET_DIR = '/root/.seasible'

const secretRegister = (id: string): string => `seasible_secret_${id.replace(/-/g, '_')}`

/** Lokasi file password `id` di server. Dipakai di skrip sebagai `"$(cat ...)"`. */
export const secretPath = (id: string): string => `${SECRET_DIR}/${id}`

/** Isi password `id` untuk info akses. Saat check mode password belum dibuat. */
export const secretValue = (id: string): string =>
  `{{ ${secretRegister(id)}.stdout | default('(dibuat saat run sungguhan)') }}`

/**
 * Buat password acak sekali lalu simpan (0600) di server, supaya run berikutnya memakai password
 * yang sama. Aplikasi yang membaca password hanya saat pertama dibuat (database, panel) tetap cocok.
 */
export function ensureSecret(id: string): AnsibleTask {
  const file = secretPath(id)
  return {
    name: `Siapkan password ${id}`,
    'ansible.builtin.shell': [
      'set -e',
      `install -d -m 700 ${SECRET_DIR}`,
      `[ -s ${file} ] || (head -c 64 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24 > ${file})`,
      `chmod 600 ${file}`,
      `cat ${file}`
    ].join('\n'),
    register: secretRegister(id),
    changed_when: false,
    no_log: true
  }
}

/**
 * Jalankan container. Bila sudah ada dengan pengaturan sama, cukup pastikan berjalan; bila
 * pengaturannya berubah (misalnya port), container dibuat ulang. Data di named volume tetap aman.
 * `runArgs` boleh memuat `"$(cat <secretPath>)"`: password dibaca di server, tidak tampil di log.
 */
export function dockerContainer(name: string, runArgs: string): AnsibleTask {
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

/** Buat jaringan Docker bila belum ada, supaya container saling kenal lewat nama. */
export function dockerNetwork(name: string): AnsibleTask {
  return {
    name: `Siapkan jaringan Docker ${name}`,
    'ansible.builtin.shell': `docker network inspect ${name} >/dev/null 2>&1 || { docker network create ${name} >/dev/null && echo SEASIBLE_CHANGED; }`,
    register: 'seasible_docker_network',
    changed_when: "'SEASIBLE_CHANGED' in seasible_docker_network.stdout"
  }
}

/** Tunggu port terbuka di server. Dilewati saat check mode karena tidak ada yang dijalankan. */
export function waitForPort(label: string, port: number, timeout = 180): AnsibleTask {
  return {
    name: `Tunggu ${label} siap di port ${port}`,
    'ansible.builtin.wait_for': { host: '127.0.0.1', port, timeout },
    when: 'not ansible_check_mode'
  }
}

/** Awalan `-p` Docker: mode aman hanya mendengar di 127.0.0.1. */
export const bindPrefix = (publicAccess: boolean): string => (publicAccess ? '' : '127.0.0.1:')

export function panelInfo(
  name: string,
  port: number,
  publicPanel: boolean,
  options: {
    scheme?: 'http' | 'https'
    note?: string
    username?: string
    password?: string
    path?: string
  } = {}
): AnsibleTask {
  const scheme = options.scheme ?? 'http'
  const privateNote = `Panel hanya terbuka di server. Buka dari Seasible: menu Terminal, bagian "Panel web di server", port ${port}.`
  return accessInfo({
    title: name,
    url: `${scheme}://${publicPanel ? HOST_ADDRESS : '127.0.0.1'}:${port}${options.path ?? ''}`,
    username: options.username,
    password: options.password,
    note: [publicPanel ? '' : privateNote, options.note ?? ''].filter(Boolean).join(' ')
  })
}

/**
 * Tambah aturan UFW bila firewall aktif, misalnya `allow 9100/tcp` atau
 * `allow from 10.0.0.5 to any port 9100 proto tcp`. Port yang di-publish Docker tidak lewat UFW.
 */
export function ufwAllow(name: string, rules: string[], register: string): AnsibleTask {
  return {
    name,
    'ansible.builtin.shell': [
      'if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then',
      ...rules.map((rule) => `  ufw ${rule} | grep -q "Rule added" && echo "ufw: ${rule}"`),
      '  true',
      'fi'
    ].join('\n'),
    register,
    changed_when: `'ufw:' in ${register}.stdout`
  }
}

/** Opsi zona waktu untuk aplikasi yang mencatat jadwal. */
export function timezoneOption(): RecipeOption {
  return {
    key: 'timezone',
    label: tk('Zona waktu'),
    type: 'text',
    default: 'Asia/Jakarta',
    pattern: '^[A-Za-z0-9_+/-]+$',
    patternMessage: tk('Contoh: Asia/Jakarta')
  }
}

/** Opsi domain opsional untuk aplikasi yang nanti dibuka lewat Situs Nginx + Certbot. */
export function domainOption(hint: OptionHint): RecipeOption {
  return {
    key: 'domain',
    label: tk('Domain (opsional)'),
    type: 'text',
    default: '',
    placeholder: tk('app.contoh.com'),
    ...hint,
    pattern: '^(([A-Za-z0-9-]+\\.)+[A-Za-z]{2,})?$',
    patternMessage: tk('Isi domain saja, misalnya app.contoh.com.')
  }
}
