import type { AiProvider, AiSettings } from '@shared/types'
import type { IconName } from '../components/ui/Icon.svelte'
import type { Hue } from './hues'

export interface AiProviderInfo {
  id: AiProvider
  label: string
  /** Satu baris di kartu pilihan. */
  caption: string
  icon: IconName
  hue: Hue
}

export const AI_PROVIDERS: AiProviderInfo[] = [
  {
    id: 'claude',
    label: 'Claude',
    caption: 'Claude Code · langganan claude.ai',
    icon: 'sparkle',
    hue: 'orange'
  },
  {
    id: 'codex',
    label: 'ChatGPT',
    caption: 'Codex CLI · akun ChatGPT',
    icon: 'bot',
    hue: 'emerald'
  },
  {
    id: 'router',
    label: '9router',
    caption: 'Atau API kompatibel OpenAI',
    icon: 'network',
    hue: 'violet'
  }
]

export const AI_PROVIDER_LABEL: Record<AiProvider, string> = {
  claude: 'Claude',
  codex: 'ChatGPT / Codex',
  router: '9router'
}

export const CLAUDE_MODELS = [
  { value: '', label: 'Default Claude Code', description: 'Ikuti pengaturan CLI' },
  { value: 'opus', label: 'Opus', description: 'Paling cerdas' },
  { value: 'sonnet', label: 'Sonnet', description: 'Cepat dan seimbang' },
  { value: 'haiku', label: 'Haiku', description: 'Paling cepat, hemat kuota' }
]

/** Asisten siap dipakai: provider CLI cukup dipilih, provider API butuh model. */
export function aiConfigured(ai: AiSettings | undefined): boolean {
  if (!ai) return false
  return ai.provider !== 'router' || Boolean(ai.model)
}
