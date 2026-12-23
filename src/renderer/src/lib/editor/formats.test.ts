import { ensureSyntaxTree } from '@codemirror/language'
import { EditorSelection, EditorState } from '@codemirror/state'
import { highlightTree, tagHighlighter, tags } from '@lezer/highlight'
import { describe, expect, it } from 'vitest'
import { logLanguage, textLanguage } from './log'
import {
  currentColumn,
  decorateAll,
  decorateChanges,
  detectDelimiter,
  looksLikeTsv,
  selectBox,
  splitCells,
  tableView
} from './table'
import { templateMarks } from './templates'

describe('tabel TSV dan CSV', () => {
  const cells = (line: string, delimiter: string): string[] =>
    splitCells(line, delimiter).map(({ from, to }) => line.slice(from, to))

  it('memecah sel, dengan kutip hanya berlaku di CSV', () => {
    expect(cells('a\tb c\t\td', '\t')).toEqual(['a', 'b c', '', 'd'])
    expect(cells('a,"b, c","d ""e"", f",', ',')).toEqual(['a', '"b, c"', '"d ""e"", f"', ''])
    expect(cells('"a\tb', '\t')).toEqual(['"a', 'b'])
    expect(cells('', ',')).toEqual([''])
    expect(cells('"",x', ',')).toEqual(['""', 'x'])
  })

  it('mengenali pemisah dan TSV tanpa akhiran', () => {
    expect(detectDelimiter('nama;harga\nA, B;1,5\nC;2\n')).toBe(';')
    expect(detectDelimiter('a,b\n1,2\n')).toBe(',')
    expect(detectDelimiter('a|b\n1|2\n')).toBe('|')
    expect(detectDelimiter('')).toBe(',')
    expect(looksLikeTsv('a\tb\n1\t2\n')).toBe(true)
    expect(looksLikeTsv('\tif (x)\n\t\treturn\n')).toBe(false)
    expect(looksLikeTsv('halo\ndunia\n')).toBe(false)
  })

  it('menyebutkan kolom di posisi kursor', () => {
    const at = (pos: number): ReturnType<typeof currentColumn> =>
      currentColumn(
        EditorState.create({
          doc: 'Nama\tPort\nweb\t80',
          selection: EditorSelection.cursor(pos),
          extensions: tableView('\t')
        })
      )
    expect(at(11)).toEqual({ index: 1, title: 'Nama' })
    expect(at(15)).toEqual({ index: 2, title: 'Port' })
    expect(currentColumn(EditorState.create({ doc: 'a\tb' }))).toBeNull()
  })

  it('pilihan kolom mengikuti letak sel di layar, bukan jumlah karakter', () => {
    const rows = [
      ['Nama', 'Port', 'Keterangan'],
      ['web', '80', 'utama'],
      ['database-server', '5432', 'postgres'],
      ['mail', '', 'surat']
    ]
    for (const delimiter of ['\t', ',']) {
      const state = EditorState.create({
        doc: rows.map((r) => r.join(delimiter)).join('\n'),
        extensions: tableView(delimiter)
      })
      const box = (from: number, to: number): string[] =>
        selectBox(state, { line: 2, column: from }, { line: 4, column: to }).map((r) =>
          state.sliceDoc(r.from, r.to)
        )
      // Kolom Port mulai di 17: 15 karakter terpanjang ditambah jarak 2.
      expect(box(17, 21)).toEqual(['80', '5432', ''])
      expect(box(21, 17)).toEqual(['80', '5432', ''])
      expect(box(17, 19)).toEqual(['80', '54', ''])
      // Tepi di jarak antarkolom tidak membawa pemisahnya.
      expect(box(16, 22)).toEqual(['80', '5432', ''])
      expect(box(0, 23)).toEqual([
        `web${delimiter}80`,
        `database-server${delimiter}5432`,
        `mail${delimiter}`
      ])
      // Lurus ke bawah: satu kursor per baris, juga di sel kosong.
      const cursors = selectBox(state, { line: 2, column: 17 }, { line: 4, column: 17 })
      expect(cursors.every((r) => r.empty)).toBe(true)
      expect(cursors.map((r) => r.from - state.doc.lineAt(r.from).from)).toEqual([4, 16, 5])
      // Jauh di kanan: ujung baris.
      const ends = selectBox(state, { line: 1, column: 90 }, { line: 4, column: 95 })
      expect(ends.map((r) => r.from)).toEqual([1, 2, 3, 4].map((n) => state.doc.line(n).to))
    }
  })

  it('menghitung ulang baris yang berubah saja memberi hasil yang sama', () => {
    // Acak yang bisa diulang.
    let seed = 7
    const random = (n: number): number => (seed = (seed * 48271) % 2147483647) % n
    for (const delimiter of ['\t', ',']) {
      let state = EditorState.create({
        doc: Array.from({ length: 12 }, (_, i) =>
          [`baris ${i}`, 'x'.repeat(i), '', `"a${delimiter}b"`].join(delimiter)
        ).join('\n'),
        extensions: tableView(delimiter)
      })
      const flat = (set: ReturnType<typeof decorateAll>): string[] => {
        const found: string[] = []
        for (const c = set.iter(); c.value; c.next()) {
          const { class: name, widget } = c.value.spec
          found.push(`${c.from}-${c.to} ${name ?? `${widget.width}${widget.tab}`}`)
        }
        return found.sort()
      }
      let set = decorateAll(state, 0, state.doc.length)
      let partial = 0
      for (let i = 0; i < 400; i++) {
        const from = random(state.doc.length + 1)
        const to = Math.min(state.doc.length, from + random(4))
        const insert = ['x', '', delimiter, '"', 'ab', '\n'][random(6)]
        const tr = state.update({ changes: { from, to, insert } })
        const next = decorateChanges(set, tr, 0, tr.state.doc.length)
        state = tr.state
        const full = decorateAll(state, 0, state.doc.length)
        if (next) {
          partial++
          expect(flat(next)).toEqual(flat(full))
        }
        set = next ?? full
      }
      expect(partial).toBeGreaterThan(100)
    }
  })

  it('tabel yang sangat lebar atau berbaris panjang tidak diratakan seluruhnya', () => {
    const count = (doc: string): { cells: number; paddings: number } => {
      const state = EditorState.create({ doc, extensions: tableView(',') })
      let [cells, paddings] = [0, 0]
      for (const c = decorateAll(state, 0, doc.length).iter(); c.value; c.next()) {
        if (c.value.spec.widget) paddings++
        else if (/cm-col/.test(c.value.spec.class)) cells++
      }
      return { cells, paddings }
    }
    expect(count(Array(2000).fill('1').join(','))).toEqual({ cells: 60, paddings: 60 })
    expect(count(`a,b\n${'x'.repeat(5000)},b`)).toEqual({ cells: 4, paddings: 1 })
    // Baris panjang: lebar di layar harus sama dengan jumlah karakternya, juga untuk tab.
    let state = EditorState.create({ doc: 'a\tb', extensions: tableView('\t') })
    expect(state.tabSize).toBe(4)
    state = state.update({ changes: { from: 0, insert: 'x'.repeat(5000) } }).state
    expect(state.tabSize).toBe(1)
  })
})

describe('template', () => {
  const parts = (text: string): string[] =>
    templateMarks(text).map((m) => `${m.part}:${text.slice(m.from, m.to)}`)

  it('menandai komentar, ekspresi, dan perintah Edge/Blade', () => {
    expect(parts('{{-- Panel\ninternal --}}')).toEqual(['comment:{{-- Panel\ninternal --}}'])
    expect(parts("{{ config('app') }}")).toEqual(['delimiter:{{', "string:'app'", 'delimiter:}}'])
    expect(parts("@vite(['a.ts', `b/${x}.vue`])")).toEqual([
      'directive:@vite',
      "string:'a.ts'",
      'string:`b/${x}.vue`'
    ])
    expect(parts('@inertiaHead()\n@end')).toEqual(['directive:@inertiaHead', 'directive:@end'])
    expect(parts('{!! $html !!} <%= x %> {% if a %}')).toHaveLength(6)
  })

  it('alamat email bukan perintah, dan pembuka tanpa penutup dilewati', () => {
    expect(parts('admin@contoh.id')).toEqual([])
    expect(parts('{{ a {% b %} @if(x')).toEqual(['delimiter:{%', 'delimiter:%}', 'directive:@if'])
    expect(parts("@if(a(b('c')) && d) 'luar'")).toEqual(['directive:@if', "string:'c'"])
  })

  it('kurung yang tidak ditutup tidak membuat macet', () => {
    const started = performance.now()
    templateMarks(`@if(${'('.repeat(50_000)}`)
    templateMarks('{{'.repeat(250_000))
    templateMarks("{{ 'a ".repeat(100_000) + '}}')
    templateMarks('@a('.repeat(100_000))
    templateMarks(`@a (${'a('.repeat(20_000)}`)
    expect(performance.now() - started).toBeLessThan(1500)
  })
})

describe('log dan teks', () => {
  const names = tagHighlighter([
    { tag: tags.deleted, class: 'galat' },
    { tag: tags.changed, class: 'peringatan' },
    { tag: tags.inserted, class: 'info' },
    { tag: tags.meta, class: 'waktu' },
    { tag: tags.number, class: 'angka' },
    { tag: tags.url, class: 'url' },
    { tag: tags.string, class: 'teks' },
    { tag: tags.keyword, class: 'metode' },
    { tag: tags.propertyName, class: 'kunci' },
    { tag: tags.comment, class: 'komentar' }
  ])
  const read = (doc: string, language = logLanguage): string[] => {
    const state = EditorState.create({ doc, extensions: language })
    const found: string[] = []
    highlightTree(ensureSyntaxTree(state, doc.length, 5000)!, names, (from, to, name) =>
      found.push(`${name}:${doc.slice(from, to)}`)
    )
    return found
  }

  it('mewarnai log Laravel, Nginx, dan syslog', () => {
    expect(read('[2026-12-23 07:55:32] production.ERROR: gagal {"id":7}')).toEqual([
      'waktu:2026-12-23 07:55:32',
      'galat:production.ERROR',
      'teks:"id"',
      'angka:7'
    ])
    expect(read('10.8.0.1 - - [23/Dec/2026:07:55:32 +0700] "GET /a HTTP/1.1" 200')).toEqual([
      'angka:10.8.0.1',
      'waktu:23/Dec/2026:07:55:32 +0700',
      'teks:"GET /a HTTP/1.1"',
      'angka:200'
    ])
    expect(read('Dec 23 07:55:32 web sshd[812]: Failed from 10.0.0.2 port 22')).toEqual([
      'waktu:Dec 23 07:55:32',
      'angka:812',
      'galat:Failed',
      'angka:10.0.0.2',
      'angka:22'
    ])
    expect(read('WARN lambat di https://a.id/x?y=1 /var/www/app')).toEqual([
      'peringatan:WARN',
      'url:https://a.id/x?y=1',
      'url:/var/www/app'
    ])
  })

  it('baris panjang berisi JSON ber-escape tidak membuat macet', () => {
    const item = '{\\"id\\":1,\\"url\\":\\"https://a.id/b\\",\\"x\\":\\"y\\"},'
    const started = performance.now()
    for (const line of [
      `local.INFO: [${item.repeat(4000)}`,
      '.'.repeat(100_000),
      'a.'.repeat(50_000)
    ])
      read(line)
    expect(performance.now() - started).toBeLessThan(1500)
    expect(read('INFO {\\"a\\":7} "b\\"c"')).toEqual(['info:INFO', 'angka:7', 'teks:"b\\"c"'])
  })

  it('teks biasa: kunci dan catatan, tanpa mewarnai kata galat', () => {
    expect(read('# Server\nHost: 10.0.0.1\nerror itu biasa', textLanguage)).toEqual([
      'komentar:# Server',
      'kunci:Host',
      'angka:10.0.0.1'
    ])
  })
})
