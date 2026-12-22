import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { forbiddenLocalPath, listLocalFiles, localPath } from './local-files'

const isWin = process.platform === 'win32'

describe('localPath', () => {
  it('menerima path lengkap dan ~, menolak path relatif', () => {
    expect(localPath('~/Downloads', isWin ? 'C:\\Users\\a' : '/home/a')).toBe(
      isWin ? 'C:\\Users\\a\\Downloads' : '/home/a/Downloads'
    )
    expect(() => localPath('backup/db.sql')).toThrow(/harus lengkap/)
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
})
