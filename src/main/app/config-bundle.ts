import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, relative, sep } from 'node:path'
import { t } from './locale'

/**
 * Paket konfigurasi untuk pindah komputer atau cadangan manual. Rahasia (password, passphrase,
 * token, API key) tersimpan terenkripsi khusus komputer ini di secrets.json, jadi tidak ikut.
 */

export const BUNDLE_FORMAT = 'seasible-config'
export const BUNDLE_VERSION = 1

/** File JSON yang ikut: tidak berisi nilai rahasia. */
export const BUNDLE_JSON = [
  'data/inventory.json',
  'data/workflows.json',
  'data/environments.json',
  'data/memory.json',
  'data/settings.json',
  'data/cloudflare.json',
  'data/known-hosts.json'
] as const

/** Folder teks yang ikut beserta isinya. */
export const BUNDLE_DIRS = ['data/skills', 'workspace/playbooks'] as const

const MAX_FILE = 2 * 1024 * 1024
const MAX_TOTAL = 50 * 1024 * 1024

export interface ConfigBundle {
  format: typeof BUNDLE_FORMAT
  version: number
  exportedAt: string
  appVersion: string
  /** Path relatif terhadap folder data aplikasi → isi (objek untuk JSON, teks untuk file lain). */
  files: Record<string, unknown>
}

export interface BundleSummary {
  hosts: number
  groups: number
  workflows: number
  playbooks: number
  skills: number
  notes: number
  environments: number
}

const toPosix = (p: string): string => p.split(sep).join('/')

async function walk(root: string): Promise<string[]> {
  const out: string[] = []
  const visit = async (dir: string): Promise<void> => {
    let entries
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) await visit(full)
      else if (entry.isFile()) out.push(full)
    }
  }
  await visit(root)
  return out
}

export async function buildBundle(root: string, appVersion: string): Promise<ConfigBundle> {
  const files: Record<string, unknown> = {}
  let total = 0
  for (const name of BUNDLE_JSON) {
    try {
      const text = await readFile(join(root, name), 'utf8')
      files[name] = JSON.parse(text)
      total += text.length
    } catch {
      // File belum ada (fitur belum dipakai): lewati.
    }
  }
  for (const dir of BUNDLE_DIRS) {
    for (const file of await walk(join(root, dir))) {
      const size = (await stat(file)).size
      if (size > MAX_FILE) continue
      total += size
      if (total > MAX_TOTAL)
        throw new Error(t('Konfigurasi terlalu besar untuk diekspor (> 50 MB).'))
      files[toPosix(relative(root, file))] = await readFile(file, 'utf8')
    }
  }
  return {
    format: BUNDLE_FORMAT,
    version: BUNDLE_VERSION,
    exportedAt: new Date().toISOString(),
    appVersion,
    files
  }
}

/** Path di dalam paket hanya boleh menunjuk file yang memang bagian dari konfigurasi. */
export function allowedPath(path: string): boolean {
  if (path.includes('\\') || path.split('/').some((p) => p === '..' || p === '')) return false
  if ((BUNDLE_JSON as readonly string[]).includes(path)) return true
  return BUNDLE_DIRS.some((dir) => path.startsWith(`${dir}/`))
}

/** Baca dan periksa paket; melempar pesan yang jelas bila file bukan paket Seasible. */
export function parseBundle(text: string): ConfigBundle {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error(t('File ini bukan JSON yang valid.'))
  }
  const bundle = data as Partial<ConfigBundle>
  if (bundle?.format !== BUNDLE_FORMAT || typeof bundle.files !== 'object' || !bundle.files)
    throw new Error(t('File ini bukan ekspor konfigurasi Seasible.'))
  if (typeof bundle.version !== 'number' || bundle.version > BUNDLE_VERSION)
    throw new Error(t('Ekspor ini dari versi Seasible yang lebih baru. Perbarui aplikasi dulu.'))
  for (const [path, content] of Object.entries(bundle.files)) {
    if (!allowedPath(path)) throw new Error(t('Isi paket tidak dikenal: {path}', { path }))
    const json = path.endsWith('.json') && !path.startsWith('workspace/')
    if (json ? typeof content !== 'object' || content === null : typeof content !== 'string')
      throw new Error(t('Isi {path} rusak.', { path }))
  }
  return bundle as ConfigBundle
}

export function summarize(bundle: ConfigBundle): BundleSummary {
  const f = bundle.files
  const count = (v: unknown): number => (Array.isArray(v) ? v.length : 0)
  const inv = (f['data/inventory.json'] ?? {}) as { hosts?: unknown; groups?: unknown }
  const paths = Object.keys(f)
  return {
    hosts: count(inv.hosts),
    groups: count(inv.groups),
    workflows: count((f['data/workflows.json'] as { workflows?: unknown })?.workflows),
    playbooks: paths.filter((p) => p.startsWith('workspace/playbooks/')).length,
    skills: paths.filter((p) => p.startsWith('data/skills/')).length,
    notes: count((f['data/memory.json'] as { notes?: unknown })?.notes),
    environments: count((f['data/environments.json'] as { environments?: unknown })?.environments)
  }
}

/** Tulis isi paket ke folder data. Folder yang ada di paket diganti seluruhnya. */
export async function applyBundle(root: string, bundle: ConfigBundle): Promise<void> {
  const paths = Object.keys(bundle.files)
  for (const dir of BUNDLE_DIRS)
    if (paths.some((p) => p.startsWith(`${dir}/`)))
      await rm(join(root, dir), { recursive: true, force: true })
  for (const [path, content] of Object.entries(bundle.files)) {
    const target = join(root, ...path.split('/'))
    await mkdir(dirname(target), { recursive: true })
    await writeFile(
      target,
      typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`,
      'utf8'
    )
  }
}
