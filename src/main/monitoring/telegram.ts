import type { ServerAlert, TelegramChat, TelegramSettings } from '@shared/types'
import { t } from '../app/locale'

/**
 * Notifikasi server ke Telegram lewat Bot API milik pengguna. Pesan berupa teks biasa
 * (tanpa parse_mode) supaya nama server atau path tidak merusak format.
 */

const API = 'https://api.telegram.org'
const TIMEOUT_MS = 15_000
/** Batas Telegram 4096 karakter per pesan; sisakan ruang untuk penutup. */
const MAX_MESSAGE = 3_800

export function alertMessage(fresh: ServerAlert[], recovered: ServerAlert[]): string {
  const lines: string[] = []
  if (fresh.length) {
    lines.push(
      fresh.length > 1
        ? `⚠️ ${t('Seasible: {n} masalah server baru', { n: fresh.length })}`
        : `⚠️ ${t('Seasible: masalah server')}`
    )
    for (const a of fresh) lines.push('', `• ${a.title}`, `  ${a.detail}`)
  }
  if (recovered.length) {
    if (lines.length) lines.push('')
    lines.push(
      recovered.length > 1
        ? `✅ ${t('{n} masalah sudah pulih', { n: recovered.length })}`
        : `✅ ${t('Sudah pulih')}`
    )
    for (const a of recovered) lines.push(`• ${a.title}`)
  }
  const text = lines.join('\n')
  return text.length > MAX_MESSAGE
    ? `${text.slice(0, MAX_MESSAGE)}\n…\n${t('Buka Seasible untuk daftar lengkap.')}`
    : text
}

/** Token bot tidak boleh ikut tampil di pesan error. */
function scrub(message: string, token: string): string {
  return token ? message.split(token).join('<token>') : message
}

async function call<T>(token: string, method: string, body?: object): Promise<T> {
  if (!/^\d{5,}:[\w-]{20,}$/.test(token))
    throw new Error(
      t('Format token bot tidak valid. Salin token dari @BotFather, misalnya 123456789:AA...')
    )
  let response: Response
  try {
    response = await fetch(`${API}/bot${token}/${method}`, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS)
    })
  } catch (error) {
    // Error asli bisa memuat URL berisi token: yang diteruskan hanya versi yang sudah disamarkan.
    const reason = scrub(error instanceof Error ? error.message : String(error), token)
    // eslint-disable-next-line preserve-caught-error -- cause asli sengaja dibuang karena memuat token.
    throw new Error(t('Tidak bisa menghubungi Telegram: {reason}', { reason }))
  }
  const data = (await response.json().catch(() => null)) as {
    ok?: boolean
    result?: T
    description?: string
  } | null
  if (!data?.ok) {
    const description = scrub(data?.description ?? `HTTP ${response.status}`, token)
    if (response.status === 401)
      throw new Error(t('Token bot ditolak Telegram. Periksa lagi token dari @BotFather.'))
    if (/chat not found/i.test(description))
      throw new Error(
        t('Chat tidak ditemukan. Kirim pesan apa saja ke bot Anda dulu, lalu coba lagi.')
      )
    if (/bot was blocked/i.test(description))
      throw new Error(
        t('Bot diblokir di chat itu. Buka chat bot di Telegram lalu tekan Start/Unblock.')
      )
    throw new Error(t('Telegram menolak: {description}', { description }))
  }
  return data.result as T
}

export async function sendTelegram(token: string, chatId: string, text: string): Promise<void> {
  await call(token, 'sendMessage', { chat_id: chatId, text, disable_web_page_preview: true })
}

interface Update {
  message?: { chat?: RawChat }
  my_chat_member?: { chat?: RawChat }
  channel_post?: { chat?: RawChat }
}
interface RawChat {
  id: number
  type: string
  title?: string
  username?: string
  first_name?: string
  last_name?: string
}

/** Chat yang baru mengirim pesan ke bot, supaya pengguna tidak perlu mencari chat ID sendiri. */
export async function findChats(token: string): Promise<TelegramChat[]> {
  const updates = await call<Update[]>(token, 'getUpdates', { limit: 100, timeout: 0 })
  const chats = new Map<string, TelegramChat>()
  for (const u of updates) {
    const chat = u.message?.chat ?? u.my_chat_member?.chat ?? u.channel_post?.chat
    if (!chat) continue
    const name =
      chat.title ??
      ([chat.first_name, chat.last_name].filter(Boolean).join(' ') ||
        chat.username ||
        String(chat.id))
    chats.set(String(chat.id), { id: String(chat.id), name, type: chat.type })
  }
  return [...chats.values()].reverse()
}

/** Kirim notifikasi alert sesuai setelan. Diam bila Telegram tidak diaktifkan. */
export async function notifyTelegram(
  config: TelegramSettings,
  token: string | null,
  fresh: ServerAlert[],
  recovered: ServerAlert[]
): Promise<boolean> {
  if (!config.enabled || !config.chatId || !token) return false
  const back = config.notifyRecovery ? recovered : []
  if (!fresh.length && !back.length) return false
  await sendTelegram(token, config.chatId, alertMessage(fresh, back))
  return true
}
