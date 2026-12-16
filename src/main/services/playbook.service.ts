import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { PlaybookFile, PlaybookMeta } from '@shared/types'
import { PLAYBOOK_FILENAME } from '@shared/validation'

const SAMPLE_PLAYBOOK = `# Contoh playbook: cek apakah semua host bisa dijangkau.
- name: Cek koneksi semua host
  hosts: all
  gather_facts: false
  tasks:
    - name: Ping
      ansible.builtin.ping:
`

/** Kelola file playbook di folder workspace lokal. */
export class PlaybookService {
  constructor(readonly directory: string) {}

  /** Pastikan folder workspace ada. Bila kosong, isi dengan satu contoh playbook. */
  async ensureWorkspace(): Promise<void> {
    await mkdir(this.directory, { recursive: true })
    if ((await this.list()).length === 0) {
      await writeFile(join(this.directory, 'ping.yml'), SAMPLE_PLAYBOOK, 'utf8')
    }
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
        throw new Error(`Playbook "${name}" tidak ditemukan.`, { cause: error })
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
      throw new Error(`Playbook "${file.name}" sudah ada.`)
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
        'Nama playbook harus diakhiri .yml atau .yaml, dan hanya berisi huruf, angka, titik, garis bawah, atau tanda hubung.'
      )
    }
    return join(this.directory, name)
  }
}
