import type { FileTransfer, RemoteFile, RemoteListing } from '@shared/types'
import { api } from '../api/client'
import { isDirLike } from '../utils/file-kinds'
import { t } from '../i18n/index.svelte'

export type FileSortKey = 'name' | 'size' | 'modified'

const HIDDEN_KEY = 'seasible.files.hidden'
const DOWNLOAD_KEY = 'seasible.files.downloadDir'
const PATH_KEY = 'seasible.files.paths'

const savedPaths = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(PATH_KEY) ?? '{}') as Record<string, string>
  } catch {
    return {}
  }
}

export function joinPath(dir: string, name: string): string {
  return dir === '/' ? `/${name}` : `${dir}/${name}`
}

export function parentOf(path: string): string | null {
  if (path === '/') return null
  const index = path.lastIndexOf('/')
  return index <= 0 ? '/' : path.slice(0, index)
}

/**
 * File Manager: folder yang sedang dibuka per server dan antrean unggah/unduh. Transfer berjalan
 * di main process, jadi tetap jalan saat pindah halaman; kemajuannya datang lewat event.
 */
class FilesStore {
  /** Server yang dipilih; baru terhubung setelah `connectHost` dan `listing` terisi. */
  hostId = $state('')
  listing = $state.raw<RemoteListing | null>(null)
  loading = $state(false)
  error = $state<string | null>(null)
  /** Path yang dipilih di daftar. */
  selected = $state<string[]>([])
  filter = $state('')
  showHidden = $state(localStorage.getItem(HIDDEN_KEY) === '1')
  sortKey = $state<FileSortKey>('name')
  sortDir = $state<1 | -1>(1)
  transfers = $state<FileTransfer[]>([])
  downloadDir = $state(localStorage.getItem(DOWNLOAD_KEY) ?? '')
  /** Riwayat folder untuk tombol Kembali. */
  private history: string[] = []
  /** Permintaan terakhir; jawaban yang datang terlambat diabaikan. */
  private request = 0
  /** Folder yang terakhir diminta (juga yang gagal dibuka), untuk tombol Coba lagi. */
  private requested: string | null = null

  get path(): string | null {
    return this.listing?.path ?? null
  }

  readonly visible = $derived.by(() => {
    const listing = this.listing
    if (!listing) return []
    const query = this.filter.trim().toLowerCase()
    const items = listing.entries.filter(
      (f) =>
        (this.showHidden || !f.name.startsWith('.')) &&
        (!query || f.name.toLowerCase().includes(query))
    )
    const dir = this.sortDir
    const key = this.sortKey
    return items.sort((a, b) => {
      const folders = Number(isDirLike(b)) - Number(isDirLike(a))
      if (folders) return folders
      if (key === 'size' && a.size !== b.size) return (a.size - b.size) * dir
      if (key === 'modified' && a.modified !== b.modified) return (a.modified - b.modified) * dir
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }) * dir
    })
  })

  readonly activeTransfers = $derived(
    this.transfers.filter((t) => ['queued', 'preparing', 'running', 'verifying'].includes(t.status))
  )

  connect(): () => void {
    void api.files
      .transfers()
      .then((list) => (this.transfers = list.reverse()))
      .catch(() => undefined)
    void this.ensureDownloadDir()
    const offTransfer = api.files.onTransfer((transfer) => this.upsert(transfer))
    const offCleared = api.files.onTransfersCleared(() => {
      this.transfers = this.transfers.filter((t) =>
        ['queued', 'preparing', 'running', 'verifying'].includes(t.status)
      )
    })
    return () => {
      offTransfer()
      offCleared()
    }
  }

  private upsert(transfer: FileTransfer): void {
    const index = this.transfers.findIndex((t) => t.id === transfer.id)
    const previous = index === -1 ? null : this.transfers[index]
    if (index === -1) this.transfers = [transfer, ...this.transfers]
    else this.transfers[index] = transfer
    // Unggahan selesai ke folder yang sedang dibuka: muat ulang supaya file baru terlihat.
    if (
      transfer.status === 'done' &&
      previous?.status !== 'done' &&
      transfer.direction === 'upload'
    )
      void this.reload(transfer.hostId, transfer.remotePath)
  }

  private async ensureDownloadDir(): Promise<void> {
    if (!this.downloadDir) this.downloadDir = await api.files.defaultDownloadDir()
  }

  setShowHidden(value: boolean): void {
    this.showHidden = value
    localStorage.setItem(HIDDEN_KEY, value ? '1' : '0')
  }

  sortBy(key: FileSortKey): void {
    if (this.sortKey === key) this.sortDir = this.sortDir === 1 ? -1 : 1
    else {
      this.sortKey = key
      this.sortDir = key === 'name' ? 1 : -1
    }
  }

  /**
   * Pilih server tanpa menghubungkannya. Server yang sedang terbuka ditutup, supaya daftar yang
   * tampil tidak pernah milik server lain dari yang terpilih.
   */
  choose(hostId: string): void {
    if (hostId === this.hostId) return
    this.disconnect()
    this.hostId = hostId
  }

  /** Buka server terpilih: folder terakhir yang dibuka di server itu, atau folder home. */
  async connectHost(): Promise<void> {
    // Folder terakhir bisa sudah tidak ada: main process membuka home sebagai gantinya.
    await this.open(savedPaths()[this.hostId] ?? null, { remember: false, orHome: true })
  }

  /** Tutup server (atau batalkan koneksi yang sedang dibuka). Transfer yang berjalan tetap lanjut. */
  disconnect(): void {
    if (this.listing || this.loading) void api.files.reset(this.hostId).catch(() => undefined)
    this.request++
    this.listing = null
    this.loading = false
    this.error = null
    this.selected = []
    this.filter = ''
    this.history = []
    this.requested = null
  }

  async open(
    path: string | null,
    options: { remember?: boolean; orHome?: boolean } = {}
  ): Promise<void> {
    if (!this.hostId) return
    const id = ++this.request
    const hostId = this.hostId
    this.requested = path
    this.loading = true
    this.error = null
    try {
      const listing = await api.files.list(hostId, path, options.orHome)
      if (id !== this.request || hostId !== this.hostId) return
      if (options.remember !== false && this.listing && this.listing.path !== listing.path)
        this.history.push(this.listing.path)
      if (this.listing?.path !== listing.path) {
        this.selected = []
        this.filter = ''
      } else {
        const paths = new Set(listing.entries.map((e) => e.path))
        this.selected = this.selected.filter((p) => paths.has(p))
      }
      this.listing = listing
      localStorage.setItem(PATH_KEY, JSON.stringify({ ...savedPaths(), [hostId]: listing.path }))
    } catch (error) {
      // Sudah diputus atau pindah folder: kegagalannya tidak perlu diberitakan.
      if (id !== this.request) return
      this.error = (error as Error).message
      throw error
    } finally {
      if (id === this.request) this.loading = false
    }
  }

  /** Muat ulang folder terbuka, atau coba lagi folder atau koneksi yang terakhir gagal dibuka. */
  refresh(): Promise<void> {
    if (!this.listing)
      return this.requested
        ? this.open(this.requested, { remember: false, orHome: true })
        : this.connectHost()
    return this.open(this.error ? this.requested : this.path, { remember: this.error !== null })
  }

  /**
   * Muat ulang folder tempat sebuah aksi baru saja selesai. Tidak melakukan apa pun bila folder
   * itu sudah tidak dibuka atau pengguna sedang pindah folder, dan kegagalannya hanya tampil di
   * halaman: aksinya sendiri sudah berhasil. true: folder itu masih terbuka.
   */
  async reload(hostId = this.hostId, path = this.path): Promise<boolean> {
    const current = (): boolean => path !== null && hostId === this.hostId && path === this.path
    if (!current() || (this.loading && this.requested !== path)) return false
    await this.open(path, { remember: false }).catch(() => undefined)
    return current()
  }

  get canGoBack(): boolean {
    return this.history.length > 0
  }

  back(): Promise<void> {
    const previous = this.history.pop()
    return previous ? this.open(previous, { remember: false }) : Promise.resolve()
  }

  up(): Promise<void> {
    const parent = this.path ? parentOf(this.path) : null
    return parent ? this.open(parent) : Promise.resolve()
  }

  toggle(path: string, on?: boolean): void {
    const has = this.selected.includes(path)
    if (on ?? !has) {
      if (!has) this.selected = [...this.selected, path]
    } else this.selected = this.selected.filter((p) => p !== path)
  }

  /* ---------- aksi ---------- */

  async makeDir(name: string): Promise<void> {
    const { hostId, path: dir } = this
    if (!dir) return
    const path = await api.files.mkdir(hostId, dir, name)
    if (await this.reload(hostId, dir)) this.selected = [path]
  }

  async rename(file: RemoteFile, name: string): Promise<void> {
    const { hostId, path: dir } = this
    const path = await api.files.rename(hostId, file.path, name)
    if (await this.reload(hostId, dir)) this.selected = [path]
  }

  async remove(hostId: string, paths: string[]): Promise<void> {
    const dir = this.path
    try {
      await api.files.remove(hostId, paths)
      this.selected = this.selected.filter((p) => !paths.includes(p))
    } finally {
      // Juga bila gagal: sebagian item bisa sudah terhapus.
      await this.reload(hostId, dir)
    }
  }

  /** Nama yang sudah ada di folder terbuka (untuk konfirmasi timpa sebelum unggah). */
  existingNames(names: string[]): string[] {
    const present = new Set(this.listing?.entries.map((e) => e.name) ?? [])
    return names.filter((n) => present.has(n))
  }

  /** Tujuan diberikan pemanggil: folder yang terbuka bisa berganti selama konfirmasi. */
  async upload(
    hostId: string,
    remoteDir: string,
    localPaths: string[],
    overwrite: boolean
  ): Promise<FileTransfer[]> {
    if (!localPaths.length) return []
    return api.files.upload({ hostId, localPaths, remoteDir, overwrite })
  }

  async download(paths: string[]): Promise<FileTransfer[]> {
    if (!paths.length) return []
    const hostId = this.hostId
    await this.ensureDownloadDir()
    return api.files.download({ hostId, remotePaths: paths, localDir: this.downloadDir })
  }

  async chooseDownloadDir(): Promise<void> {
    const folder = await api.files.pickFolder(this.downloadDir || undefined)
    if (!folder) return
    this.downloadDir = folder
    localStorage.setItem(DOWNLOAD_KEY, folder)
  }

  cancel(id: string): Promise<void> {
    return api.files.cancel(id)
  }

  retry(id: string, overwrite = false): Promise<void> {
    return api.files.retry(id, overwrite)
  }

  clearFinished(): Promise<void> {
    return api.files.clearFinished()
  }
}

export const files = new FilesStore()

/** Label status transfer untuk tampilan. */
export function transferStatusLabel(transfer: FileTransfer): string {
  switch (transfer.status) {
    case 'queued':
      return t('Menunggu giliran')
    case 'preparing':
      return t('Menyiapkan')
    case 'running':
      return transfer.direction === 'upload' ? t('Mengunggah') : t('Mengunduh')
    case 'verifying':
      return t('Memeriksa')
    case 'done':
      return t('Selesai')
    case 'error':
      return t('Gagal')
    case 'cancelled':
      return t('Dibatalkan')
  }
}
