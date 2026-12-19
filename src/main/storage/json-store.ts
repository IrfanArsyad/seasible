import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

/**
 * Penyimpanan berbasis satu file JSON.
 * - Baca: di-cache di memori setelah pertama kali dimuat, dan dimuat ulang bila file diubah dari
 *   luar aplikasi (misalnya dipulihkan dari backup atau disunting tangan).
 * - Tulis: diantrikan agar tidak saling menimpa, lalu ditulis atomik (file sementara + rename).
 */
export class JsonStore<T> {
  private cache: T | null = null
  /** Waktu ubah file saat terakhir dibaca atau ditulis aplikasi; -1 bila file belum ada. */
  private mtime = -1
  private queue: Promise<unknown> = Promise.resolve()

  constructor(
    private readonly file: string,
    private readonly defaults: () => T
  ) {}

  async read(): Promise<T> {
    if (this.cache !== null && (await this.fileTime()) === this.mtime) return this.cache
    this.cache = await this.load()
    this.mtime = await this.fileTime()
    return this.cache
  }

  private async fileTime(): Promise<number> {
    try {
      return (await stat(this.file)).mtimeMs
    } catch {
      return -1
    }
  }

  /** Ubah data lewat `mutator`. Draft yang diterima adalah salinan, jadi aman dimodifikasi. */
  update(mutator: (draft: T) => T | void): Promise<T> {
    const task = this.queue.then(async () => {
      const draft = structuredClone(await this.read())
      const next = (mutator(draft) ?? draft) as T
      await this.persist(next)
      this.cache = next
      return next
    })
    this.queue = task.catch(() => undefined)
    return task
  }

  private async load(): Promise<T> {
    let raw: string
    try {
      raw = await readFile(this.file, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return this.defaults()
      throw error
    }

    try {
      return JSON.parse(raw) as T
    } catch {
      // File rusak: simpan cadangannya lalu mulai dari data default, jangan sampai aplikasi gagal start.
      await rename(this.file, `${this.file}.corrupt-${Date.now()}`).catch(() => undefined)
      return this.defaults()
    }
  }

  private async persist(data: T): Promise<void> {
    await mkdir(dirname(this.file), { recursive: true })
    const temp = `${this.file}.tmp`
    await writeFile(temp, JSON.stringify(data, null, 2), 'utf8')
    await rename(temp, this.file)
    this.mtime = await this.fileTime()
  }
}
