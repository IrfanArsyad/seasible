import type { AiProvider, AiSettings } from '@shared/types'
import { tk } from '@shared/i18n'
import type { IconName } from '../components/ui/Icon.svelte'
import type { Hue } from './hues'

export interface AiProviderInfo {
  id: AiProvider
  label: string
  /** Satu baris di kartu pilihan. Ditandai `tk`, tampilkan dengan `t()`. */
  caption: string
  icon: IconName
  hue: Hue
}

export const AI_PROVIDERS: AiProviderInfo[] = [
  {
    id: 'claude',
    label: 'Claude',
    caption: tk('Claude Code · langganan claude.ai'),
    icon: 'sparkle',
    hue: 'orange'
  },
  {
    id: 'codex',
    label: 'ChatGPT',
    caption: tk('Codex CLI · akun ChatGPT'),
    icon: 'bot',
    hue: 'emerald'
  },
  {
    id: 'router',
    label: '9router',
    caption: tk('Atau API kompatibel OpenAI'),
    icon: 'network',
    hue: 'violet'
  }
]

export const AI_PROVIDER_LABEL: Record<AiProvider, string> = {
  claude: 'Claude',
  codex: 'ChatGPT / Codex',
  router: '9router'
}

export { CLAUDE_MODELS, claudeModelLabel } from '@shared/ai-models'

/** Asisten siap dipakai: provider CLI cukup dipilih, provider API butuh model. */
export function aiConfigured(ai: AiSettings | undefined): boolean {
  if (!ai) return false
  return ai.provider !== 'router' || Boolean(ai.model)
}
