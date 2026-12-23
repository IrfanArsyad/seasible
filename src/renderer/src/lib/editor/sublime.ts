import { acceptCompletion } from '@codemirror/autocomplete'
import {
  addCursorAbove,
  addCursorBelow,
  copyLineDown,
  cursorMatchingBracket,
  deleteLine,
  deleteToLineEnd,
  deleteToLineStart,
  indentLess,
  indentMore,
  insertBlankLine,
  moveLineDown,
  moveLineUp,
  redo,
  selectLine,
  selectParentSyntax,
  toggleBlockComment,
  toggleComment,
  transposeChars
} from '@codemirror/commands'
import { foldAll, foldCode, indentUnit, unfoldAll, unfoldCode } from '@codemirror/language'
import { gotoLine, openSearchPanel, SearchCursor, selectNextOccurrence } from '@codemirror/search'
import {
  countColumn,
  EditorSelection,
  EditorState,
  Prec,
  type ChangeSpec,
  type Extension,
  type SelectionRange,
  type StateCommand,
  type Transaction
} from '@codemirror/state'
import {
  crosshairCursor,
  EditorView,
  keymap,
  rectangularSelection,
  scrollPastEnd,
  ViewPlugin,
  type Command
} from '@codemirror/view'
import { tk } from '@shared/i18n'
import { wheelZoom } from '../utils/wheel'
import { currentColumn, isColumnDrag } from './table'

/**
 * Perilaku ala Sublime Text untuk `CodeEditor`: shortcut keyboard, banyak kursor, pilihan
 * kolom, dan ukuran huruf. Perintah yang sudah ada di CodeMirror dipakai langsung; sisanya
 * ditulis di sini. Pasang lewat `extensions={[sublime()]}`.
 */

/* ---------- Pilihan dan banyak kursor ---------- */

/** Pilih semua kemunculan teks terpilih, atau kata di kursor bila tidak ada yang dipilih. */
export const selectAllOccurrences: StateCommand = ({ state, dispatch }) => {
  const { main } = state.selection
  const target = main.empty ? state.wordAt(main.head) : main
  if (!target) return false
  const ranges: SelectionRange[] = []
  let mainIndex = 0
  const cursor = new SearchCursor(state.doc, state.sliceDoc(target.from, target.to))
  while (!cursor.next().done) {
    const { from, to } = cursor.value
    if (main.empty) {
      const word = state.wordAt(from)
      if (word?.from !== from || word.to !== to) continue
    }
    if (from === target.from) mainIndex = ranges.length
    ranges.push(EditorSelection.range(from, to))
  }
  if (!ranges.length) return false
  dispatch(state.update({ selection: EditorSelection.create(ranges, mainIndex) }))
  return true
}

/** Lewati kemunculan yang terakhir dipilih dan pilih kemunculan berikutnya. */
export const skipOccurrence: StateCommand = ({ state, dispatch }) => {
  const before = state.selection.ranges
  return selectNextOccurrence({
    state,
    dispatch: (tr: Transaction) => {
      const after = tr.newSelection.ranges
      const added = after.find((r) => !before.some((b) => b.eq(r)))
      // Belum ada yang dipilih: langkah pertama hanya memilih kata di kursor.
      if (after.length === before.length || !added) return dispatch(tr)
      const last = before[before.length - 1]
      const ranges = after.filter((r) => !r.eq(last))
      dispatch(
        state.update({
          selection: EditorSelection.create(ranges, ranges.indexOf(added)),
          effects: EditorView.scrollIntoView(added.to)
        })
      )
    }
  })
}

/** Pecah pilihan menjadi satu pilihan (satu kursor) per baris. */
export const splitIntoLines: StateCommand = ({ state, dispatch }) => {
  const { doc, selection } = state
  const ranges = selection.ranges.flatMap((range) => {
    const first = doc.lineAt(range.from).number
    const last = doc.lineAt(range.to).number
    const parts: SelectionRange[] = []
    for (let n = first; n <= last; n++) {
      const line = doc.line(n)
      // Pilihan yang berakhir tepat di awal baris tidak menyentuh baris itu.
      if (n > first && range.to === line.from) break
      parts.push(
        EditorSelection.range(Math.max(line.from, range.from), Math.min(line.to, range.to))
      )
    }
    return parts
  })
  if (ranges.length === selection.ranges.length) return false
  dispatch(state.update({ selection: EditorSelection.create(ranges, ranges.length - 1) }))
  return true
}

/* ---------- Baris ---------- */

/** Gabungkan baris kursor (atau semua baris terpilih) dengan baris di bawahnya. */
export const joinLines: StateCommand = ({ state, dispatch }) => {
  if (state.readOnly) return false
  const { doc } = state
  const targets = new Set<number>()
  for (const range of state.selection.ranges) {
    const first = doc.lineAt(range.from).number
    const last = Math.max(first + 1, doc.lineAt(range.to).number)
    for (let n = first; n < Math.min(last, doc.lines); n++) targets.add(n)
  }
  const changes: ChangeSpec[] = []
  let end = 0
  // Baris hasil gabungan sejauh ini sudah berisi teks, jadi teks berikutnya perlu spasi.
  let hasText = false
  for (const n of [...targets].sort((a, b) => a - b)) {
    const line = doc.line(n)
    const next = doc.line(n + 1)
    hasText = (hasText && targets.has(n - 1)) || Boolean(line.text.trim())
    const from = Math.max(end, line.from + line.text.trimEnd().length)
    end = next.from + next.text.length - next.text.trimStart().length
    changes.push({ from, to: end, insert: hasText && next.text.trim() ? ' ' : '' })
  }
  if (!changes.length) return false
  dispatch(state.update({ changes, scrollIntoView: true, userEvent: 'input.join' }))
  return true
}

/** Gandakan teks terpilih, atau seluruh baris bila tidak ada yang dipilih. */
export const duplicate: StateCommand = ({ state, dispatch }) => {
  if (state.readOnly) return false
  if (state.selection.ranges.every((r) => r.empty)) return copyLineDown({ state, dispatch })
  const spec = state.changeByRange((range) => {
    const text = state.sliceDoc(range.from, range.to)
    return {
      changes: { from: range.to, insert: text },
      range: EditorSelection.range(range.to, range.to + text.length)
    }
  })
  dispatch(state.update(spec, { scrollIntoView: true, userEvent: 'input.copyline' }))
  return true
}

/** Baris kosong baru di atas baris kursor, dengan indentasi yang sama. */
export const insertLineAbove: StateCommand = ({ state, dispatch }) => {
  if (state.readOnly) return false
  const spec = state.changeByRange((range) => {
    const line = state.doc.lineAt(range.head)
    const indent = /^\s*/.exec(line.text)?.[0] ?? ''
    return {
      changes: { from: line.from, insert: indent + state.lineBreak },
      range: EditorSelection.cursor(line.from + indent.length)
    }
  })
  dispatch(state.update(spec, { scrollIntoView: true, userEvent: 'input' }))
  return true
}

/** Urutkan baris terpilih, atau seluruh file bila tidak ada yang dipilih. */
const sortLines =
  (caseSensitive: boolean): StateCommand =>
  ({ state, dispatch }) => {
    if (state.readOnly) return false
    const { doc, selection } = state
    const key = (text: string): string => (caseSensitive ? text : text.toLowerCase())
    const whole = selection.ranges.every((r) => r.empty)
    const blocks = whole ? [{ from: 0, to: doc.length }] : selection.ranges.filter((r) => !r.empty)
    const changes: ChangeSpec[] = []
    let done = 0
    for (const block of blocks) {
      const first = Math.max(done + 1, doc.lineAt(block.from).number)
      let last = doc.lineAt(block.to).number
      // Baris yang hanya tersentuh di awalnya, termasuk baris kosong penutup file, tidak ikut.
      if (last > first && doc.line(last).from === block.to) last--
      if (last <= first) continue
      done = last
      const lines = Array.from({ length: last - first + 1 }, (_, i) => doc.line(first + i).text)
      const sorted = [...lines].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0))
      if (sorted.some((text, i) => text !== lines[i]))
        changes.push({
          from: doc.line(first).from,
          to: doc.line(last).to,
          insert: sorted.join(state.lineBreak)
        })
    }
    if (changes.length) dispatch(state.update({ changes, userEvent: 'input.sort' }))
    return true
  }
export const sortLinesIgnoreCase = sortLines(false)
export const sortLinesCaseSensitive = sortLines(true)

/* ---------- Teks ---------- */

const changeCase =
  (convert: (text: string) => string): StateCommand =>
  ({ state, dispatch }) => {
    if (state.readOnly) return false
    const spec = state.changeByRange((range) => {
      const target = range.empty ? state.wordAt(range.head) : range
      if (!target) return { range }
      const insert = convert(state.sliceDoc(target.from, target.to))
      return {
        changes: { from: target.from, to: target.to, insert },
        range: range.empty ? range : EditorSelection.range(range.from, range.from + insert.length)
      }
    })
    dispatch(state.update(spec, { userEvent: 'input' }))
    return true
  }
export const upperCase = changeCase((text) => text.toUpperCase())
export const lowerCase = changeCase((text) => text.toLowerCase())

/** Tab: geser baris bila beberapa baris terpilih, selain itu isi sampai batas tab berikutnya. */
export const insertIndent: StateCommand = ({ state, dispatch }) => {
  if (state.readOnly) return false
  const { doc } = state
  if (state.selection.ranges.some((r) => r.to > doc.lineAt(r.from).to))
    return indentMore({ state, dispatch })
  const unit = state.facet(indentUnit)
  const spec = state.changeByRange((range) => {
    const line = doc.lineAt(range.from)
    const column = countColumn(line.text.slice(0, range.from - line.from), state.tabSize)
    const insert = unit === '\t' ? unit : ' '.repeat(unit.length - (column % unit.length))
    return {
      changes: { from: range.from, to: range.to, insert },
      range: EditorSelection.cursor(range.from + insert.length)
    }
  })
  dispatch(state.update(spec, { scrollIntoView: true, userEvent: 'input' }))
  return true
}

const openReplace: Command = (view) => {
  openSearchPanel(view)
  view.dom.querySelector<HTMLInputElement>('.cm-search [name=replace]')?.select()
  return true
}

/* ---------- Ukuran huruf ---------- */

const FONT_KEY = 'seasible.editor-font'
const FONT = { min: 9, max: 28, initial: 13.5 }

function applyFont(view: EditorView, size: number): void {
  view.dom.style.setProperty('--editor-font-size', `${size}px`)
  view.requestMeasure()
}

function readFont(): number {
  const saved = Number(localStorage.getItem(FONT_KEY))
  return saved >= FONT.min && saved <= FONT.max ? saved : FONT.initial
}

/** `step` 0 mengembalikan ukuran bawaan. */
const zoom =
  (step: number): Command =>
  (view) => {
    const size = step ? Math.min(FONT.max, Math.max(FONT.min, readFont() + step)) : FONT.initial
    localStorage.setItem(FONT_KEY, String(size))
    applyFont(view, size)
    return true
  }

const mouseAndFont = ViewPlugin.define((view) => {
  applyFont(view, readFont())
  const zoomStep = wheelZoom()
  const onWheel = (event: WheelEvent): void => {
    if (!event.ctrlKey || !event.deltaY) return
    event.preventDefault()
    const step = zoomStep(event)
    if (step) zoom(step)(view)
  }
  // Tombol tengah dipakai memilih kolom; cegah gulir otomatis bawaan Chromium.
  const onMouseDown = (event: MouseEvent): void => {
    if (event.button === 1) event.preventDefault()
  }
  view.dom.addEventListener('wheel', onWheel, { passive: false })
  view.dom.addEventListener('mousedown', onMouseDown)
  return {
    destroy() {
      view.dom.removeEventListener('wheel', onWheel)
      view.dom.removeEventListener('mousedown', onMouseDown)
    }
  }
})

/* ---------- Paket lengkap ---------- */

export interface SublimeOptions {
  /** Ctrl+W: tutup file. */
  onclose?: () => void
}

export function sublime({ onclose }: SublimeOptions = {}): Extension {
  const bind = (key: string, run: Command, shift?: Command): object => ({
    key,
    run,
    shift,
    preventDefault: true
  })
  // Di macOS ⌘H, ⌘M, ⌘G, dan ⇧⌘↑/↓ milik sistem; tombolnya mengikuti Sublime Text versi Mac.
  const bindMac = (key: string, mac: string, run: Command): object => ({ ...bind(key, run), mac })
  return [
    EditorState.allowMultipleSelections.of(true),
    // Seperti Sublime, `$` dan `-` memisahkan kata: Ctrl+D di `$port` memilih `port` saja.
    Prec.highest(EditorState.languageData.of(() => [{ wordChars: '' }])),
    rectangularSelection({ eventFilter: isColumnDrag }),
    crosshairCursor(),
    scrollPastEnd(),
    mouseAndFont,
    Prec.high(
      keymap.of([
        // Pilihan dan banyak kursor
        bind('Mod-d', selectNextOccurrence),
        bind('Mod-k Mod-d', skipOccurrence),
        bindMac('Alt-F3', 'Ctrl-Cmd-g', selectAllOccurrences),
        bind('Mod-l', selectLine),
        bind('Mod-Shift-l', splitIntoLines),
        bind('Mod-Alt-ArrowUp', addCursorAbove),
        bind('Mod-Alt-ArrowDown', addCursorBelow),
        bind('Mod-Shift-a', selectParentSyntax),
        bindMac('Mod-m', 'Ctrl-m', cursorMatchingBracket),
        // Baris
        bind('Mod-Shift-d', duplicate),
        bind('Mod-Shift-k', deleteLine),
        bindMac('Mod-Shift-ArrowUp', 'Ctrl-Cmd-ArrowUp', moveLineUp),
        bindMac('Mod-Shift-ArrowDown', 'Ctrl-Cmd-ArrowDown', moveLineDown),
        bind('Mod-j', joinLines),
        bind('Mod-Enter', insertBlankLine),
        bind('Mod-Shift-Enter', insertLineAbove),
        bind('F9', sortLinesIgnoreCase),
        bind('Mod-F9', sortLinesCaseSensitive),
        // Teks
        bind('Mod-/', toggleComment),
        bind('Mod-Shift-/', toggleBlockComment),
        bind('Mod-k Mod-u', upperCase),
        bind('Mod-k Mod-l', lowerCase),
        bind('Mod-k Mod-k', deleteToLineEnd),
        bind('Mod-k Mod-Backspace', deleteToLineStart),
        bind('Mod-t', transposeChars),
        bind('Mod-y', redo),
        { key: 'Tab', run: acceptCompletion },
        bind('Tab', insertIndent, indentLess),
        // Cari dan pindah
        bindMac('Mod-h', 'Mod-Alt-f', openReplace),
        bindMac('Mod-g', 'Ctrl-g', gotoLine),
        // Lipat blok
        bind('Mod-Shift-[', foldCode),
        bind('Mod-Shift-]', unfoldCode),
        bind('Mod-k Mod-1', foldAll),
        bind('Mod-k Mod-j', unfoldAll),
        // Tampilan dan file
        bind('Mod-=', zoom(1), zoom(1)),
        bind('Mod--', zoom(-1)),
        bind('Mod-0', zoom(0)),
        ...(onclose
          ? [
              bind('Mod-w', () => {
                onclose()
                return true
              })
            ]
          : [])
      ])
    )
  ]
}

/* ---------- Status dan daftar shortcut untuk antarmuka ---------- */

export interface EditorStatus {
  line: number
  column: number
  /** Jumlah kursor/pilihan. */
  cursors: number
  /** Jumlah karakter terpilih. */
  selected: number
  /** Kolom tabel di posisi kursor, untuk TSV dan CSV. */
  cell: { index: number; title: string } | null
}

export function readStatus(state: EditorState): EditorStatus {
  const { main, ranges } = state.selection
  const line = state.doc.lineAt(main.head)
  return {
    line: line.number,
    column: countColumn(line.text.slice(0, main.head - line.from), state.tabSize) + 1,
    cursors: ranges.length,
    selected: ranges.reduce((n, r) => n + r.to - r.from, 0),
    cell: currentColumn(state)
  }
}

/** Kabari `onchange` setiap posisi kursor atau pilihan berubah. */
export const editorStatus = (onchange: (status: EditorStatus) => void): Extension =>
  EditorView.updateListener.of((update) => {
    if (update.docChanged || update.selectionSet) onchange(readStatus(update.state))
  })

export interface ShortcutGroup {
  title: string
  /** `mac` diisi bila tombolnya di macOS bukan sekadar Ctrl jadi ⌘. */
  items: { keys: string; mac?: string; info: string }[]
}

export const SHORTCUTS: ShortcutGroup[] = [
  {
    title: tk('Banyak kursor'),
    items: [
      { keys: 'Ctrl+D', info: tk('Pilih kata, lalu kemunculan berikutnya') },
      { keys: 'Ctrl+K, Ctrl+D', info: tk('Lewati kemunculan ini') },
      { keys: 'Alt+F3', mac: '⌃⌘G', info: tk('Pilih semua kemunculan') },
      { keys: 'Ctrl+Shift+L', info: tk('Satu kursor per baris terpilih') },
      { keys: 'Ctrl+Alt+↑ / ↓', info: tk('Tambah kursor di atas / bawah') },
      { keys: 'Ctrl+Klik', info: tk('Tambah kursor di posisi klik') },
      { keys: 'Alt+Seret', info: tk('Pilih kolom (atau seret tombol tengah)') },
      { keys: 'Esc', info: tk('Kembali ke satu kursor') }
    ]
  },
  {
    title: tk('Baris'),
    items: [
      { keys: 'Ctrl+L', info: tk('Pilih baris') },
      { keys: 'Ctrl+X / Ctrl+C', info: tk('Tanpa pilihan: potong / salin satu baris') },
      { keys: 'Ctrl+Shift+D', info: tk('Gandakan baris atau pilihan') },
      { keys: 'Ctrl+Shift+K', info: tk('Hapus baris') },
      { keys: 'Ctrl+Shift+↑ / ↓', mac: '⌃⌘↑ / ↓', info: tk('Pindahkan baris') },
      { keys: 'Ctrl+J', info: tk('Gabungkan dengan baris berikutnya') },
      { keys: 'Ctrl+Enter', info: tk('Baris baru di bawah') },
      { keys: 'Ctrl+Shift+Enter', info: tk('Baris baru di atas') },
      { keys: 'F9', info: tk('Urutkan baris') }
    ]
  },
  {
    title: tk('Teks'),
    items: [
      { keys: 'Ctrl+/', info: tk('Jadikan komentar atau kembalikan') },
      { keys: 'Ctrl+] / Ctrl+[', info: tk('Geser indentasi') },
      { keys: 'Ctrl+K, Ctrl+U', info: tk('Huruf besar') },
      { keys: 'Ctrl+K, Ctrl+L', info: tk('Huruf kecil') },
      { keys: 'Ctrl+K, Ctrl+K', info: tk('Hapus sampai akhir baris') },
      { keys: 'Ctrl+Z / Ctrl+Y', mac: '⌘Z / ⇧⌘Z', info: tk('Urungkan / ulangi') }
    ]
  },
  {
    title: tk('Cari & pindah'),
    items: [
      { keys: 'Ctrl+F', info: tk('Cari') },
      { keys: 'Ctrl+H', mac: '⌥⌘F', info: tk('Cari dan ganti') },
      { keys: 'F3 / Shift+F3', mac: '⌘G / ⇧⌘G', info: tk('Hasil berikutnya / sebelumnya') },
      { keys: 'Ctrl+G', mac: '⌃G', info: tk('Ke nomor baris') },
      { keys: 'Ctrl+M', mac: '⌃M', info: tk('Ke kurung pasangannya') },
      { keys: 'Ctrl+Shift+A', info: tk('Perluas pilihan') },
      { keys: 'Ctrl+Shift+[ / ]', info: tk('Lipat / buka blok') },
      { keys: 'Ctrl+K, Ctrl+1', info: tk('Lipat semua') },
      { keys: 'Ctrl+K, Ctrl+J', info: tk('Buka semua lipatan') }
    ]
  },
  {
    title: tk('File & tampilan'),
    items: [
      { keys: 'Ctrl+S', info: tk('Simpan ke server') },
      { keys: 'Ctrl+W', info: tk('Tutup file') },
      { keys: 'Ctrl+= / Ctrl+-', info: tk('Perbesar / perkecil huruf (atau Ctrl+gulir)') },
      { keys: 'Ctrl+0', info: tk('Ukuran huruf bawaan') }
    ]
  }
]
