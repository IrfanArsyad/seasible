import type { ServerAlert, TelegramSettings } from '@shared/types'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { alertMessage, findChats, notifyTelegram, sendTelegram } from './telegram'

const TOKEN = '123456789:AAEexampleexampleexampleexample'

const alert = (key: string, title: string, detail = 'Detail.'): ServerAlert => ({
  key,
  hostId: 'h1',
  host: 'web',
  kind: 'disk',
  title,
  detail,
  prompt: '',
  at: '2026-12-19T00:00:00.000Z'
})

const config = (extra: Partial<TelegramSettings> = {}): TelegramSettings => ({
  enabled: true,
  chatId: '42',
  notifyRecovery: true,
  ...extra
})

function mockFetch(status: number, body: unknown): ReturnType<typeof vi.fn> {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => vi.unstubAllGlobals())

describe('alertMessage', () => {
  it('menyusun masalah baru dan yang sudah pulih', () => {
    const text = alertMessage(
      [alert('a', 'Disk / di web 93% terpakai', 'Sisa 2 GB.')],
      [alert('b', 'db tidak bisa dihubungi')]
    )
    expect(text).toContain('⚠️ Seasible: masalah server')
    expect(text).toContain('• Disk / di web 93% terpakai\n  Sisa 2 GB.')
    expect(text).toContain('✅ Sudah pulih\n• db tidak bisa dihubungi')
  })

  it('memotong pesan yang terlalu panjang', () => {
    const many = Array.from({ length: 200 }, (_, i) =>
      alert(String(i), `Masalah ${i}`, 'x'.repeat(50))
    )
    const text = alertMessage(many, [])
    expect(text.length).toBeLessThan(4096)
    expect(text).toContain('Buka Seasible untuk daftar lengkap.')
  })
})

describe('notifyTelegram', () => {
  it('tidak mengirim apa pun bila nonaktif, tanpa token, atau tanpa perubahan', async () => {
    const fetch = mockFetch(200, { ok: true, result: {} })
    expect(await notifyTelegram(config({ enabled: false }), TOKEN, [alert('a', 'A')], [])).toBe(
      false
    )
    expect(await notifyTelegram(config(), null, [alert('a', 'A')], [])).toBe(false)
    expect(
      await notifyTelegram(config({ notifyRecovery: false }), TOKEN, [], [alert('a', 'A')])
    ).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('mengirim ke chat yang diatur', async () => {
    const fetch = mockFetch(200, { ok: true, result: {} })
    expect(await notifyTelegram(config(), TOKEN, [alert('a', 'Disk penuh')], [])).toBe(true)
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`)
    expect(JSON.parse(String(init.body))).toMatchObject({ chat_id: '42' })
  })
})

describe('kesalahan Telegram', () => {
  it('menolak token dengan format salah tanpa menghubungi Telegram', async () => {
    const fetch = mockFetch(200, { ok: true })
    await expect(sendTelegram('bukan-token', '42', 'hai')).rejects.toThrow(/Format token/)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('menerjemahkan error umum dan tidak membocorkan token', async () => {
    mockFetch(400, { ok: false, description: 'Bad Request: chat not found' })
    await expect(sendTelegram(TOKEN, '42', 'hai')).rejects.toThrow(/Kirim pesan apa saja/)
    mockFetch(401, { ok: false, description: 'Unauthorized' })
    await expect(sendTelegram(TOKEN, '42', 'hai')).rejects.toThrow(/Token bot ditolak/)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error(`gagal ke https://api.telegram.org/bot${TOKEN}/sendMessage`)
      })
    )
    const error = await sendTelegram(TOKEN, '42', 'hai').catch((e: Error) => e)
    expect(String(error)).not.toContain(TOKEN)
  })
})

describe('findChats', () => {
  it('mengambil chat unik dari pesan terbaru', async () => {
    mockFetch(200, {
      ok: true,
      result: [
        { message: { chat: { id: 42, type: 'private', first_name: 'Budi', last_name: 'S' } } },
        { message: { chat: { id: 42, type: 'private', first_name: 'Budi', last_name: 'S' } } },
        { my_chat_member: { chat: { id: -100123, type: 'supergroup', title: 'Tim Ops' } } }
      ]
    })
    expect(await findChats(TOKEN)).toEqual([
      { id: '-100123', name: 'Tim Ops', type: 'supergroup' },
      { id: '42', name: 'Budi S', type: 'private' }
    ])
  })
})
