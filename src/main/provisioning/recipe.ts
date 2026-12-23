import { tk, translate } from '@shared/i18n'
import type { RecipeMeta, RecipeOption, RecipeOptionValue, RunAccess } from '@shared/types'
import { portError } from '@shared/validation'
import { ACCESS_MARKER } from '../ansible/run-output'

/** Satu task Ansible dalam bentuk objek. Diubah ke YAML oleh composer. */
export type AnsibleTask = { name: string } & Record<string, unknown>

export interface Recipe {
  meta: RecipeMeta
  /** True bila task memakai facts, misalnya `ansible_distribution`. */
  needsFacts?: boolean
  tasks(values: RecipeValues): AnsibleTask[]
}

/** Nilai opsi yang sudah divalidasi dan diisi default oleh composer. */
export class RecipeValues {
  constructor(private readonly values: Record<string, RecipeOptionValue>) {}

  text(key: string): string {
    return String(this.values[key] ?? '').trim()
  }

  bool(key: string): boolean {
    return this.values[key] === true
  }

  /** Port dari isian teks; kosong = `fallback`. Ditolak bila di luar 1–65535 atau port SSH. */
  port(key: string, fallback: number, label = 'Port'): number {
    const text = this.text(key)
    if (!text) return fallback
    const error = portError(text)
    if (error) throw new Error(`${label}: ${error}`)
    return Number(text)
  }

  /** Teks yang dipisah koma atau baris baru menjadi daftar. */
  list(key: string): string[] {
    return this.text(key)
      .split(/[,\n]/)
      .map((item) => item.trim())
      .filter(Boolean)
  }
}

/* ---------- Pola validasi yang sering dipakai ---------- */

export const PATTERNS = {
  packageList: {
    pattern: '^[A-Za-z0-9.+_:,\\s-]*$',
    patternMessage: tk('Pisahkan nama paket dengan koma.')
  },
  version: {
    pattern: '^[A-Za-z0-9._*/-]+$',
    patternMessage: tk('Hanya huruf, angka, titik, dan tanda hubung.')
  },
  unixUser: {
    pattern: '^([a-z_][a-z0-9_-]*)?$',
    patternMessage: tk('Gunakan huruf kecil, angka, garis bawah, atau tanda hubung.')
  },
  identifier: {
    pattern: '^([A-Za-z_][A-Za-z0-9_]*)?$',
    patternMessage: tk('Gunakan huruf, angka, dan garis bawah, diawali huruf.')
  },
  port: {
    pattern: '^[0-9]{0,5}$',
    patternMessage: tk('Isi angka port 1–65535.')
  }
} as const

export type OptionHint = Pick<RecipeOption, 'hint' | 'hintI18n'>

/**
 * Petunjuk opsi yang berparameter. `text` adalah kunci terjemahan (ditandai `tk`), misalnya
 * `Bawaan {port}.`; `hint` diisi teks jadinya untuk AI dan tampilan bahasa Indonesia.
 */
export function paramHint(text: string, params: Record<string, string | number>): OptionHint {
  return { hint: translate('id', text, params), hintI18n: { text, params } }
}

/** Isian port custom dengan nilai bawaan. Dibaca dengan `values.port('port', bawaan)`. */
export function portOption(defaultPort: number, label = 'Port', hint?: string): RecipeOption {
  return {
    key: 'port',
    label,
    type: 'text',
    default: String(defaultPort),
    placeholder: String(defaultPort),
    ...(hint
      ? { hint }
      : paramHint(tk('Bawaan {port}. Ganti bila port itu sudah dipakai aplikasi lain.'), {
          port: defaultPort
        })),
    ...PATTERNS.port
  }
}

/** User yang dipakai bila isian user dikosongkan: user SSH ke server tersebut. */
export const DEFAULT_REMOTE_USER = "{{ ansible_user | default(lookup('env', 'USER')) }}"

/** Alamat server di inventory, untuk URL yang dibuka dari komputer pengguna. */
export const HOST_ADDRESS = '{{ ansible_host | default(inventory_hostname) }}'

/* ---------- Pembuat task yang sering dipakai ---------- */

/**
 * Laporkan cara membuka hasil pemasangan (URL, user, password, catatan). Seasible membacanya dari
 * output run dan menampilkannya sebagai kartu "Akses" setelah run selesai. Nilai boleh berisi
 * Jinja, misalnya password yang dibaca dari server.
 */
export function accessInfo(info: Omit<RunAccess, 'host'>): AnsibleTask {
  const fields = Object.fromEntries(Object.entries(info).filter(([, value]) => value))
  // Baris yang mudah dibaca untuk log, lalu penanda yang dibaca Seasible.
  const lines = [
    info.url ? `${info.title}: ${info.url}` : info.title,
    info.username && `User: ${info.username}`,
    info.password && `Password: ${info.password}`,
    info.note
  ].filter(Boolean)
  return {
    name: `Info akses ${info.title}`,
    'ansible.builtin.debug': {
      msg: [...lines, `${ACCESS_MARKER}{{ seasible_access | to_json | b64encode }}`]
    },
    vars: { seasible_access: fields }
  }
}

export function aptInstall(name: string, packages: string | string[]): AnsibleTask {
  return {
    name,
    'ansible.builtin.apt': {
      name: packages,
      state: 'present',
      update_cache: true,
      cache_valid_time: 3600
    }
  }
}

/** Perintah tes konfigurasi yang aman (tidak menyalakan apa pun), hanya untuk service yang mendukung. */
function configTestFor(service: string): string | null {
  if (service === 'nginx') return 'nginx -t'
  if (/^php[0-9.]+-fpm$/.test(service)) return `${service} -t`
  return null
}

/**
 * Nyalakan service. Bila gagal, kumpulkan diagnosa (systemctl, journalctl, port yang dipakai)
 * dan tampilkan di log run, supaya penyebabnya terlihat tanpa perlu SSH ke server.
 */
export function serviceRunning(name: string, service: string): AnsibleTask {
  const configTest = configTestFor(service)
  return {
    name,
    block: [
      {
        name,
        'ansible.builtin.service': { name: service, state: 'started', enabled: true }
      }
    ],
    rescue: [
      {
        name: `Diagnosa ${service}`,
        'ansible.builtin.shell': [
          `echo "== systemctl status ${service}"`,
          `systemctl status ${service} --no-pager -l 2>&1 | tail -n 15`,
          `echo "== journalctl -u ${service} (30 baris terakhir)"`,
          `journalctl -u ${service} -n 30 --no-pager 2>&1`,
          ...(configTest ? ['echo "== tes konfigurasi"', `${configTest} 2>&1 || true`] : []),
          'echo "== port TCP yang sedang dipakai"',
          'ss -ltnp 2>&1 | head -n 25'
        ].join('\n'),
        register: 'seasible_diag',
        changed_when: false,
        failed_when: false
      },
      {
        name: `Hasil diagnosa ${service}`,
        'ansible.builtin.debug': { var: 'seasible_diag.stdout_lines' }
      },
      {
        name: `Gagal menyalakan ${service}`,
        'ansible.builtin.fail': {
          msg: [
            `Service ${service} gagal dinyalakan: {{ ansible_failed_result.msg | default('tanpa pesan') | trim }}.`,
            "{{ ' Port yang dibutuhkan sudah dipakai program lain, lihat daftar port di diagnosa.' if 'Address already in use' in seasible_diag.stdout else '' }}",
            "{{ ' Konfigurasi service bermasalah, lihat bagian konfigurasi di diagnosa.' if ('test failed' in seasible_diag.stdout or 'emerg' in seasible_diag.stdout) else '' }}",
            ' Diagnosa lengkap ada di log di atas.'
          ].join('')
        }
      }
    ]
  }
}

/** Pasang Docker dengan skrip resmi bila belum ada, lalu pastikan service-nya berjalan. */
export function ensureDocker(): AnsibleTask[] {
  return [
    {
      name: 'Pasang Docker bila belum ada',
      'ansible.builtin.shell': {
        cmd: 'curl -fsSL https://get.docker.com | sh',
        creates: '/usr/bin/docker'
      }
    },
    serviceRunning('Pastikan Docker berjalan', 'docker')
  ]
}

/**
 * Opsi akses panel web: `tunnel` hanya mendengar di 127.0.0.1 server (dibuka lewat Seasible),
 * `public` terbuka ke internet.
 */
export function panelOption(port: number): RecipeOption {
  return {
    key: 'panel',
    label: tk('Akses panel web'),
    type: 'select',
    default: 'tunnel',
    choices: [
      { value: 'tunnel', label: tk('Hanya lewat Seasible (aman)') },
      { value: 'public', label: tk('Terbuka ke internet') }
    ],
    ...paramHint(
      tk('Mode aman: buka dari menu Terminal, bagian "Panel web di server" (port bawaan {port}).'),
      { port }
    )
  }
}
