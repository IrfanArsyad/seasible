import { createHash, randomUUID } from 'node:crypto'
import { rmSync } from 'node:fs'
import { access, mkdtemp, readdir, rename, rm, stat, statfs } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, extname, join, posix } from 'node:path'
import { toMessage } from '@shared/errors'
import { IpcChannels } from '@shared/ipc'
import type {
  DownloadRequest,
  FileTransfer,
  Host,
  RemoteListing,
  RemoteTextFile,
  UploadRequest
} from '@shared/types'
import type { EventBus } from '../app/event-bus'
import { t } from '../app/locale'
import { NoRootError, runRoot, sq } from '../clone/remote'
import { cancelled, planChunks, stageName, type Session } from '../files/chunks'
import {
  discardPart,
  partPathFor,
  receiveFile,
  resumableChunks,
  statRemote
} from '../files/download'
import { packFolder, unpackArchive } from '../files/local-archive'
import { composedName, windowsName } from '../files/names'
import {
  cleanName,
  cleanRemotePath,
  ConnectionLostError,
  FileChangedError,
  listDir,
  makeDir,
  readText,
  RemoteCommandError,
  removePaths,
  renamePath,
  writeText
} from '../files/remote-fs'
import { probeUpload, sendFile, TargetExistsError } from '../files/upload'
import type { HostConnector } from '../ssh/host-connector'
import type { InventoryService } from './inventory.service'

/** Transfer yang berjalan bersamaan; sisanya menunggu giliran. */
const CONCURRENT = 2
/** Koneksi jelajah ditutup setelah tidak dipakai selama ini. */
const IDLE_CLOSE_MS = 120_000
const MAX_FINISHED = 50
const ROOT_CACHE_MS = 60_000

interface BrowseSession extends Session {
  host: Host
  timer?: NodeJS.Timeout
  /** Operasi yang sedang berjalan; koneksi tidak ditutup selama belum nol. */
  active: number
  /** Sudah diganti koneksi lain; ditutup begitu operasi terakhirnya selesai. */
  retired?: boolean
}

interface BrowseEntry {
  /** Data login saat koneksi dibuka; berubah berarti koneksinya milik server lama. */
  key: string
  session: Promise<BrowseSession>
}

const loginKey = (h: Host): string =>
  JSON.stringify([h.address, h.port, h.user, h.authMethod, h.privateKeyPath, h.becomeMethod])

interface Job {
  info: FileTransfer
  controller: AbortController
  run: (job: Job) => Promise<void>
  /** Mulai mengirim (untuk menghitung kecepatan). */
  startedAt?: number
  /** Unggahan: boleh menimpa yang sudah ada. */
  overwrite?: boolean
  /** Unggah folder: arsip sementara, disimpan supaya bisa dilanjutkan setelah gagal. */
  packed?: { dir: string; archive: string; warning: string | null }
  /** Unggahan: folder staging di server, dibuang bila transfer dihapus dari daftar. */
  stagePath?: string
  /** Unggah folder: arsip yang sudah utuh di server tetapi belum dibuka. */
  sentArchive?: string
  /** Unduhan: path hasil di komputer ini yang sudah dipesan transfer ini. */
  target?: string
  /** Unduh folder: arsip sementara di server. */
  remoteArchive?: string
}

/** Tujuan sudah ada; bisa diulang dengan izin menimpa. */
class ConflictError extends Error {}

const RUNNING = ['preparing', 'running', 'verifying']
const ACTIVE = ['queued', ...RUNNING]

/** Dua unggahan menuju file atau folder yang sama di server. */
const sameUpload = (a: Job, b: Job): boolean =>
  a.info.direction === 'upload' &&
  b.info.direction === 'upload' &&
  a.info.hostId === b.info.hostId &&
  posix.join(a.info.remotePath, a.info.name) === posix.join(b.info.remotePath, b.info.name)

const sha = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 16)

const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false
  )

/** `nama.ext`, `nama (1).ext`, … ; ekstensi ganda seperti `.tar.gz` tetap utuh. */
export function numberedName(name: string, n: number): string {
  if (!n) return name
  const ext = /\.tar\.\w+$/i.exec(name)?.[0] ?? extname(name)
  const stem = name.slice(0, name.length - ext.length)
  return stem ? `${stem} (${n})${ext}` : `${name} (${n})`
}

/** Nama pertama yang belum ada di folder. */
async function uniqueLocal(dir: string, name: string): Promise<string> {
  for (let n = 0; ; n++) {
    const candidate = join(dir, numberedName(name, n))
    if (!(await exists(candidate)) && !(await exists(partPathFor(candidate)))) return candidate
  }
}

/**
 * File Manager: jelajah dan ubah file di server, serta antrean unggah/unduh. Transfer memakai
 * mesin ala torrent di `files/` (potongan 8 MB, cek SHA-256, sambung ulang otomatis, bisa
 * dilanjutkan). Perintah berjalan sebagai root bila host punya akses root, kalau tidak sebagai
 * user login.
 */
export class FileService {
  private readonly sessions = new Map<string, BrowseEntry>()
  /**
   * Hasil deteksi akses root per host, supaya tiap transfer tidak mendeteksi ulang. Berlaku
   * sebentar saja, jadi password sudo yang baru disimpan langsung terpakai.
   */
  private readonly rootAccess = new Map<string, { value: boolean; at: number }>()
  private readonly jobs = new Map<string, Job>()

  constructor(
    private readonly deps: {
      connector: HostConnector
      inventory: InventoryService
      events: EventBus
      /** Dipanggil saat antrean transfer mulai berisi atau kosong lagi. */
      onBusy?: (busy: boolean) => void
    }
  ) {}

  /* ---------- koneksi ---------- */

  /** Koneksi baru ke host; akses root dideteksi sekali per host. */
  private async openSession(host: Host): Promise<Session> {
    // Password dulu: bila gagal dibaca, jangan sampai ada koneksi terbuka tanpa pemilik.
    const password = await this.deps.inventory.sudoPasswordFor(host.id)
    const client = await this.deps.connector.connect(host)
    const cached = this.rootAccess.get(host.id)
    let asRoot = cached && Date.now() - cached.at < ROOT_CACHE_MS ? cached.value : undefined
    if (asRoot === undefined) {
      try {
        await runRoot(client, 'true', password, { timeoutMs: 30_000 })
        asRoot = true
      } catch (error) {
        if (!(error instanceof NoRootError)) {
          client.end()
          throw error
        }
        asRoot = false
      }
      this.rootAccess.set(host.id, { value: asRoot, at: Date.now() })
    }
    return { client, password, asRoot }
  }

  /** Koneksi jelajah host ini; dibuka ulang bila alamat atau login host sudah diubah. */
  private async browse(hostId: string): Promise<BrowseEntry> {
    const host = await this.deps.connector.findHost(hostId)
    const key = loginKey(host)
    const current = this.sessions.get(hostId)
    if (current?.key === key) return current
    if (current) this.reset(hostId)
    const drop = (): void => {
      if (this.sessions.get(hostId) === entry) this.sessions.delete(hostId)
    }
    const entry: BrowseEntry = {
      key,
      session: (async () => {
        const session: BrowseSession = { ...(await this.openSession(host)), host, active: 0 }
        session.client.on('close', drop)
        session.client.on('error', drop)
        return session
      })()
    }
    this.sessions.set(hostId, entry)
    entry.session.catch(drop)
    return entry
  }

  /** Jalankan operasi jelajah; bila koneksi lama sudah putus, sambung ulang sekali. */
  private async withSession<T>(hostId: string, work: (s: BrowseSession) => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const entry = await this.browse(hostId)
      const session = await entry.session
      if (session.timer) clearTimeout(session.timer)
      session.active++
      try {
        return await work(session)
      } catch (error) {
        const broken =
          error instanceof ConnectionLostError ||
          (!(error instanceof RemoteCommandError) &&
            /Not connected|No response|ECONNRESET|Channel open failure/i.test(toMessage(error)))
        if (!broken || attempt > 0) throw error
        this.retire(hostId, entry)
      } finally {
        session.active--
        // Ditutup hanya bila benar-benar menganggur: operasi lain (mis. hapus folder besar)
        // bisa masih berjalan di koneksi yang sama.
        if (!session.active) {
          if (session.retired) session.client.end()
          else session.timer = setTimeout(() => this.retire(hostId, entry), IDLE_CLOSE_MS)
        }
      }
    }
  }

  /** Berhenti memakai koneksi ini; ditutup setelah operasi yang masih berjalan selesai. */
  private retire(hostId: string, entry = this.sessions.get(hostId)): void {
    if (!entry) return
    if (this.sessions.get(hostId) === entry) this.sessions.delete(hostId)
    entry.session
      .then((session) => {
        session.retired = true
        if (session.active) return
        if (session.timer) clearTimeout(session.timer)
        session.client.end()
      })
      .catch(() => undefined)
  }

  /** Lupakan hasil deteksi root, misalnya setelah password sudo disimpan. */
  reset(hostId: string): void {
    this.rootAccess.delete(hostId)
    this.retire(hostId)
  }

  /* ---------- jelajah ---------- */

  /** `orHome`: bila folder itu tidak bisa dibuka (mis. sudah dihapus), buka folder home. */
  async list(hostId: string, path: string | null, orHome = false): Promise<RemoteListing> {
    const dir = path === null ? null : cleanRemotePath(path)
    return this.withSession(hostId, async (session) => {
      let listing = await listDir(session, dir)
      if (orHome && dir !== null && listing.status !== 'ok') listing = await listDir(session, null)
      const shown = listing.path || dir || '/'
      if (listing.status === 'missing')
        throw new Error(
          t('Folder {path} tidak ada di {host}.', { path: shown, host: session.host.name })
        )
      if (listing.status === 'notdir') throw new Error(t('{path} bukan folder.', { path: shown }))
      if (listing.status === 'denied')
        throw new Error(
          session.asRoot
            ? t('Folder {path} tidak bisa dibuka.', { path: shown })
            : t(
                'Tidak punya izin membuka {path} sebagai {user}. Simpan password sudo di Edit host supaya bisa menjelajah sebagai root.',
                { path: shown, user: listing.user || session.host.user || 'user' }
              )
        )
      return {
        hostId,
        path: cleanRemotePath(shown),
        entries: listing.entries,
        truncated: listing.truncated,
        asRoot: session.asRoot,
        user: listing.user,
        home: listing.home
      }
    })
  }

  async makeDir(hostId: string, dir: string, name: string): Promise<string> {
    const path = posix.join(cleanRemotePath(dir), cleanName(name))
    await this.withSession(hostId, (s) => makeDir(s, path))
    return path
  }

  async rename(hostId: string, path: string, name: string): Promise<string> {
    const from = cleanRemotePath(path)
    const to = posix.join(posix.dirname(from), cleanName(name))
    if (to !== from) await this.withSession(hostId, (s) => renamePath(s, from, to))
    return to
  }

  async remove(hostId: string, paths: string[]): Promise<void> {
    const clean = [...new Set(paths.map(cleanRemotePath))]
    if (!clean.length) return
    await this.withSession(hostId, (s) => removePaths(s, clean))
  }

  async readText(hostId: string, path: string): Promise<RemoteTextFile> {
    const clean = cleanRemotePath(path)
    const file = await this.withSession(hostId, (s) => readText(s, clean))
    return { path: clean, ...file }
  }

  async writeText(
    hostId: string,
    path: string,
    content: string,
    expectedMtime?: number
  ): Promise<RemoteTextFile> {
    const clean = cleanRemotePath(path)
    try {
      const file = await this.withSession(hostId, (s) =>
        writeText(s, clean, String(content), expectedMtime)
      )
      return { path: clean, ...file }
    } catch (error) {
      // Bukan galat: editor menawarkan memuat ulang atau menimpa.
      if (error instanceof FileChangedError)
        return { path: clean, content, size: 0, mtime: expectedMtime ?? 0, changed: true }
      throw error
    }
  }

  /* ---------- transfer ---------- */

  transfers(): FileTransfer[] {
    return [...this.jobs.values()].map((j) => j.info)
  }

  async upload(request: UploadRequest): Promise<FileTransfer[]> {
    const host = await this.deps.connector.findHost(request.hostId)
    const remoteDir = cleanRemotePath(request.remoteDir)
    const created: FileTransfer[] = []
    for (const local of request.localPaths) {
      const info = await stat(local).catch(() => null)
      if (info?.isDirectory() && !basename(local))
        throw new Error(t('Pilih sebuah folder, bukan seluruh drive.'))
      if (!info) throw new Error(t('{path} tidak ada di komputer ini.', { path: local }))
      const kind = info.isDirectory() ? 'folder' : 'file'
      const job = this.enqueue(
        {
          direction: 'upload',
          hostId: host.id,
          hostName: host.name,
          kind,
          name: composedName(basename(local)),
          localPath: local,
          remotePath: remoteDir,
          size: kind === 'file' ? info.size : 0
        },
        (j) => this.runUpload(j, host)
      )
      job.overwrite = Boolean(request.overwrite)
      created.push(job.info)
    }
    this.pump()
    return created
  }

  async download(request: DownloadRequest): Promise<FileTransfer[]> {
    const host = await this.deps.connector.findHost(request.hostId)
    const localDir = String(request.localDir)
    if (!(await stat(localDir).catch(() => null))?.isDirectory())
      throw new Error(t('Folder {path} tidak ada di komputer ini.', { path: localDir }))
    const created: FileTransfer[] = []
    for (const raw of request.remotePaths) {
      const remote = cleanRemotePath(raw)
      const job = this.enqueue(
        {
          direction: 'download',
          hostId: host.id,
          hostName: host.name,
          kind: 'file',
          name: posix.basename(remote) || remote,
          localPath: localDir,
          remotePath: remote,
          size: 0
        },
        (j) => this.runDownload(j, host, localDir)
      )
      created.push(job.info)
    }
    this.pump()
    return created
  }

  cancel(id: string): void {
    const job = this.jobs.get(id)
    if (!job) return
    if (job.info.status === 'queued') {
      this.update(job, { status: 'cancelled', finishedAt: new Date().toISOString() })
      return
    }
    job.controller.abort()
  }

  /**
   * Ulangi transfer yang gagal atau dibatalkan; potongan yang sudah ada dipakai lagi.
   * `overwrite`: izinkan menimpa tujuan yang sudah ada.
   */
  retry(id: string, overwrite = false): void {
    const job = this.jobs.get(id)
    if (!job || !['error', 'cancelled'].includes(job.info.status)) return
    if (overwrite) job.overwrite = true
    job.controller = new AbortController()
    this.update(job, {
      status: 'queued',
      error: undefined,
      conflict: undefined,
      note: undefined,
      finishedAt: undefined,
      speed: undefined
    })
    this.pump()
  }

  /**
   * Hapus transfer yang sudah selesai, gagal, atau dibatalkan dari daftar. Sisa transfer yang
   * tidak tuntas (potongan di server dan di komputer ini) ikut dibuang, supaya tidak diam-diam
   * memenuhi disk.
   */
  clearFinished(): void {
    const leftovers: Job[] = []
    for (const [id, job] of this.jobs) {
      if (ACTIVE.includes(job.info.status)) continue
      this.jobs.delete(id)
      if (job.info.status !== 'done') leftovers.push(job)
    }
    this.deps.events.emit(IpcChannels.files.transfersCleared, null)
    for (const job of leftovers) void this.discard(job)
  }

  /** Buang sisa transfer yang tidak tuntas. Gagal membersihkan tidak mengganggu pengguna. */
  private async discard(job: Job): Promise<void> {
    if (job.packed)
      await rm(job.packed.dir, { recursive: true, force: true }).catch(() => undefined)
    if (job.target) await discardPart(partPathFor(job.target)).catch(() => undefined)
    const stagePath = this.sharesStage(job) ? undefined : job.stagePath
    const remote = [
      stagePath,
      job.sentArchive,
      job.remoteArchive,
      job.remoteArchive && `${job.remoteArchive}.ok`
    ].filter((p): p is string => Boolean(p) && /\/\.seasible-(upload|folder|dl)-/.test(String(p)))
    if (!remote.length) return
    await this.withSession(job.info.hostId, (s) => removePaths(s, remote)).catch(() => undefined)
  }

  /** Unggahan lain yang belum selesai untuk file yang sama memakai folder staging yang sama. */
  private sharesStage(job: Job): boolean {
    return [...this.jobs.values()].some(
      (other) =>
        other !== job &&
        other.info.status !== 'done' &&
        job.info.kind === 'file' &&
        other.info.localPath === job.info.localPath &&
        sameUpload(other, job)
    )
  }

  /**
   * Pesan nama hasil unduhan di `dir`. Nama yang sudah ada atau dipakai unduhan lain dilewati,
   * kecuali sisa unduhan (`.seasible-part`) dari file server yang sama, yang dilanjutkan.
   */
  private async claimTarget(
    job: Job,
    dir: string,
    name: string,
    remote: { path: string; size: number; mtime: number }
  ): Promise<string> {
    if (job.target) return job.target
    for (let n = 0; ; n++) {
      const candidate = join(dir, numberedName(name, n))
      const taken = (): boolean =>
        [...this.jobs.values()].some(
          (j) =>
            j !== job &&
            j.info.status !== 'done' &&
            j.target?.toLowerCase() === candidate.toLowerCase()
        )
      if (taken() || (await exists(candidate))) continue
      const part = partPathFor(candidate)
      const free = !(await exists(part)) || (await resumableChunks(part, remote)).size > 0
      // Dicek lagi: unduhan lain bisa memesan nama ini selama pengecekan di atas.
      if (free && !taken()) return (job.target = candidate)
    }
  }

  private enqueue(
    base: Omit<FileTransfer, 'id' | 'bytes' | 'status' | 'createdAt'>,
    run: (job: Job) => Promise<void>
  ): Job {
    const info: FileTransfer = {
      ...base,
      id: randomUUID(),
      bytes: 0,
      status: 'queued',
      createdAt: new Date().toISOString()
    }
    const job: Job = { info, controller: new AbortController(), run }
    this.jobs.set(info.id, job)
    this.trim()
    this.emit(job)
    return job
  }

  /** Simpan riwayat seperlunya: transfer lama yang sudah selesai dibuang. */
  private trim(): void {
    const finished = [...this.jobs.values()].filter((j) => j.info.status === 'done')
    for (const job of finished.slice(0, Math.max(0, finished.length - MAX_FINISHED)))
      this.jobs.delete(job.info.id)
  }

  private pump(): void {
    this.deps.onBusy?.([...this.jobs.values()].some((j) => ACTIVE.includes(j.info.status)))
    const active = [...this.jobs.values()].filter((j) => RUNNING.includes(j.info.status))
    for (const job of [...this.jobs.values()].filter((j) => j.info.status === 'queued')) {
      if (active.length >= CONCURRENT) return
      // Bergantian untuk tujuan yang sama, supaya yang kedua melihat hasil yang pertama dan
      // ditandai bentrok, bukan menimpanya diam-diam.
      if (active.some((other) => sameUpload(other, job))) continue
      active.push(job)
      void this.start(job)
    }
  }

  private async start(job: Job): Promise<void> {
    this.update(job, { status: 'preparing', note: undefined })
    job.startedAt = undefined
    try {
      await job.run(job)
      this.update(job, {
        status: 'done',
        note: job.info.note,
        bytes: job.info.size,
        finishedAt: new Date().toISOString()
      })
    } catch (error) {
      const aborted = job.controller.signal.aborted
      this.update(job, {
        status: aborted ? 'cancelled' : 'error',
        error: aborted ? undefined : toMessage(error),
        conflict: !aborted && error instanceof ConflictError ? true : undefined,
        note: undefined,
        finishedAt: new Date().toISOString()
      })
    } finally {
      this.pump()
    }
  }

  private update(job: Job, patch: Partial<FileTransfer>): void {
    job.info = { ...job.info, ...patch }
    this.emit(job)
  }

  private emit(job: Job): void {
    this.deps.events.emit(IpcChannels.files.transfer, job.info)
  }

  /** Laporan kemajuan dari mesin transfer: byte, kecepatan, dan catatan. */
  private progress(job: Job, bytes: number, phase: 'sending' | 'verifying', note?: string): void {
    const now = Date.now()
    job.startedAt ??= now
    const resumed = job.info.resumed ?? 0
    const seconds = (now - job.startedAt) / 1000
    this.update(job, {
      status: phase === 'verifying' ? 'verifying' : 'running',
      bytes,
      note: phase === 'verifying' ? t('memeriksa SHA-256 seluruh file') : note,
      speed: seconds > 1 ? Math.max(0, (bytes - resumed) / seconds) : job.info.speed
    })
  }

  private async transferSession(host: Host, signal: AbortSignal): Promise<Session> {
    if (signal.aborted) throw cancelled()
    return this.openSession(host)
  }

  /* ---------- unggah ---------- */

  /** Kemas folder sekali saja; percobaan ulang memakai arsip yang sama supaya bisa dilanjutkan. */
  private async packForUpload(job: Job, signal: AbortSignal): Promise<string> {
    if (job.packed && (await exists(job.packed.archive))) return job.packed.archive
    this.update(job, { note: t('mengemas folder') })
    const dir = await mkdtemp(join(tmpdir(), 'seasible-upload-'))
    try {
      const archive = join(dir, 'folder.tar.gz')
      const warning = await packFolder(job.info.localPath, archive, signal)
      job.packed = { dir, archive, warning }
      return archive
    } catch (error) {
      await rm(dir, { recursive: true, force: true }).catch(() => undefined)
      throw error
    }
  }

  private async runUpload(job: Job, host: Host): Promise<void> {
    const signal = job.controller.signal
    const overwrite = Boolean(job.overwrite)
    const remoteDir = job.info.remotePath
    const local = job.info.localPath
    let merge = false
    let source = local
    let name = job.info.name
    if (job.info.kind === 'folder') {
      source = await this.packForUpload(job, signal)
      name = `.seasible-folder-${sha(`${local}|${job.info.id}`)}.tar.gz`
    }
    const info = await stat(source)
    this.update(job, { size: info.size, note: t('memeriksa tujuan') })

    const stage = stageName(source, info.size, info.mtimeMs)
    job.stagePath = posix.join(remoteDir, stage)

    const session = await this.transferSession(host, signal)
    let plan
    try {
      if (job.info.kind === 'folder') {
        const target = await statRemote(session, posix.join(remoteDir, job.info.name), signal)
        if (target.type === 'file')
          throw new Error(
            t('Di {dir} sudah ada file bernama {name}.', { dir: remoteDir, name: job.info.name })
          )
        merge = target.type === 'dir'
        if (merge && !overwrite)
          throw new ConflictError(
            t('Folder {name} sudah ada di {dir}. Pilih Gabungkan untuk menggabungkan isinya.', {
              name: job.info.name,
              dir: remoteDir
            })
          )
      }
      // Arsip sudah utuh di server dari percobaan sebelumnya: tinggal dibuka.
      if (job.sentArchive) {
        const sent = await statRemote(session, job.sentArchive, signal)
        if (sent.type === 'file' && sent.size === info.size) {
          this.update(job, { resumed: info.size, bytes: info.size })
          return await this.extractUpload(job, session, { archive: job.sentArchive, merge })
        }
        job.sentArchive = undefined
      }
      plan = await probeUpload(session, {
        name,
        remote: remoteDir,
        wantsDir: true,
        size: info.size,
        stage,
        signal
      })
      if (plan.isDir)
        throw new Error(t('Di {dir} sudah ada folder bernama {name}.', { dir: remoteDir, name }))
      if (plan.existing !== null && !overwrite && job.info.kind === 'file')
        throw new ConflictError(
          t('{name} sudah ada di {dir}. Pilih Timpa untuk menggantinya.', {
            name,
            dir: remoteDir
          })
        )
      const needed = info.size - plan.resumedBytes
      if (plan.freeBytes && needed > plan.freeBytes * 0.95)
        throw new Error(
          t('Disk {host} tidak cukup: perlu {need} MB lagi, tersedia {free} MB.', {
            host: host.name,
            need: Math.ceil(needed / 1048576),
            free: Math.floor(plan.freeBytes / 1048576)
          })
        )
    } catch (error) {
      session.client.end()
      throw error
    }

    this.update(job, { resumed: plan.resumedBytes, bytes: plan.resumedBytes, note: undefined })
    try {
      await sendFile(session, plan, {
        local: source,
        size: info.size,
        mtimeMs: info.mtimeMs,
        hostName: host.name,
        signal,
        open: () => this.transferSession(host, signal),
        onProgress: ({ bytes, phase, note }) => this.progress(job, bytes, phase, note),
        finish: job.info.kind === 'folder' ? { mode: '0600' } : { inherit: true, overwrite }
      })
    } catch (error) {
      if (error instanceof TargetExistsError) throw new ConflictError(error.message)
      throw error
    } finally {
      session.client.end()
    }
    job.stagePath = undefined

    if (job.info.kind === 'file') return this.update(job, { note: undefined })

    job.sentArchive = plan.finalPath
    const extract = await this.transferSession(host, signal)
    await this.extractUpload(job, extract, { archive: plan.finalPath, merge })
  }

  /** Buka arsip folder yang sudah terkirim di tujuannya, lalu tutup `session`. */
  private async extractUpload(
    job: Job,
    session: Session,
    { archive, merge }: { archive: string; merge: boolean }
  ): Promise<void> {
    const { remotePath: remoteDir, name } = job.info
    const target = posix.join(remoteDir, name)
    const conflict = 'if [ -e "$N" ] || [ -L "$N" ]; then'
    const { signal } = job.controller
    this.update(job, { note: t('membuka folder di server') })
    try {
      const result = await runRoot(
        session.client,
        [
          `cd ${sq(remoteDir)} || exit 1`,
          `A=${sq(archive)}; N=./${sq(name)}; export T=${sq(target)}`,
          // Folder bernama sama muncul selama dikirim: arsipnya disimpan, pengguna yang memilih.
          merge ? '' : `${conflict} echo "@@exists"; exit 0; fi`,
          // Dibuka di folder sementara dulu, jadi folder tujuan tidak pernah setengah jadi
          // dan pemilik isi baru bisa dipasang tanpa menyentuh isi lama.
          'S=$(mktemp -d ./.seasible-extract-XXXXXXXX) || { rm -f "$A"; exit 1; }',
          'umask 022',
          'tar --no-same-owner --no-same-permissions -xzf "$A" -C "$S"; c=$?',
          'rm -f "$A"',
          // Isi baru ikut pemilik folder yang digabung, atau pemilik folder induknya.
          session.asRoot
            ? `chown -Rh "$(stat -c %u:%g -- ${merge ? '"$N"' : '.'})" "$S/$N" 2>/dev/null || true`
            : ':',
          // File yang diganti mempertahankan pemilik dan izin lamanya: .env tetap tertutup,
          // skrip tetap bisa dijalankan.
          merge
            ? `(cd "$S/$N" && find . -type f -print0 | xargs -0 sh -c 'for f do o="$T/$f"; [ -f "$o" ] || continue; chown "$(stat -Lc %u:%g -- "$o")" "$f" 2>/dev/null; chmod "$(stat -Lc %a -- "$o")" "$f" 2>/dev/null; done; :' sh)`
            : '',
          'if [ "$c" = 0 ]; then',
          merge
            ? // Isi lama yang tidak ada di kiriman tetap; atribut folder lama tidak diubah.
              '  tar -C "$S/$N" -cf - . | tar -C "$N" --no-overwrite-dir --keep-directory-symlink -xpf -; c=$?'
            : `  ${conflict} echo "@@exists"; else mv -- "$S/$N" "$N"; c=$?; fi`,
          'fi',
          'rm -rf "$S"',
          'echo "@@code $c"'
        ]
          .filter(Boolean)
          .join('\n'),
        session.password,
        { timeoutMs: 60 * 60_000, signal, asRoot: session.asRoot }
      )
      if (result.stdout.includes('@@exists'))
        throw new ConflictError(
          t('Folder {name} sudah ada di {dir}. Pilih Gabungkan untuk menggabungkan isinya.', {
            name,
            dir: remoteDir
          })
        )
      const code = /@@code (\d+)/.exec(result.stdout)?.[1]
      if (code !== '0')
        throw new Error(
          t('Folder terkirim, tetapi gagal dibuka di server: {error}', {
            error: result.stderr.trim().slice(-400) || code || t('koneksi terputus')
          })
        )
    } finally {
      session.client.end()
    }
    job.sentArchive = undefined
    const skipped = job.packed?.warning
    this.update(job, {
      note: skipped ? t('Sebagian isi dilewati: {error}', { error: skipped }) : undefined
    })
    if (job.packed)
      await rm(job.packed.dir, { recursive: true, force: true }).catch(() => undefined)
    job.packed = undefined
  }

  /* ---------- unduh ---------- */

  private async runDownload(job: Job, host: Host, localDir: string): Promise<void> {
    const signal = job.controller.signal
    const remote = job.info.remotePath
    this.update(job, { note: t('memeriksa file di server') })
    const session = await this.transferSession(host, signal)
    let source = remote
    let folderArchive: string | null = null
    let size: number
    let mtime: number
    try {
      const entry = await statRemote(session, remote, signal)
      if (entry.type === 'none')
        throw new Error(t('{path} tidak ada di {host}.', { path: remote, host: host.name }))
      if (entry.type === 'other')
        throw new Error(t('{path} bukan file biasa atau folder.', { path: remote }))
      if (entry.type === 'dir') {
        this.update(job, { kind: 'folder', note: t('mengemas folder di server') })
        // Satu arsip per transfer: dipakai lagi hanya saat transfer ini dilanjutkan, jadi unduhan
        // baru selalu berisi keadaan folder terkini. Namanya juga tidak bisa ditebak.
        folderArchive = `/tmp/.seasible-dl-${sha(`${host.id}|${remote}|${job.info.id}`)}.tar.gz`
        job.remoteArchive = folderArchive
        const packed = await runRoot(
          session.client,
          [
            `A=${sq(folderArchive)}; umask 077`,
            // Arsip yang tertinggal dari transfer lama (mis. aplikasi ditutup) dibuang.
            "find /tmp -maxdepth 1 -name '.seasible-dl-*' -type f -mmin +2880 -delete 2>/dev/null",
            'if [ -f "$A.ok" ] && [ -f "$A" ]; then echo "@@code 0"; else',
            '  rm -f "$A" "$A.ok"',
            // Symlink ke folder (mis. current -> releases/12): yang dikemas isi folder aslinya.
            `  D=$(readlink -f -- ${sq(remote)}) && [ -d "$D" ] || D=${sq(remote)}`,
            // Detak ke stdout: sshd tidak mematikan perintah saat transfer dibatalkan, jadi skrip
            // sendiri yang menghentikan tar begitu salurannya tertutup atau /tmp hampir penuh.
            "  trap '' PIPE; full=0",
            '  tar -czf "$A" -C "$(dirname -- "$D")" "./$(basename -- "$D")" & p=$!',
            '  while kill -0 $p 2>/dev/null; do',
            '    printf \'.\\n\' 2>/dev/null || { kill $p; wait $p; rm -f "$A"; exit 1; }',
            '    if [ "$(df -Pk /tmp | awk \'NR==2{print $4}\')" -lt 204800 ]; then kill $p; full=1; fi',
            '    sleep 0.3 2>/dev/null || sleep 1',
            '  done',
            '  wait $p; c=$?',
            '  if [ "$full" = 1 ]; then rm -f "$A"; echo "@@full"; exit 0; fi',
            // Hanya arsip yang utuh yang ditandai siap dipakai ulang.
            '  if [ "$c" -le 1 ]; then touch "$A.ok"; else rm -f "$A"; fi',
            '  echo "@@code $c"',
            'fi'
          ].join('\n'),
          session.password,
          { timeoutMs: 60 * 60_000, signal, asRoot: session.asRoot }
        )
        if (packed.stdout.includes('@@full'))
          throw new Error(
            t(
              'Ruang kosong di /tmp server tidak cukup untuk mengemas folder ini. Unduh per bagian.'
            )
          )
        const code = /@@code (\d+)/.exec(packed.stdout)?.[1]
        // tar kode 1: sebagian file berubah saat dikemas; tetap dipakai.
        if (code !== '0' && code !== '1')
          throw new Error(
            t('Gagal mengemas folder di server: {error}', {
              error: packed.stderr.trim().slice(-400) || code || '?'
            })
          )
        source = folderArchive
        const archived = await statRemote(session, folderArchive, signal)
        size = archived.size
        mtime = archived.mtime
      } else {
        size = entry.size
        mtime = entry.mtime
      }
    } catch (error) {
      session.client.end()
      throw error
    }

    const name = windowsName(job.info.name)
    // Unduhan folder disimpan sebagai arsip sementara lalu dibuka di folder tujuan.
    const fileName = folderArchive ? `.${name.slice(0, 120)}.seasible-folder.tar.gz` : name
    let target: string
    try {
      target = await this.claimTarget(job, localDir, fileName, { path: source, size, mtime })
      const resumable = await resumableChunks(partPathFor(target), { path: source, size, mtime })
      const resumed = planChunks(size)
        .filter((c) => resumable.has(c.index))
        .reduce((n, c) => n + c.length, 0)
      const disk = await statfs(localDir).catch(() => null)
      const free = disk ? disk.bavail * disk.bsize : Infinity
      if (size - resumed > free)
        throw new Error(
          t('Disk komputer ini tidak cukup: perlu {need} MB lagi, tersedia {free} MB.', {
            need: Math.ceil((size - resumed) / 1048576),
            free: Math.floor(free / 1048576)
          })
        )
      this.update(job, { size, resumed: resumed || undefined, bytes: resumed, note: undefined })
    } catch (error) {
      session.client.end()
      throw error
    }

    await receiveFile(session, {
      remotePath: source,
      size,
      mtime,
      part: partPathFor(target),
      hostName: host.name,
      signal,
      open: () => this.transferSession(host, signal),
      onProgress: ({ bytes, phase, note }) => this.progress(job, bytes, phase, note)
    }).finally(() => session.client.end())

    if (!folderArchive) {
      const final = (await exists(target)) ? await uniqueLocal(localDir, fileName) : target
      await rename(partPathFor(target), final)
      this.update(job, { localPath: final, note: undefined })
      return
    }

    // Folder: buka arsip ke folder sementara, lalu pindahkan dengan nama yang belum dipakai.
    const archive = target
    await rename(partPathFor(archive), archive)
    this.update(job, { note: t('membuka folder') })
    const staging = await mkdtemp(join(localDir, '.seasible-extract-'))
    try {
      const warning = await unpackArchive(archive, staging, signal)
      // Nama di arsip bisa berisi karakter yang diganti saat dibuat di Windows: baca hasilnya.
      const [unpacked] = await readdir(staging)
      if (!unpacked) throw new Error(warning ?? t('Arsip folder kosong.'))
      const destination = await uniqueLocal(localDir, name)
      await rename(join(staging, unpacked), destination)
      this.update(job, {
        localPath: destination,
        note: warning
          ? t('Sebagian isi tidak bisa dibuat di komputer ini: {error}', { error: warning })
          : undefined
      })
    } finally {
      await rm(staging, { recursive: true, force: true }).catch(() => undefined)
      await rm(archive, { force: true }).catch(() => undefined)
      await discardPart(partPathFor(archive)).catch(() => undefined)
    }
    const cleanup = await this.transferSession(host, signal).catch(() => null)
    if (cleanup) {
      await runRoot(
        cleanup.client,
        `rm -f ${sq(folderArchive)} ${sq(`${folderArchive}.ok`)}`,
        cleanup.password,
        {
          timeoutMs: 60_000,
          asRoot: cleanup.asRoot
        }
      ).catch(() => undefined)
      cleanup.client.end()
    }
  }

  /** Tutup semua koneksi saat aplikasi berhenti. */
  dispose(): void {
    for (const job of this.jobs.values()) {
      job.controller.abort()
      if (!job.packed) continue
      try {
        rmSync(job.packed.dir, { recursive: true, force: true })
      } catch {
        // Masih dipakai; dibersihkan Windows bersama folder Temp.
      }
    }
    for (const entry of this.sessions.values())
      entry.session
        .then((session) => {
          if (session.timer) clearTimeout(session.timer)
          session.client.end()
        })
        .catch(() => undefined)
    this.sessions.clear()
  }
}
