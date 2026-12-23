import { chmod, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { forbiddenLocalPath, listLocalFiles, LOCAL_FILE_TOOLS, localPath } from './local-files'
import { localPc } from './local-pc'
import { SYSTEM_PROMPT } from './prompt'
import { SERVER_TOOLS } from './server-tools'

const isWin = process.platform === 'win32'
const isMac = process.platform === 'darwin'

describe('sebutan komputer pengguna', () => {
  it('contoh path sesuai sistemnya', () => {
    expect(localPc('win32')).toMatchObject({ os: 'Windows', file: 'D:\\backup\\db.sql.gz' })
    expect(localPc('darwin')).toMatchObject({
      os: 'macOS',
      file: '/Users/nama/Downloads/db.sql.gz'
    })
    for (const platform of ['darwin', 'linux'] as const)
      expect(JSON.stringify(localPc(platform))).not.toMatch(/Windows|drive|\\\\/)
  })
  it('dipakai di deskripsi tool dan prompt', () => {
    const tools = JSON.stringify([LOCAL_FILE_TOOLS, SERVER_TOOLS])
    const { os, places } = localPc()
    expect(tools).toContain(`komputer pengguna (${os}`)
    expect(SYSTEM_PROMPT).toContain(`(${os}, misalnya ${places})`)
    if (!isWin) expect(tools).not.toMatch(/Windows|D:/)
  })
})

describe('localPath', () => {
  it('menerima path lengkap dan ~, menolak path relatif', () => {
    expect(localPath('~/Downloads', isWin ? 'C:\\Users\\a' : '/home/a')).toBe(
      isWin ? 'C:\\Users\\a\\Downloads' : '/home/a/Downloads'
    )
    expect(() => localPath('backup/db.sql')).toThrow(/harus lengkap/)
    if (!isWin) expect(localPath('~\\Downloads\\db', '/home/a')).toBe('/home/a/Downloads/db')
    if (isWin) {
      expect(localPath('"D:\\lokasi-backup\\db_new.sql.gz"')).toBe(
        'D:\\lokasi-backup\\db_new.sql.gz'
      )
      expect(localPath('d:')).toBe('d:\\')
    }
  })
})

describe('forbiddenLocalPath', () => {
  const home = isWin ? 'C:\\Users\\a' : '/home/a'
  const data = isWin
    ? 'C:\\Users\\a\\AppData\\Roaming\\Seasible\\data'
    : '/home/a/.config/Seasible/data'
  it('blokir kunci SSH dan data rahasia Seasible, file biasa boleh', () => {
    expect(forbiddenLocalPath(join(home, '.ssh', 'id_ed25519'), [data], home)).toMatch(/SSH/)
    expect(forbiddenLocalPath(join(data, 'secrets.json'), [data], home)).toMatch(/rahasia/)
    expect(forbiddenLocalPath(join(home, 'Downloads', 'db.sql.gz'), [data], home)).toBeNull()
    expect(forbiddenLocalPath(join(home, '.sshfoo', 'x'), [data], home)).toBeNull()
  })
  it('macOS: Keychain dan jalan lain lewat volume data', () => {
    const mac = '/Users/a'
    const app = '/Users/a/Library/Application Support/Seasible/data'
    const check = (path: string): string | null => forbiddenLocalPath(path, [app], mac, true)
    expect(check('/Users/a/Library/Keychains/login.keychain-db')).toMatch(/Keychain/)
    expect(check('/Library/Keychains/System.keychain')).toMatch(/Keychain/)
    expect(check('/System/Volumes/Data/Users/a/.ssh/id_ed25519')).toMatch(/SSH/)
    expect(check(`/system/volumes/data${app}/secrets.json`)).toMatch(/rahasia/)
    expect(check('/System/Volumes/Data/Users/a/Downloads/db.sql')).toBeNull()
    expect(forbiddenLocalPath(join(home, 'Library', 'Keychains'), [], home, false)).toBeNull()
  })
})

describe('listLocalFiles', () => {
  let dir = ''
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'local-'))
    await mkdir(join(dir, 'arsip'))
    await writeFile(join(dir, 'db_new.sql.gz'), 'x'.repeat(10))
    await writeFile(join(dir, 'catatan.txt'), 'y')
  })
  afterAll(() => rm(dir, { recursive: true, force: true }))

  it('folder dulu, lalu file dengan ukuran; filter nama', async () => {
    const all = JSON.parse(await listLocalFiles({ path: dir }, []))
    expect(all.entries.map((e: { name: string }) => e.name)).toEqual([
      'arsip',
      'catatan.txt',
      'db_new.sql.gz'
    ])
    expect(all.entries[2]).toMatchObject({ type: 'file', size: 10 })
    const sql = JSON.parse(await listLocalFiles({ path: dir, filter: '.SQL' }, []))
    expect(sql.entries).toHaveLength(1)
  })

  it('tanpa path: daftar drive; folder rahasia ditolak', async () => {
    expect(JSON.parse(await listLocalFiles({}, [])).drives.length).toBeGreaterThan(0)
    expect(await listLocalFiles({ path: dir }, [dir])).toMatch(/rahasia/)
  })

  it.runIf(isMac)('macOS: folder rahasia tetap ditolak lewat symlink', async () => {
    const link = join(dir, 'pintasan')
    await symlink(join(dir, 'arsip'), link)
    expect(await listLocalFiles({ path: link }, [await realpath(join(dir, 'arsip'))])).toMatch(
      /rahasia/
    )
    // Kebalikannya: folder rahasianya yang berupa symlink.
    expect(await listLocalFiles({ path: join(dir, 'arsip') }, [link])).toMatch(/rahasia/)
  })

  it.runIf(isMac)('macOS: akses ditolak diberi petunjuk System Settings', async () => {
    const locked = join(dir, 'terkunci')
    await mkdir(locked)
    await chmod(locked, 0o000)
    expect(await listLocalFiles({ path: locked }, [])).toMatch(/System Settings/)
    await chmod(locked, 0o700)
  })
})
