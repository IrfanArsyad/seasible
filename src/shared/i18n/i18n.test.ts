import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EN, EN_MODULES } from './en'
import { translate } from './index'

const ROOT = join(import.meta.dirname, '..', '..')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return /\.(ts|svelte)$/.test(entry.name) && !entry.name.endsWith('.test.ts') ? [path] : []
  })
}

/** Semua teks yang dibungkus `t('…')` atau `tk('…')` di kode, dengan lokasinya. */
function collectKeys(): { keys: Map<string, string>; dynamic: string[] } {
  const keys = new Map<string, string>()
  const dynamic: string[] = []
  for (const file of sourceFiles(ROOT)) {
    const text = readFileSync(file, 'utf8')
    const where = relative(ROOT, file)
    for (const match of text.matchAll(/\btk?\(\s*(['"])((?:\\.|(?!\1)[^\\])*)\1/g)) {
      if (!keys.has(match[2])) keys.set(match[2], where)
    }
    // Template literal dengan ${} tidak bisa jadi kunci terjemahan: pakai parameter {nama}.
    for (const match of text.matchAll(/\btk?\(\s*`[^`]*\$\{/g)) {
      dynamic.push(`${where}: ${match[0]}`)
    }
  }
  return { keys, dynamic }
}

const params = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

describe('terjemahan', () => {
  const { keys, dynamic } = collectKeys()

  it('menemukan teks yang diterjemahkan di kode', () => {
    expect(keys.size).toBeGreaterThan(50)
  })

  it('setiap teks t()/tk() punya terjemahan bahasa Inggris', () => {
    const missing = [...keys]
      .filter(([key]) => !(key in EN))
      .map(([key, file]) => `${file}: ${key}`)
    expect(missing).toEqual([])
  })

  it('parameter {nama} di terjemahan sama dengan teks aslinya', () => {
    const mismatched = Object.entries(EN)
      .filter(([source, english]) => params(source).join() !== params(english).join())
      .map(([source]) => source)
    expect(mismatched).toEqual([])
  })

  it('kunci yang sama di beberapa modul kamus punya terjemahan yang sama', () => {
    const seen = new Map<string, { module: string; english: string }>()
    const conflicts: string[] = []
    for (const [module, dict] of Object.entries(EN_MODULES)) {
      for (const [source, english] of Object.entries(dict)) {
        const first = seen.get(source)
        if (first && first.english !== english) {
          conflicts.push(`${source}: ${first.module}="${first.english}" ${module}="${english}"`)
        }
        if (!first) seen.set(source, { module, english })
      }
    }
    expect(conflicts).toEqual([])
  })

  it('tidak memakai template literal sebagai kunci terjemahan', () => {
    expect(dynamic).toEqual([])
  })

  it('teks tanpa terjemahan tetap tampil apa adanya, parameter diisi', () => {
    expect(translate('en', 'Tambah host belum ada di kamus')).toBe('Tambah host belum ada di kamus')
    expect(translate('id', '{n} run berjalan', { n: 3 })).toBe('3 run berjalan')
    expect(translate('en', '{n} run berjalan', { n: 3 })).toBe('3 runs in progress')
    expect(translate('en', 'Tutup')).toBe('Close')
    expect(translate('id', 'Tutup')).toBe('Tutup')
  })
})
