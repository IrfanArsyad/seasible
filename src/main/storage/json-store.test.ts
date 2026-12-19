import { mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { JsonStore } from './json-store'

interface Data {
  items: string[]
}

describe('JsonStore', () => {
  let dir: string
  let file: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'store-'))
    file = join(dir, 'data.json')
  })
  afterEach(() => rm(dir, { recursive: true, force: true }))

  const store = (): JsonStore<Data> => new JsonStore<Data>(file, () => ({ items: [] }))

  it('memakai data default bila file belum ada, lalu menulis atomik', async () => {
    const s = store()
    expect(await s.read()).toEqual({ items: [] })
    await s.update((d) => {
      d.items.push('a')
    })
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ items: ['a'] })
  })

  it('memuat ulang file yang diubah dari luar dan tidak menimpanya', async () => {
    const s = store()
    await s.update((d) => {
      d.items.push('a')
    })
    await writeFile(file, JSON.stringify({ items: ['a', 'luar'] }))
    // Pastikan waktu ubah berbeda walau sistem berkas kasar resolusinya.
    const later = new Date(Date.now() + 5_000)
    await utimes(file, later, later)
    expect((await s.read()).items).toEqual(['a', 'luar'])
    await s.update((d) => {
      d.items.push('b')
    })
    expect(JSON.parse(await readFile(file, 'utf8')).items).toEqual(['a', 'luar', 'b'])
  })

  it('file rusak dicadangkan lalu memakai data default', async () => {
    await writeFile(file, '{rusak')
    expect(await store().read()).toEqual({ items: [] })
  })
})
