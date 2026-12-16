/** Aturan penamaan yang sama dipakai di form (renderer) dan di service (main). */

/** Nama group dan nama variabel Ansible. */
export const ANSIBLE_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/

/** Alias host di inventory. */
export const HOST_ALIAS = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/

/** Nama file playbook, sekaligus mencegah path traversal. */
export const PLAYBOOK_FILENAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]*\.ya?ml$/

export const RESERVED_GROUPS = ['all', 'ungrouped']

/* ---------- Database ---------- */

export const DB_USER_NAME = /^[a-z_][a-z0-9_]{0,31}$/
export const DB_NAME = /^[a-z_][a-z0-9_]{0,62}$/
export const DB_MYSQL_HOST = /^[A-Za-z0-9.%:_-]{1,60}$/
export const DB_PASSWORD_MIN = 8
export const DB_PASSWORD_MAX = 128
export const DEFAULT_MYSQL_HOST = 'localhost'

/** User bawaan sistem yang tidak boleh diubah atau dihapus dari aplikasi. */
export const PROTECTED_DB_USERS: ReadonlySet<string> = new Set([
  'postgres',
  'root',
  'mysql.sys',
  'mariadb.sys',
  'mysql.session',
  'mysql.infoschema',
  'debian-sys-maint'
])

/** Database bawaan sistem yang tidak boleh dihapus dari aplikasi. */
export const PROTECTED_DATABASES: ReadonlySet<string> = new Set([
  'postgres',
  'template0',
  'template1',
  'mysql',
  'information_schema',
  'performance_schema',
  'sys'
])

/** Port TCP. Di bawah 1024 tetap boleh (database berjalan sebagai root lalu turun hak). */
export function portError(value: unknown): string | undefined {
  const port = Number(value)
  if (!Number.isInteger(port) || port < 1 || port > 65535) return 'Port harus angka 1–65535.'
  if (port === 22) return 'Port 22 dipakai SSH. Pilih port lain.'
  return undefined
}

/** Sumber koneksi: `any`, alamat IPv4/IPv6, atau CIDR. */
const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}(\/([12]?\d|3[0-2]))?$/
const IPV6 = /^[0-9a-fA-F:]{2,39}(\/(\d|[1-9]\d|1[01]\d|12[0-8]))?$/

export function allowFromError(value: string): string | undefined {
  const text = value.trim()
  if (text === 'any') return undefined
  if (IPV4.test(text) || (text.includes(':') && IPV6.test(text))) return undefined
  return 'Isi alamat IP atau CIDR, misalnya 203.0.113.5 atau 10.0.0.0/24.'
}
