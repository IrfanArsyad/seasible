import { describe, expect, it } from 'vitest'
import { isReadOnlySql, readOnlyWrap, splitStatements, sqlDanger } from './sql-tool'

describe('splitStatements', () => {
  it('titik koma di dalam string tidak memisah', () => {
    expect(splitStatements("SELECT 'a;b'; SHOW TABLES;\n")).toEqual(["SELECT 'a;b'", 'SHOW TABLES'])
    expect(splitStatements('SELECT "x\\";y"')).toEqual(['SELECT "x\\";y"'])
  })
})

describe('isReadOnlySql', () => {
  it('SELECT/SHOW/DESCRIBE/EXPLAIN/WITH dianggap baca, termasuk setelah komentar', () => {
    expect(isReadOnlySql('SHOW TABLES; SELECT COUNT(*) FROM users')).toBe(true)
    expect(isReadOnlySql('-- cek\nDESCRIBE users')).toBe(true)
    expect(isReadOnlySql('with x as (select 1) select * from x')).toBe(true)
  })
  it('perubahan data atau campuran butuh izin', () => {
    expect(isReadOnlySql('SELECT 1; DELETE FROM users')).toBe(false)
    expect(isReadOnlySql('INSERT INTO a VALUES (1)')).toBe(false)
    expect(isReadOnlySql('')).toBe(false)
  })
})

describe('sqlDanger', () => {
  it('tandai DROP, TRUNCATE, DELETE/UPDATE tanpa WHERE', () => {
    expect(sqlDanger('DROP TABLE users')).toMatch(/drop table/i)
    expect(sqlDanger('TRUNCATE logs')).toMatch(/truncate/i)
    expect(sqlDanger('DELETE FROM users;')).toMatch(/delete/i)
    expect(sqlDanger('UPDATE users SET a=1')).toMatch(/update/i)
    expect(sqlDanger('UPDATE users SET a=1 WHERE id=2')).toBe('')
    expect(sqlDanger('DELETE FROM users WHERE id=2')).toBe('')
  })
})

describe('readOnlyWrap', () => {
  it('membungkus di transaksi read-only lalu rollback', () => {
    expect(readOnlyWrap('mysql', 'SELECT 1;')).toBe(
      'SET SESSION TRANSACTION READ ONLY;\nSTART TRANSACTION READ ONLY;\nSELECT 1;\nROLLBACK;\n'
    )
    expect(readOnlyWrap('postgresql', 'SELECT 1')).toBe('BEGIN READ ONLY;\nSELECT 1;\nROLLBACK;\n')
  })
})
