import { mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DocumentService,
  MAX_AGE_MS,
  PASTE_KEYS,
  SHARE_TTL_MS,
  type DocumentPlatform
} from './document.service'

function fakePlatform(overrides: Partial<DocumentPlatform> = {}): DocumentPlatform {
  return {
    renderPdf: vi.fn(async (html: string) => Buffer.from(`%PDF ${html.length}`)),
    copyFileToClipboard: vi.fn(async () => undefined),
    hasProtocol: vi.fn(async () => true),
    openUrl: vi.fn(async () => undefined),
    telegramPath: vi.fn(async () => 'C:/Telegram/Telegram.exe'),
    launch: vi.fn(),
    ...overrides
  }
}

describe('DocumentService', () => {
  let dir: string
  const events = { emit: vi.fn() }

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'seasible-docs-'))
    events.emit.mockClear()
    vi.useRealTimers()
  })
  afterEach(async () => {
    vi.useRealTimers()
    await rm(dir, { recursive: true, force: true })
  })

  it('membuat Markdown berjudul dengan nama file yang enak dibaca', async () => {
    const service = new DocumentService(dir, fakePlatform(), events)
    const doc = await service.create({ title: 'Laporan Disk', format: 'md', content: 'Isi.' })
    expect(doc.name).toBe('laporan-disk.md')
    const text = await readFile(await service.pathOf(doc.id), 'utf8')
    expect(text).toBe('# Laporan Disk\n\nIsi.\n')
    expect(doc.size).toBe(Buffer.byteLength(text))
  })

  it('membuat PDF lewat platform dan membuang file kerja', async () => {
    const platform = fakePlatform()
    const service = new DocumentService(dir, platform, events)
    const doc = await service.create({ title: 'Ringkasan', format: 'pdf', content: '# A\n\nb' })
    expect(doc.name).toBe('ringkasan.pdf')
    expect((await readFile(await service.pathOf(doc.id))).toString()).toMatch(/^%PDF/)
    expect(platform.renderPdf).toHaveBeenCalledOnce()
  })

  it('isi kosong ditolak, dan id aneh tidak bisa keluar dari folder', async () => {
    const service = new DocumentService(dir, fakePlatform(), events)
    await expect(service.create({ title: 'x', format: 'md', content: '  ' })).rejects.toThrow(
      'kosong'
    )
    await expect(service.pathOf('../../secrets')).rejects.toThrow('sudah dihapus')
    expect(await service.exists('..')).toBe(false)
  })

  it('Telegram membuka pemilih chat dengan -sendpath, lalu menjadwalkan hapus', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const platform = fakePlatform()
    const service = new DocumentService(dir, platform, events)
    const doc = await service.create({ title: 'a', format: 'md', content: 'b' })
    const result = await service.share(doc.id, 'telegram')
    expect(result.method).toBe('picker')
    expect(platform.launch).toHaveBeenCalledWith('C:/Telegram/Telegram.exe', [
      '-sendpath',
      await service.pathOf(doc.id)
    ])
    await vi.advanceTimersByTimeAsync(SHARE_TTL_MS + 10)
    // Penghapusan berjalan di I/O sungguhan; tunggu dengan timer asli.
    vi.useRealTimers()
    await vi.waitFor(() => expect(events.emit).toHaveBeenCalledWith('documents:removed', doc.id))
    expect(await service.exists(doc.id)).toBe(false)
  })

  it('WhatsApp memakai clipboard, dan memberi pesan jelas bila belum terpasang', async () => {
    const platform = fakePlatform()
    const service = new DocumentService(dir, platform, events)
    const doc = await service.create({ title: 'a', format: 'md', content: 'b' })
    const result = await service.share(doc.id, 'whatsapp')
    expect(result.method).toBe('clipboard')
    expect(result.message).toContain(PASTE_KEYS)
    expect(platform.copyFileToClipboard).toHaveBeenCalledWith(await service.pathOf(doc.id))
    expect(platform.openUrl).toHaveBeenCalledWith('whatsapp://')

    const missing = new DocumentService(
      dir,
      fakePlatform({ hasProtocol: async () => false }),
      events
    )
    await expect(missing.share(doc.id, 'whatsapp')).rejects.toThrow(
      'WhatsApp Desktop belum terpasang'
    )
  })

  it('Telegram versi Store tanpa -sendpath memakai clipboard', async () => {
    const platform = fakePlatform({ telegramPath: async () => null })
    const service = new DocumentService(dir, platform, events)
    const doc = await service.create({ title: 'a', format: 'md', content: 'b' })
    const result = await service.share(doc.id, 'telegram')
    expect(result.method).toBe('clipboard')
    expect(platform.openUrl).toHaveBeenCalledWith('tg://')
  })

  it('pembersihan saat start: jadwal lewat dan file lebih dari sehari dihapus', async () => {
    const service = new DocumentService(dir, fakePlatform(), events)
    const due = await service.create({ title: 'due', format: 'md', content: 'x' })
    const old = await service.create({ title: 'old', format: 'md', content: 'x' })
    const fresh = await service.create({ title: 'fresh', format: 'md', content: 'x' })
    await writeFile(join(dir, due.id, '.delete-at'), new Date(Date.now() - 1000).toISOString())
    const past = new Date(Date.now() - MAX_AGE_MS - 60_000)
    await utimes(join(dir, old.id), past, past)

    await service.cleanup()
    expect(await service.exists(due.id)).toBe(false)
    expect(await service.exists(old.id)).toBe(false)
    expect(await service.exists(fresh.id)).toBe(true)
  })
})
