import { describe, expect, it } from 'vitest'
import { CHUNK_SIZE, parseDone, planChunks, stageName } from './upload'

describe('planChunks', () => {
  it('potongan 8 MB, potongan terakhir sisa', () => {
    const chunks = planChunks(CHUNK_SIZE * 2 + 5)
    expect(chunks).toEqual([
      { index: 0, start: 0, length: CHUNK_SIZE },
      { index: 1, start: CHUNK_SIZE, length: CHUNK_SIZE },
      { index: 2, start: CHUNK_SIZE * 2, length: 5 }
    ])
    expect(planChunks(0)).toEqual([])
    expect(planChunks(CHUNK_SIZE)).toHaveLength(1)
  })
})

describe('stageName', () => {
  it('sama untuk file yang sama, beda bila ukuran atau waktu ubah berubah', () => {
    const a = stageName('D:\\backup\\db.sql.gz', 100, 1000)
    expect(a).toMatch(/^\.seasible-upload-[0-9a-f]{16}$/)
    expect(stageName('d:\\BACKUP\\db.sql.gz', 100, 1000)).toBe(a)
    expect(stageName('D:\\backup\\db.sql.gz', 101, 1000)).not.toBe(a)
    expect(stageName('D:\\backup\\db.sql.gz', 100, 2000)).not.toBe(a)
  })
})

describe('parseDone', () => {
  it('abaikan baris rusak, duplikat, dan nomor di luar jangkauan', () => {
    expect([...parseDone('0\n2\n2\nx\n-1\n9\n\n1\n', 3)].sort()).toEqual([0, 1, 2])
    expect(parseDone('', 3).size).toBe(0)
  })
})
