/**
 * Aturan variabel environment dan deteksi rahasia yang ditulis langsung di playbook.
 * Dipakai bersama oleh editor (renderer), service environment, dan asisten AI (main).
 */

export const ENV_VAR_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/
export const ENV_NAME_MAX = 40
export const ENV_VARS_MAX = 200
export const ENV_VALUE_MAX = 20_000

/** Variabel bawaan Ansible yang tidak boleh ditimpa environment. */
const MAGIC_VARS = new Set([
  'hostvars',
  'groups',
  'group_names',
  'inventory_hostname',
  'inventory_hostname_short',
  'inventory_dir',
  'inventory_file',
  'play_hosts',
  'ansible_play_hosts',
  'ansible_play_batch',
  'playbook_dir',
  'role_path',
  'omit',
  'environment',
  'vars'
])

/** Pesan kesalahan untuk nama variabel, atau null bila valid. */
export function envVarNameProblem(name: string): string | null {
  if (!name) return 'Nama variabel wajib diisi.'
  if (!ENV_VAR_NAME.test(name)) {
    return `"${name}" tidak valid. Pakai huruf, angka, dan garis bawah, diawali huruf (contoh: db_password).`
  }
  if (MAGIC_VARS.has(name)) return `"${name}" adalah variabel bawaan Ansible, pilih nama lain.`
  return null
}

/** Kunci YAML yang biasanya berisi rahasia. */
const SECRET_KEY =
  /(pass(word|wd|phrase)?|secret|token|api[_-]?key|private[_-]?key|access[_-]?key|credential)/i
/** Kunci yang mengandung kata di atas tetapi bukan rahasia, misalnya path atau aturan. */
const NOT_SECRET_KEY =
  /(_file|_path|_dir|_length|_hash|_algo|_policy|authentication|_url|_expire|_expires|_min|_max|_mode|_type|_method|_name|_user|_username|_lock|_ttl|_age)$|^(update_password|no_log|passwordless.*)$/i
const PLAIN_VALUE = /^(true|false|yes|no|on|off|null|none|~|always|on_create|-?\d+(\.\d+)?)$/i
const KEY_LINE = /^(\s*(?:-\s+)?)([A-Za-z_][\w-]*)(\s*:\s+)(.+?)\s*$/

export interface HardcodedSecret {
  /** Nomor baris, mulai dari 1. */
  line: number
  key: string
  value: string
}

function unquote(raw: string): string {
  const text = raw.replace(/\s+#.*$/, '').trim()
  if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'")))
    return text.slice(1, -1)
  return text
}

/** Cari nilai rahasia yang ditulis langsung (bukan lewat `{{ variabel }}`) di playbook. */
export function findHardcodedSecrets(content: string): HardcodedSecret[] {
  const found: HardcodedSecret[] = []
  for (const [index, line] of content.split('\n').entries()) {
    if (/^\s*#/.test(line)) continue
    const match = KEY_LINE.exec(line)
    if (!match) continue
    const key = match[2]
    if (!SECRET_KEY.test(key) || NOT_SECRET_KEY.test(key)) continue
    const raw = match[4]
    if (/^[|>&*!]/.test(raw) || raw.includes('{{') || raw.includes('{%')) continue
    const value = unquote(raw)
    if (value.length < 4 || PLAIN_VALUE.test(value) || /^[/~]/.test(value)) continue
    if (value === REDACTED) continue
    found.push({ line: index + 1, key, value })
  }
  return found
}

export const REDACTED = '<rahasia disembunyikan>'

/** Ganti nilai rahasia yang tertulis langsung dengan penanda, untuk teks yang dikirim ke AI. */
export function redactHardcodedSecrets(content: string): string {
  const lines = content.split('\n')
  for (const secret of findHardcodedSecrets(content)) {
    lines[secret.line - 1] = lines[secret.line - 1].replace(
      KEY_LINE,
      (_all, indent: string, key: string, sep: string) => `${indent}${key}${sep}"${REDACTED}"`
    )
  }
  return lines.join('\n')
}

/** Nama variabel yang cocok untuk sebuah kunci YAML, unik terhadap `taken`. */
export function variableNameFor(key: string, taken: Set<string>): string {
  const clean = key.toLowerCase().replace(/[^a-z0-9_]/g, '_')
  // Nama harus beda dari kuncinya: di blok `vars:`, `api_token: "{{ api_token }}"` membuat
  // Ansible gagal karena variabel merujuk ke dirinya sendiri.
  const base = clean.startsWith('secret_') ? `${clean}_value` : `secret_${clean}`
  let name = base
  for (let n = 2; taken.has(name); n++) name = `${base}_${n}`
  taken.add(name)
  return name
}

/**
 * Pindahkan rahasia tertulis ke variabel: setiap nilai diganti `"{{ nama }}"`.
 * Nilai yang sama memakai variabel yang sama. `existing` berisi nama variabel yang sudah ada
 * beserta nilainya (bila diketahui) supaya tidak bentrok.
 */
export function extractSecrets(
  content: string,
  existing: ReadonlySet<string> = new Set()
): { content: string; variables: { name: string; value: string }[] } {
  const lines = content.split('\n')
  const taken = new Set(existing)
  const byValue = new Map<string, string>()
  const variables: { name: string; value: string }[] = []
  for (const secret of findHardcodedSecrets(content)) {
    let name = byValue.get(secret.value)
    if (!name) {
      name = variableNameFor(secret.key, taken)
      byValue.set(secret.value, name)
      variables.push({ name, value: secret.value })
    }
    const target = name
    lines[secret.line - 1] = lines[secret.line - 1].replace(
      KEY_LINE,
      (_all, indent: string, key: string, sep: string) => `${indent}${key}${sep}"{{ ${target} }}"`
    )
  }
  return { content: lines.join('\n'), variables }
}

/** Sensor nilai rahasia di teks log. Nilai yang terlalu pendek dilewati supaya log tetap terbaca. */
export function maskSecrets(text: string, secrets: readonly string[]): string {
  let out = text
  for (const secret of secrets) {
    if (secret.length >= 4 && out.includes(secret)) out = out.split(secret).join('********')
  }
  return out
}
