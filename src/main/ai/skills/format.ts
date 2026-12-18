import { parse as parseYaml, stringify } from 'yaml'
import type { AiSkill, AiSkillInput } from '@shared/types'

/**
 * Format file skill: frontmatter sederhana (name, title, description, tags) lalu isi Markdown.
 *
 * ---
 * name: nginx
 * title: Nginx
 * description: Satu baris kapan skill ini dipakai.
 * tags: [web, proxy, 502]
 * ---
 * # Isi
 */

export const SKILL_NAME = /^[a-z0-9][a-z0-9-]{1,47}$/
export const MAX_SKILL_BYTES = 60_000

type Parsed = Omit<AiSkill, 'source' | 'overrides'>

function text(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}

function tagList(value: unknown): string[] {
  const items = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : []
  return items.map((t) => text(t).toLowerCase()).filter(Boolean)
}

/** Frontmatter `key: value` per baris; baris lanjutan (diawali spasi) digabung ke kunci sebelumnya. */
function looseMeta(block: string): Record<string, unknown> {
  const meta: Record<string, string> = {}
  let key = ''
  for (const line of block.split('\n')) {
    const kv = /^([a-z_]+)\s*:\s*(.*)$/i.exec(line)
    if (kv) {
      key = kv[1].toLowerCase()
      meta[key] = kv[2]
    } else if (key && /^\s/.test(line)) {
      meta[key] += ` ${line.trim()}`
    }
  }
  const unquote = (v: string): string => v.trim().replace(/^(["'])(.*)\1$/, '$2')
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(meta)) {
    const value = v.trim()
    out[k] =
      k === 'tags'
        ? value
            .replace(/^\[|\]$/g, '')
            .split(',')
            .map(unquote)
        : unquote(value)
  }
  return out
}

/** Baca file skill. `fallbackName` dipakai bila frontmatter tidak punya name. */
export function parseSkill(source: string, fallbackName: string): Parsed {
  const raw = source.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  let meta: Record<string, unknown> = {}
  let content = raw
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(raw)
  if (match) {
    try {
      const parsed = parseYaml(match[1]) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
        meta = parsed as Record<string, unknown>
    } catch {
      // YAML tidak valid (misalnya judul berisi titik dua): baca per baris.
      meta = looseMeta(match[1])
    }
    content = raw.slice(match[0].length)
  }
  const heading = /^#\s+(.+)$/m.exec(content)?.[1]?.trim()
  const name = text(meta.name) || fallbackName
  return {
    name,
    title: text(meta.title) || heading || name,
    description: text(meta.description),
    tags: tagList(meta.tags),
    content: content.trim()
  }
}

/** Tulis skill kembali ke format file. */
export function renderSkill(input: AiSkillInput): string {
  const line = (v: string): string => v.replace(/[\r\n]+/g, ' ').trim()
  const meta = stringify(
    {
      name: input.name,
      title: line(input.title),
      description: line(input.description),
      tags: input.tags.map(line).filter(Boolean)
    },
    { lineWidth: 0, flowCollectionPadding: false }
  )
  return `---\n${meta}---\n\n${input.content.replace(/\r\n/g, '\n').trim()}\n`
}

/** Kesalahan input skill, atau null bila valid. */
export function skillProblem(input: AiSkillInput): string | null {
  if (!SKILL_NAME.test(input.name))
    return 'Nama skill hanya huruf kecil, angka, dan tanda minus (2–48 karakter), misalnya "laravel-octane".'
  if (!input.title.trim()) return 'Judul skill wajib diisi.'
  if (!input.description.trim()) return 'Deskripsi skill wajib diisi (kapan skill ini dipakai).'
  if (!input.content.trim()) return 'Isi skill kosong.'
  if (Buffer.byteLength(input.content, 'utf8') > MAX_SKILL_BYTES)
    return 'Isi skill terlalu panjang. Pecah menjadi beberapa skill.'
  return null
}

/** Skor kecocokan sederhana untuk pencarian skill. */
export function skillScore(skill: Parsed, query: string): number {
  const words = query
    .toLowerCase()
    .split(/[^a-z0-9.-]+/)
    .filter((w) => w.length > 1)
  if (!words.length) return 0
  const head = `${skill.name} ${skill.title} ${skill.tags.join(' ')}`.toLowerCase()
  const desc = skill.description.toLowerCase()
  const body = skill.content.toLowerCase()
  let score = 0
  for (const w of words) {
    if (head.includes(w)) score += 5
    if (desc.includes(w)) score += 3
    if (body.includes(w)) score += 1
  }
  return score
}
