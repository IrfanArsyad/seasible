import { IpcChannels } from '@shared/ipc'
import type {
  AiApprovalMode,
  AiChatRecord,
  AiMemoryNoteInput,
  AiMessage,
  AiSkillInput
} from '@shared/types'
import type { AiService } from '../services/ai.service'
import type { ChatHistoryService } from '../services/chat-history.service'
import type { ActionLogService } from '../services/action-log.service'
import type { MemoryService } from '../services/memory.service'
import type { SkillService } from '../services/skill.service'
import { t } from '../app/locale'
import { handle } from './handle'

export function registerAiIpc(
  ai: AiService,
  chats: ChatHistoryService,
  skills: SkillService,
  memory: MemoryService,
  actions: ActionLogService
): void {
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
  handle(ch.models, () => ai.models())
  handle(ch.historyList, () => chats.list())
  handle(ch.historyGet, (id: string) => chats.get(String(id)))
  handle(ch.historySave, (record: AiChatRecord) => {
    if (!record || typeof record !== 'object' || !Array.isArray(record.messages))
      throw new Error(t('Percakapan tidak valid.'))
    return chats.save({
      ...record,
      id: String(record.id),
      title: String(record.title ?? ''),
      createdAt: String(record.createdAt ?? new Date().toISOString()),
      updatedAt: new Date().toISOString(),
      entries: Array.isArray(record.entries) ? record.entries : []
    })
  })
  handle(ch.historyRemove, (id: string) => chats.remove(String(id)))
  handle(ch.skillsList, () => skills.list())
  handle(ch.skillsGet, (name: string) => skills.get(String(name)))
  handle(ch.skillsSave, (skill: AiSkillInput) => {
    if (!skill || typeof skill !== 'object') throw new Error(t('Data skill tidak valid.'))
    return skills.save(skill)
  })
  handle(ch.skillsRemove, (name: string) => skills.remove(String(name)))
  handle(ch.memoryList, () => memory.list())
  handle(ch.memorySave, (note: AiMemoryNoteInput) => {
    if (!note || typeof note !== 'object') throw new Error(t('Catatan tidak valid.'))
    return memory.save(
      {
        id: note.id ? String(note.id) : undefined,
        host: note.host ? String(note.host) : null,
        text: String(note.text ?? '')
      },
      'user'
    )
  })
  handle(ch.memoryRemove, async (id: string) => {
    await memory.remove(String(id))
  })
  handle(ch.memoryForgetFacts, (host: string) => memory.forgetFacts(String(host)))
  handle(ch.actionsList, (host?: string) =>
    actions.list(typeof host === 'string' && host ? host : undefined)
  )
  handle(ch.actionsClear, () => actions.clear())
}
