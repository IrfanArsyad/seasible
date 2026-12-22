import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { AiModelOption } from '@shared/types'

export { CLAUDE_MODELS, DEFAULT_CLAUDE_MODEL } from '@shared/ai-models'

interface CodexCacheModel {
  slug?: string
  display_name?: string
  description?: string
  visibility?: string
  priority?: number
}

/** Folder konfigurasi Codex CLI (bisa dipindah lewat `CODEX_HOME`). */
export function codexHome(env: NodeJS.ProcessEnv = process.env): string {
  return env.CODEX_HOME?.trim() || join(homedir(), '.codex')
}

/** Ambil daftar model yang ditampilkan Codex CLI sendiri dari cache-nya. */
export function parseCodexModels(raw: string): AiModelOption[] {
  let data: { models?: CodexCacheModel[] }
  try {
    data = JSON.parse(raw) as { models?: CodexCacheModel[] }
  } catch {
    return []
  }
  return (Array.isArray(data.models) ? data.models : [])
    .filter((m) => typeof m.slug === 'string' && m.slug && (m.visibility ?? 'list') === 'list')
    .sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999))
    .map((m) => ({
      value: m.slug as string,
      label: m.display_name || (m.slug as string),
      description: m.description?.trim() || undefined
    }))
}

export async function codexModels(home = codexHome()): Promise<AiModelOption[]> {
  try {
    return parseCodexModels(await readFile(join(home, 'models_cache.json'), 'utf8'))
  } catch {
    return []
  }
}
