import { indentUnit } from '@codemirror/language'
import { selectNextOccurrence } from '@codemirror/search'
import {
  EditorSelection,
  EditorState,
  type SelectionRange,
  type StateCommand
} from '@codemirror/state'
import { keymap, type KeyBinding } from '@codemirror/view'
import { describe, expect, it } from 'vitest'
import {
  duplicate,
  insertIndent,
  insertLineAbove,
  joinLines,
  lowerCase,
  readStatus,
  selectAllOccurrences,
  skipOccurrence,
  sortLinesCaseSensitive,
  sortLinesIgnoreCase,
  splitIntoLines,
  sublime,
  upperCase
} from './sublime'

/** `|` menandai kursor, `‹…›` menandai teks terpilih. */
function parse(marked: string, unit = '  '): EditorState {
  let doc = ''
  let start = 0
  const ranges: SelectionRange[] = []
  for (const ch of marked) {
    if (ch === '|') ranges.push(EditorSelection.cursor(doc.length))
    else if (ch === '‹') start = doc.length
    else if (ch === '›') ranges.push(EditorSelection.range(start, doc.length))
    else doc += ch
  }
  return EditorState.create({
    doc,
    selection: EditorSelection.create(ranges),
    extensions: [
      EditorState.allowMultipleSelections.of(true),
      indentUnit.of(unit),
      EditorState.tabSize.of(unit === '\t' ? 4 : unit.length)
    ]
  })
}

function show(state: EditorState): string {
  let text = state.doc.toString()
  for (const r of [...state.selection.ranges].reverse())
    text = r.empty
      ? `${text.slice(0, r.from)}|${text.slice(r.from)}`
      : `${text.slice(0, r.from)}‹${text.slice(r.from, r.to)}›${text.slice(r.to)}`
  return text
}

function run(marked: string, commands: StateCommand | StateCommand[], unit?: string): string {
  let state = parse(marked, unit)
  for (const command of [commands].flat()) command({ state, dispatch: (tr) => (state = tr.state) })
  return show(state)
}

describe('banyak kursor', () => {
  it('memilih semua kemunculan: kata utuh dari kursor, teks apa adanya dari pilihan', () => {
    expect(run('po|rt port export', selectAllOccurrences)).toBe('‹port› ‹port› export')
    expect(run('‹port› port export', selectAllOccurrences)).toBe('‹port› ‹port› ex‹port›')
    expect(run('a | b', selectAllOccurrences)).toBe('a | b')
  })

  it('melewati satu kemunculan', () => {
    expect(run('|x x x', [selectNextOccurrence, skipOccurrence])).toBe('x ‹x› x')
    expect(run('|x x x', [selectNextOccurrence, selectNextOccurrence, skipOccurrence])).toBe(
      '‹x› x ‹x›'
    )
    expect(run('|x x', skipOccurrence)).toBe('‹x› x')
  })

  it('memecah pilihan per baris tanpa menyentuh baris setelahnya', () => {
    expect(run('a‹b\ncd\ne›f', splitIntoLines)).toBe('a‹b›\n‹cd›\n‹e›f')
    expect(run('‹ab\ncd\n›ef', splitIntoLines)).toBe('‹ab›\n‹cd›\nef')
    expect(run('‹ab›', splitIntoLines)).toBe('‹ab›')
  })
})

describe('baris', () => {
  it('menggabungkan baris dengan satu spasi', () => {
    expect(run('a|  \n    b\nc', joinLines)).toBe('a| b\nc')
    expect(run('‹a\n  b\n\n  c›\nd', joinLines)).toBe('‹a b c›\nd')
    expect(run('a|', joinLines)).toBe('a|')
    expect(run('a|\n\nb', joinLines)).toBe('a|\nb')
  })

  it('menggandakan baris atau pilihan', () => {
    expect(run('a|b\nc', duplicate)).toBe('ab\na|b\nc')
    expect(run('‹ab›c', duplicate)).toBe('ab‹ab›c')
  })

  it('menyisipkan baris di atas dengan indentasi sama', () => {
    expect(run('x\n  ab|c', insertLineAbove)).toBe('x\n  |\n  abc')
  })

  it('mengurutkan pilihan atau seluruh file, baris kosong penutup tetap di akhir', () => {
    expect(run('|b\nA\nc\n', sortLinesIgnoreCase)).toMatch(/^\|?A\nb\|?\nc\n$/)
    expect(run('|b\na\nB\n', sortLinesCaseSensitive).replace('|', '')).toBe('B\na\nb\n')
    expect(run('z\n‹c\nb\n›a', sortLinesIgnoreCase).replace(/[‹›|]/g, '')).toBe('z\nb\nc\na')
  })
})

describe('teks', () => {
  it('mengubah huruf besar dan kecil pada kata atau pilihan', () => {
    expect(run('halo du|nia', upperCase)).toBe('halo DU|NIA')
    expect(run('‹HALO› Dunia', lowerCase)).toBe('‹halo› Dunia')
  })

  it('Tab mengisi sampai batas tab, memakai tab bila file memakai tab', () => {
    expect(run('a|b', insertIndent, '    ')).toBe('a   |b')
    expect(run('a|b', insertIndent, '\t')).toBe('a\t|b')
    expect(run('‹a\nb›', insertIndent)).toMatch(/^ {2}‹?a\n {2}b›$|^‹ {2}a\n {2}b›$/)
  })
})

it('file hanya-baca tidak berubah', () => {
  const state = EditorState.create({ doc: 'b\na', extensions: EditorState.readOnly.of(true) })
  const all = [joinLines, duplicate, insertLineAbove, sortLinesIgnoreCase, upperCase, insertIndent]
  for (const command of all)
    expect(command({ state, dispatch: () => expect.unreachable() })).toBe(false)
})

it('status menghitung kolom, kursor, dan karakter terpilih', () => {
  expect(readStatus(parse('a\n\tb|', '\t'))).toEqual({
    line: 2,
    column: 6,
    cursors: 1,
    selected: 0,
    cell: null
  })
  expect(readStatus(parse('‹ab› ‹cd›'))).toMatchObject({ cursors: 2, selected: 4 })
})

describe('tombol di macOS', () => {
  const bindings = EditorState.create({ extensions: sublime() })
    .facet(keymap)
    .flat() as KeyBinding[]
  const onMac = bindings.map((b) => b.mac ?? b.key)

  it('membiarkan pintasan bawaan sistem', () => {
    for (const key of ['Mod-h', 'Mod-m', 'Mod-g', 'Mod-Shift-ArrowUp', 'Mod-Shift-ArrowDown']) {
      expect(onMac).not.toContain(key)
      expect(bindings.map((b) => b.key)).toContain(key)
    }
  })

  it('tidak ada dua perintah di satu tombol', () => {
    // Tab memang dua: terima saran, lalu indentasi.
    const others = onMac.filter((key) => key !== 'Tab')
    expect(new Set(others).size).toBe(others.length)
  })
})
