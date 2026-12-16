import { IpcChannels } from '@shared/ipc'
import type { AiApprovalMode, AiMessage } from '@shared/types'
import type { AiService } from '../services/ai.service'
import { handle } from './handle'

export function registerAiIpc(ai: AiService): void {
  const ch = IpcChannels.ai
  handle(
    ch.chat,
    (chatId: string, messages: AiMessage[], context?: string, mode?: AiApprovalMode) =>
      ai.chat(
        String(chatId),
        Array.isArray(messages) ? messages : [],
        typeof context === 'string' ? context.slice(0, 2000) : '',
        mode === 'auto' ? 'auto' : 'manual'
      )
  )
  handle(ch.cancel, (chatId: string) => ai.cancel(String(chatId)))
  handle(ch.approve, (approvalId: string, allowed: boolean, autoAfter?: boolean) =>
    ai.approve(String(approvalId), Boolean(allowed), autoAfter === true)
  )
  handle(ch.test, () => ai.test())
}
