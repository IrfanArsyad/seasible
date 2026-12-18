import type { AiSkill } from '@shared/types'
import { parseSkill } from './format'

/** Skill bawaan: file Markdown di folder library, ikut dibundel saat build. */
const FILES = import.meta.glob('./library/*.md', {
  query: '?raw',
  import: 'default',
  eager: true
}) as Record<string, string>

export const BUILTIN_SKILLS: AiSkill[] = Object.entries(FILES)
  .map(([path, text]) => {
    const file = path.split('/').pop()?.replace(/\.md$/, '') ?? path
    return { ...parseSkill(text, file), source: 'builtin' as const }
  })
  .sort((a, b) => a.name.localeCompare(b.name))
