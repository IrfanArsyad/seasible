import { randomBytes } from 'node:crypto'
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { IpcChannels } from '@shared/ipc'
import type { AiDocument, AiDocumentFormat, ShareResult, ShareTarget } from '@shared/types'
import type { EventBus } from '../app/event-bus'
import { t } from '../app/locale'
import { documentFileName, markdownToHtml } from '../documents/render'

/** Setelah dibagikan, file dihapus otomatis 10 menit kemudian: cukup waktu untuk memilih chat. */
export const SHARE_TTL_MS = 10 * 60_000
/** File yang tidak pernah dibagikan tetap dibersihkan setelah satu hari. */
export const MAX_AGE_MS = 24 * 60 * 60_000
const MAX_CONTENT = 1_000_000
const MAC = process.platform === 'darwin'
/** Tombol tempel di komputer ini, untuk petunjuk setelah file disalin. */
export const PASTE_KEYS = MAC ? '⌘V' : 'Ctrl+V'
const DELETE_MARK = '.delete-at'

/** Kemampuan sistem operasi yang dipakai layanan dokumen. Implementasi Electron di documents/platform. */
export interface DocumentPlatform {
  /** Cetak halaman HTML menjadi PDF. `scratch` boleh dipakai sebagai file kerja sementara. */
  renderPdf(html: string, scratch: string): Promise<Buffer>
  /** Salin file ke clipboard sebagai file (bukan teks), siap ditempel dengan Ctrl+V. */
  copyFileToClipboard(path: string): Promise<void>
  /** Ada aplikasi yang menangani protokol ini, mis. "whatsapp" atau "tg". */
  hasProtocol(scheme: string): Promise<boolean>
  openUrl(url: string): Promise<void>
  /** Path Telegram Desktop yang bisa dijalankan dengan argumen, bila ada. */
  telegramPath(): Promise<string | null>
  launch(path: string, args: string[]): void
}

export interface CreateDocumentInput {
  title: string
  content: string
  format: AiDocumentFormat
  filename?: string
}

/**
 * Dokumen Markdown/PDF buatan asisten. Disimpan sementara di folder aplikasi (satu subfolder
 * per dokumen, supaya nama file tetap enak dibaca penerima), bisa dibagikan ke WhatsApp atau
 * Telegram Desktop, lalu dihapus otomatis.
 */
export class DocumentService {
  private readonly timers = new Map<string, NodeJS.Timeout>()

  constructor(
    private readonly dir: string,
    private readonly platform: DocumentPlatform,
    private readonly events: EventBus,
    private readonly now: () => number = Date.now
  ) {}

  async create(input: CreateDocumentInput): Promise<AiDocument> {
    const format: AiDocumentFormat = input.format === 'pdf' ? 'pdf' : 'md'
    const title = input.title.trim() || t('Dokumen')
    const content = input.content.replace(/\r\n/g, '\n').trim()
    if (!content) throw new Error(t('Isi dokumen kosong.'))
    if (content.length > MAX_CONTENT)
      throw new Error(t('Isi dokumen terlalu panjang (maks. 1 MB).'))

    const id = randomBytes(6).toString('hex')
    const folder = join(this.dir, id)
    const name = documentFileName(title, input.filename, format)
    const path = join(folder, name)
    const createdAt = new Date(this.now())
    await mkdir(folder, { recursive: true })
    try {
      if (format === 'md') {
        const markdown = /^\s*#\s/.test(content) ? content : `# ${title}\n\n${content}`
        await writeFile(path, `${markdown}\n`, 'utf8')
      } else {
        const html = markdownToHtml(title, content, createdAt)
        await writeFile(path, await this.platform.renderPdf(html, join(folder, '.render.html')))
        await rm(join(folder, '.render.html'), { force: true })
      }
    } catch (error) {
      await rm(folder, { recursive: true, force: true })
      throw error
    }
    const { size } = await stat(path)
    return { id, name, format, size, createdAt: createdAt.toISOString() }
  }

  /** Path file dokumen. Melempar error yang jelas bila sudah dihapus. */
  async pathOf(id: string): Promise<string> {
    const found = await this.find(id)
    if (!found) throw new Error(t('File sudah dihapus. Minta asisten membuatnya lagi.'))
    return found
  }

  async exists(id: string): Promise<boolean> {
    return (await this.find(id)) !== null
  }

  /**
   * Bagikan ke aplikasi chat desktop. Telegram membuka pemilih chat dengan file terlampir;
   * WhatsApp tidak punya cara melampirkan file dari luar, jadi file disalin ke clipboard dan
   * pengguna cukup menekan Ctrl+V di chat tujuan. File dihapus otomatis setelah SHARE_TTL_MS.
   */
  async share(id: string, target: ShareTarget): Promise<ShareResult> {
    const path = await this.pathOf(id)
    let result: Omit<ShareResult, 'deleteAt'>
    if (target === 'telegram') {
      const telegram = await this.platform.telegramPath()
      if (telegram) {
        this.platform.launch(telegram, ['-sendpath', path])
        result = { method: 'picker', message: t('Pilih chat tujuan di Telegram, lalu kirim.') }
      } else if (await this.platform.hasProtocol('tg')) {
        await this.platform.copyFileToClipboard(path)
        await this.platform.openUrl('tg://')
        result = {
          method: 'clipboard',
          message: t('File disalin. Di Telegram, buka chat tujuan lalu tekan {keys}.', {
            keys: PASTE_KEYS
          })
        }
      } else {
        throw new Error(
          t('Telegram Desktop belum terpasang. Unduh di desktop.telegram.org, lalu coba lagi.')
        )
      }
    } else {
      if (!(await this.platform.hasProtocol('whatsapp'))) {
        throw new Error(
          t(
            'WhatsApp Desktop belum terpasang. Pasang dari {store} (cari "WhatsApp"), lalu coba lagi.',
            { store: MAC ? 'App Store' : 'Microsoft Store' }
          )
        )
      }
      await this.platform.copyFileToClipboard(path)
      await this.platform.openUrl('whatsapp://')
      result = {
        method: 'clipboard',
        message: t(
          'File disalin. Di WhatsApp, buka chat tujuan lalu tekan {keys}, kemudian kirim.',
          { keys: PASTE_KEYS }
        )
      }
    }
    const deleteAt = await this.scheduleRemoval(id, SHARE_TTL_MS)
    return { ...result, deleteAt }
  }

  /** Hapus sekarang. Kartu file di chat ikut berubah menjadi "sudah dihapus". */
  async remove(id: string): Promise<void> {
    if (!isId(id)) return
    clearTimeout(this.timers.get(id))
    this.timers.delete(id)
    await rm(join(this.dir, id), { recursive: true, force: true })
    this.events.emit(IpcChannels.documents.removed, id)
  }

  /**
   * Saat aplikasi dibuka: hapus dokumen yang jadwal hapusnya sudah lewat atau yang berumur
   * lebih dari sehari, dan pasang ulang jadwal yang belum lewat.
   */
  async cleanup(): Promise<void> {
    const ids = await readdir(this.dir).catch(() => [] as string[])
    await Promise.all(
      ids.filter(isId).map(async (id) => {
        const folder = join(this.dir, id)
        const info = await stat(folder).catch(() => null)
        if (!info) return
        const deleteAt = Date.parse(
          await readFile(join(folder, DELETE_MARK), 'utf8').catch(() => '')
        )
        const age = this.now() - info.mtimeMs
        if (!Number.isNaN(deleteAt)) {
          if (deleteAt <= this.now()) await this.remove(id)
          else this.timer(id, deleteAt - this.now())
        } else if (age > MAX_AGE_MS) await this.remove(id)
      })
    )
  }

  private async scheduleRemoval(id: string, ms: number): Promise<string> {
    const deleteAt = new Date(this.now() + ms).toISOString()
    await writeFile(join(this.dir, id, DELETE_MARK), deleteAt, 'utf8')
    this.timer(id, ms)
    return deleteAt
  }

  private timer(id: string, ms: number): void {
    clearTimeout(this.timers.get(id))
    const handle = setTimeout(() => void this.remove(id).catch(() => undefined), ms)
    handle.unref?.()
    this.timers.set(id, handle)
  }

  private async find(id: string): Promise<string | null> {
    if (!isId(id)) return null
    const folder = join(this.dir, id)
    const files = await readdir(folder).catch(() => [] as string[])
    const name = files.find((f) => !f.startsWith('.'))
    return name ? join(folder, name) : null
  }
}

/** Id dokumen selalu 12 huruf hex: mencegah path seperti "../" dipakai lewat IPC. */
const isId = (id: string): boolean => /^[a-f0-9]{12}$/.test(id)
