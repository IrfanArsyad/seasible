import { tk } from './i18n'
import type { AiModelOption } from './types'

/**
 * Model Claude Code. Nama lengkap dikirim ke `claude --model`, jadi versinya pasti sama dengan
 * yang tertulis; alias lama (`opus`, `sonnet`, `haiku`) tetap diterima dari pengaturan lama.
 */
export const CLAUDE_MODELS: AiModelOption[] = [
  {
    value: 'claude-opus-5-5',
    label: 'Claude Opus 5.5',
    description: tk('Paling cerdas untuk kerja harian')
  },
  { value: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', description: tk('Cepat dan seimbang') },
  {
    value: 'claude-haiku-5-5',
    label: 'Claude Haiku 5.5',
    description: tk('Paling cepat, hemat kuota')
  },
  {
    value: 'claude-fable-5-2',
    label: 'Claude Fable 5.2',
    description: tk('Paling kuat, kuota cepat habis')
  }
]

export const DEFAULT_CLAUDE_MODEL = CLAUDE_MODELS[0].value

const CLAUDE_ALIASES: Record<string, string> = {
  opus: tk('Opus (versi terbaru)'),
  sonnet: tk('Sonnet (versi terbaru)'),
  haiku: tk('Haiku (versi terbaru)')
}

/** Nama yang mudah dibaca untuk model Claude yang tersimpan. */
export function claudeModelLabel(value: string): string {
  return CLAUDE_MODELS.find((m) => m.value === value)?.label ?? CLAUDE_ALIASES[value] ?? value
}
