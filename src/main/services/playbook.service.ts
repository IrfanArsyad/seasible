import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { PlaybookFile, PlaybookMeta } from '@shared/types'
import { PLAYBOOK_FILENAME } from '@shared/validation'
import { SAMPLE_PLAYBOOKS } from '../ansible/sample-playbooks'
import { t } from '../app/locale'

/** Penanda bahwa koleksi contoh versi ini sudah pernah dipasang ke workspace. */
const SAMPLES_MARK = '.samples-v1'

/** Kelola file playbook di folder workspace lokal. */
export class PlaybookService {
  constructor(readonly directory: string) {}

  /**
   * Pastikan folder workspace ada, lalu pasang contoh playbook sekali saja. File milik
   * pengguna dengan nama yang sama tidak ditimpa, dan contoh yang sudah dihapus pengguna
   * tidak muncul lagi karena penandanya disimpan di folder workspace.
   */
  async ensureWorkspace(): Promise<void> {
    await mkdir(this.directory, { recursive: true })
    const mark = join(this.directory, SAMPLES_MARK)
    if (await stat(mark).catch(() => null)) return
    const existing = new Set((await this.list()).map((p) => p.name))
    for (const sample of SAMPLE_PLAYBOOKS) {
      if (!existing.has(sample.name))
        await writeFile(join(this.directory, sample.name), sample.content, 'utf8')
    }
    await writeFile(mark, new Date().toISOString(), 'utf8')
  }

  async list(): Promise<PlaybookMeta[]> {
    const entries = await readdir(this.directory, { withFileTypes: true })
    const files = entries.filter((e) => e.isFile() && PLAYBOOK_FILENAME.test(e.name))
    const metas = await Promise.all(files.map((file) => this.meta(file.name)))
    return metas.sort((a, b) => a.name.localeCompare(b.name))
  }

  async read(name: string): Promise<PlaybookFile> {
    try {
      return { name, content: await readFile(this.resolve(name), 'utf8') }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new Error(t('Playbook "{name}" tidak ditemukan.', { name }), { cause: error })
      }
      throw error
    }
  }

  /** Simpan playbook. Bila `originalName` berbeda dari `file.name`, file lama di-rename. */
  async save(file: PlaybookFile, originalName?: string): Promise<PlaybookMeta> {
    const target = this.resolve(file.name)
    const isRename = Boolean(originalName && originalName !== file.name)
    const isNew = !originalName

    if ((isNew || isRename) && (await this.exists(target))) {
      throw new Error(t('Playbook "{name}" sudah ada.', { name: file.name }))
    }
    if (isRename) await rename(this.resolve(originalName!), target)

    await writeFile(target, file.content, 'utf8')
    return this.meta(file.name)
  }

  async remove(name: string): Promise<void> {
    await unlink(this.resolve(name))
  }

  private async meta(name: string): Promise<PlaybookMeta> {
    const info = await stat(this.resolve(name))
    return { name, size: info.size, updatedAt: info.mtime.toISOString() }
  }

  private async exists(path: string): Promise<boolean> {
    return stat(path).then(
      () => true,
      () => false
    )
  }

  private resolve(name: string): string {
    if (!PLAYBOOK_FILENAME.test(name)) {
      throw new Error(
        t(
          'Nama playbook harus diakhiri .yml atau .yaml, dan hanya berisi huruf, angka, titik, garis bawah, atau tanda hubung.'
        )
      )
    }
    return join(this.directory, name)
  }
}
