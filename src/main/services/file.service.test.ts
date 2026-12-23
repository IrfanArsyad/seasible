import { createHash, randomBytes } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FileTransfer, Host } from '@shared/types'
import { CHUNK_SIZE } from '../files/chunks'
import { hasTestShell, posixPath, startTestServer, type TestServer } from '../files/ssh-test-server'
import type { HostConnector } from '../ssh/host-connector'
import { FileService, numberedName, windowsName } from './file.service'
import type { InventoryService } from './inventory.service'

const sha = (data: Buffer): string => createHash('sha256').update(data).digest('hex')

describe('nama file lokal', () => {
  it('memberi nomor tanpa merusak ekstensi', () => {
    expect(numberedName('a.txt', 0)).toBe('a.txt')
    expect(numberedName('a.txt', 1)).toBe('a (1).txt')
    expect(numberedName('backup.tar.gz', 2)).toBe('backup (2).tar.gz')
    expect(numberedName('.env', 1)).toBe('.env (1)')
    expect(numberedName('README', 1)).toBe('README (1)')
  })

  it('membuat nama yang sah di Windows', () => {
    expect(windowsName('a:b?.txt')).toBe('a_b_.txt')
    expect(windowsName('con.log')).toBe('_con.log')
    expect(windowsName('folder. ')).toBe('folder__')
    expect(windowsName('.env')).toBe('.env')
    expect(windowsName('café 日本.txt')).toBe('café 日本.txt')
  })
})

// Kedua mode memakai perintah berbeda (pemilik file, chown), jadi semuanya diuji dua kali.
describe.skipIf(!hasTestShell).each([
  ['user login', false],
  ['root', true]
])('FileService sebagai %s', (_label, asRoot) => {
  let server: TestServer
  let service: FileService
  const dir = mkdtempSync(join(tmpdir(), 'file-service-'))
  const remoteRoot = join(dir, 'server')
  const localRoot = join(dir, 'local')
  const downloads = join(dir, 'unduhan')
  for (const d of [remoteRoot, localRoot, downloads]) mkdirSync(d)
  const remote = posixPath(remoteRoot)
  const host = { id: 'h1', name: 'lokal', user: 'deploy' } as Host
  const listeners = new Set<(info: FileTransfer) => void>()

  /** Tunggu sampai transfer `id` berhenti (selesai, gagal, atau dibatalkan). */
  const settled = (id: string): Promise<FileTransfer> =>
    new Promise((resolve) => {
      const check = (info: FileTransfer): void => {
        if (info.id !== id || !['done', 'error', 'cancelled'].includes(info.status)) return
        listeners.delete(check)
        resolve(info)
      }
      listeners.add(check)
      const now = service.transfers().find((x) => x.id === id)
      if (now) check(now)
    })
  const upload = async (path: string, overwrite = false, to = remote): Promise<FileTransfer> => {
    const [job] = await service.upload({
      hostId: 'h1',
      localPaths: [path],
      remoteDir: to,
      overwrite
    })
    return settled(job.id)
  }

  beforeAll(async () => {
    server = await startTestServer(asRoot ? join(dir, 'shims') : undefined)
    service = new FileService({
      connector: {
        connect: () => server.connect(),
        findHost: async () => host
      } as unknown as HostConnector,
      inventory: { sudoPasswordFor: async () => null } as unknown as InventoryService,
      events: {
        emit: (_channel, payload) => {
          if (payload) for (const listener of [...listeners]) listener(payload as FileTransfer)
        }
      }
    })
  })

  afterAll(() => {
    service?.dispose()
    server?.close()
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  })

  it('mendeteksi akses, dan kembali ke home bila folder terakhir sudah tidak ada', async () => {
    expect((await service.list('h1', remote)).asRoot).toBe(asRoot)
    await expect(service.list('h1', `${remote}/hilang`)).rejects.toThrow(/tidak ada/)
    expect((await service.list('h1', `${remote}/hilang`, true)).path).not.toContain('hilang')
  })

  it('koneksi jelajah yang putus disambung ulang sendiri', async () => {
    await service.list('h1', remote)
    server.dropAll()
    expect((await service.list('h1', remote)).path).toBe(remote)
  })

  it('perubahan orang lain di file teks tidak tertimpa diam-diam', async () => {
    const f = `${remote}/konf.txt`
    const first = await service.writeText('h1', f, 'a')
    const result = await service.writeText('h1', f, 'b', first.mtime - 5)
    expect(result.changed).toBe(true)
    expect((await service.readText('h1', f)).content).toBe('a')
    expect((await service.writeText('h1', f, 'b')).changed).toBeUndefined()
  })

  it('unggah file: bentrok ditandai, lalu bisa ditimpa lewat retry', async () => {
    const local = join(localRoot, 'data.bin')
    const data = randomBytes(CHUNK_SIZE + 777)
    writeFileSync(local, data)
    writeFileSync(join(remoteRoot, 'data.bin'), 'lama')
    const failed = await upload(local)
    expect(failed).toMatchObject({ status: 'error', conflict: true })
    expect(readFileSync(join(remoteRoot, 'data.bin'), 'utf8')).toBe('lama')
    service.retry(failed.id, true)
    const done = await settled(failed.id)
    expect(done).toMatchObject({ status: 'done', size: data.length })
    expect(done.conflict).toBeUndefined()
    expect(sha(readFileSync(join(remoteRoot, 'data.bin')))).toBe(sha(data))
  }, 30_000)

  it('unggah folder lalu gabungkan ke folder yang sudah ada', async () => {
    const source = join(localRoot, 'proyek é')
    mkdirSync(join(source, 'sub'), { recursive: true })
    writeFileSync(join(source, 'a.txt'), 'baru')
    writeFileSync(join(source, 'sub', 'b.txt'), 'b')
    expect(await upload(source)).toMatchObject({ status: 'done' })
    const target = join(remoteRoot, 'proyek é')
    expect(readFileSync(join(target, 'sub', 'b.txt'), 'utf8')).toBe('b')

    writeFileSync(join(target, 'milik-server.txt'), 'tetap')
    writeFileSync(join(source, 'a.txt'), 'lebih baru')
    const conflict = await upload(source)
    expect(conflict).toMatchObject({ status: 'error', conflict: true })
    service.retry(conflict.id, true)
    expect(await settled(conflict.id)).toMatchObject({ status: 'done' })
    expect(readFileSync(join(target, 'a.txt'), 'utf8')).toBe('lebih baru')
    expect(readFileSync(join(target, 'milik-server.txt'), 'utf8')).toBe('tetap')
    // Tidak ada arsip atau folder sementara yang tertinggal di server.
    expect(readdirSync(remoteRoot).filter((n) => n.startsWith('.seasible'))).toEqual([])
  }, 30_000)

  it('dua unduhan bernama sama dari folder berbeda tidak saling menimpa', async () => {
    for (const [sub, text] of [
      ['satu', 'isi satu'],
      ['dua', 'isi dua']
    ]) {
      mkdirSync(join(remoteRoot, sub))
      writeFileSync(join(remoteRoot, sub, 'app.conf'), text)
    }
    const jobs = await service.download({
      hostId: 'h1',
      remotePaths: [`${remote}/satu/app.conf`, `${remote}/dua/app.conf`],
      localDir: downloads
    })
    const done = await Promise.all(jobs.map((j) => settled(j.id)))
    expect(done.map((d) => d.status)).toEqual(['done', 'done'])
    expect(done.map((d) => readFileSync(d.localPath, 'utf8'))).toEqual(['isi satu', 'isi dua'])
    expect(readdirSync(downloads).sort()).toEqual(['app (1).conf', 'app.conf'])
  }, 30_000)

  it('unduh folder dengan nama non-ASCII', async () => {
    mkdirSync(join(remoteRoot, 'www', 'gambar 日本'), { recursive: true })
    writeFileSync(join(remoteRoot, 'www', 'gambar 日本', 'café.txt'), 'ok')
    const [job] = await service.download({
      hostId: 'h1',
      remotePaths: [`${remote}/www`],
      localDir: downloads
    })
    const done = await settled(job.id)
    expect(done).toMatchObject({ status: 'done', kind: 'folder' })
    expect(readFileSync(join(done.localPath, 'gambar 日本', 'café.txt'), 'utf8')).toBe('ok')
    expect(readdirSync(downloads).filter((n) => n.startsWith('.'))).toEqual([])
  }, 30_000)

  it('unduhan dibatalkan lalu dilanjutkan; membersihkan daftar membuang sisanya', async () => {
    const data = randomBytes(CHUNK_SIZE * 6)
    writeFileSync(join(remoteRoot, 'besar.bin'), data)
    const start = async (): Promise<FileTransfer> => {
      const [job] = await service.download({
        hostId: 'h1',
        remotePaths: [`${remote}/besar.bin`],
        localDir: downloads
      })
      const stop = (info: FileTransfer): void => {
        if (info.id !== job.id || info.bytes < CHUNK_SIZE) return
        listeners.delete(stop)
        service.cancel(job.id)
      }
      listeners.add(stop)
      return settled(job.id)
    }
    const cancelled = await start()
    expect(cancelled.status).toBe('cancelled')
    service.retry(cancelled.id)
    const done = await settled(cancelled.id)
    expect(done.status).toBe('done')
    expect(sha(readFileSync(done.localPath))).toBe(sha(data))
    rmSync(done.localPath)

    expect((await start()).status).toBe('cancelled')
    expect(existsSync(join(downloads, 'besar.bin.seasible-part'))).toBe(true)
    service.clearFinished()
    expect(service.transfers()).toEqual([])
    await expect
      .poll(() => readdirSync(downloads).filter((n) => n.includes('.seasible-')), { timeout: 5000 })
      .toEqual([])
  }, 60_000)
})
