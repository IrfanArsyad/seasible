import {
  EditorSelection,
  EditorState,
  Facet,
  Prec,
  StateField,
  type Extension,
  type Line,
  type Range,
  type SelectionRange,
  type Transaction
} from '@codemirror/state'
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type ViewUpdate
} from '@codemirror/view'

/**
 * Tampilan kolom untuk TSV dan CSV: tiap kolom diratakan dan diberi warna sendiri, seperti
 * tabel. Yang berubah hanya tampilannya; isi file dan cara menyuntingnya tetap teks biasa.
 */

/** Sel yang lebih panjang dari ini tidak ikut melebarkan kolomnya (dalam karakter). */
const MAX_WIDTH = 60
const GAP = 2
const COLORS = 7
/** Kolom sesudahnya tampil apa adanya, supaya tabel yang sangat lebar tetap ringan disunting. */
const MAX_COLUMNS = 60
/**
 * Baris sepanjang ini tidak diratakan: CodeMirror hanya menggambar bagian yang terlihat dari
 * baris panjang, dihitung dari jumlah karakternya, sehingga jarak tambahan membuatnya kosong.
 */
const LONG_LINE = 4000

export interface Cell {
  from: number
  to: number
}

/** Pecah satu baris menjadi sel; pemisah di dalam tanda kutip CSV tidak dihitung. */
export function splitCells(line: string, delimiter: string): Cell[] {
  const cells: Cell[] = []
  let from = 0
  let quoted = delimiter !== '\t' && line[0] === '"'
  for (let i = quoted ? 1 : 0; i < line.length; i++) {
    if (quoted) {
      if (line[i] !== '"') continue
      if (line[i + 1] === '"') i++
      else quoted = false
    } else if (line[i] === delimiter) {
      cells.push({ from, to: i })
      from = i + 1
      if (delimiter !== '\t' && line[from] === '"') {
        quoted = true
        i++
      }
    }
  }
  cells.push({ from, to: line.length })
  return cells
}

/** Pemisah yang jumlahnya paling konsisten di baris-baris awal. */
export function detectDelimiter(content: string): string {
  const lines = content.split('\n', 30).filter((l) => l.trim())
  let best = ','
  let bestScore = 0
  for (const delimiter of [',', ';', '\t', '|']) {
    const counts = lines.map((l) => splitCells(l, delimiter).length - 1)
    const score = Math.min(...counts) * 1000 + counts.reduce((n, c) => n + c, 0)
    if (score > bestScore) [best, bestScore] = [delimiter, score]
  }
  return best
}

/** Teks dengan tab di posisi yang konsisten, walau namanya bukan .tsv. */
export function looksLikeTsv(content: string): boolean {
  const lines = content.split('\n', 20).filter((l) => l.trim())
  const counts = lines.map((l) => (l.startsWith('\t') ? 0 : l.split('\t').length - 1))
  return lines.length > 1 && counts[0] > 0 && counts.every((n) => n === counts[0])
}

const delimiterFacet = Facet.define<string, string | null>({
  combine: (values) => values[0] ?? null
})

/** Lebar kolom hanya bertambah selama menyunting, supaya tabel tidak bergeser-geser. */
const widthsField = StateField.define<number[]>({
  create: (state) => grow([], state, 1, state.doc.lines),
  update: (widths, tr) => {
    if (!tr.docChanged) return widths
    let next = widths
    tr.changes.iterChangedRanges((_fromA, _toA, from, to) => {
      const { doc } = tr.state
      next = grow(next, tr.state, doc.lineAt(from).number, doc.lineAt(to).number)
    })
    return next
  }
})

function grow(widths: number[], state: EditorState, first: number, last: number): number[] {
  const delimiter = state.facet(delimiterFacet) ?? '\t'
  let next = widths
  for (let n = first; n <= last; n++) {
    const cells = splitCells(state.doc.line(n).text, delimiter)
    for (let i = 0; i < Math.min(cells.length, MAX_COLUMNS); i++) {
      const length = cells[i].to - cells[i].from
      const width = length <= MAX_WIDTH ? length : 0
      if (width <= (next[i] ?? -1)) continue
      // Daftar yang sama dikembalikan bila tidak ada yang melebar: tandanya tabel tidak bergeser.
      if (next === widths) next = [...widths]
      next[i] = width
    }
  }
  return next
}

/** Ada baris yang terlalu panjang untuk diratakan. Tetap berlaku sampai file ditutup. */
const longField = StateField.define<boolean>({
  create: ({ doc }) => {
    for (let n = 1; n <= doc.lines; n++) if (doc.line(n).length >= LONG_LINE) return true
    return false
  },
  update: (long, { docChanged, changes, state: { doc } }) => {
    if (!long && docChanged)
      changes.iterChangedRanges((_fromA, _toA, from, to) => {
        for (let n = doc.lineAt(from).number; n <= doc.lineAt(to).number; n++)
          long ||= doc.line(n).length >= LONG_LINE
      })
    return long
  }
})

/** Tab selebar satu karakter, supaya hitungan CodeMirror untuk baris panjang tepat. */
const narrowTabs = Prec.high(
  EditorState.tabSize.computeN([longField], (state) => (state.field(longField) ? [1] : []))
)

/** Sel beserta tempatnya di layar, dalam satuan lebar karakter. */
interface PlacedCell extends Cell {
  start: number
  /** Jarak ke sel berikutnya; null bila pemisahnya tampil apa adanya. */
  space: number | null
}

/** Satu-satunya hitungan tata letak: dipakai untuk menggambar dan untuk pilihan kolom. */
function placeCells(state: EditorState, line: Line): PlacedCell[] {
  const delimiter = state.facet(delimiterFacet) ?? '\t'
  const widths = state.field(widthsField)
  const aligned = line.length < LONG_LINE ? MAX_COLUMNS : 0
  let next = 0
  return splitCells(line.text, delimiter).map(({ from, to }, column) => {
    const start = next
    const end = start + to - from
    const space = column < aligned ? Math.max(0, widths[column] - (to - from)) + GAP : null
    if (space !== null) next = end + space
    else if (delimiter === '\t') next = (Math.floor(end / state.tabSize) + 1) * state.tabSize
    else next = end + 1
    return { from, to, start, space }
  })
}

/** Jarak kosong sampai kolom berikutnya. `tab`: menggantikan karakter tab di layar. */
class Padding extends WidgetType {
  constructor(
    readonly width: number,
    readonly tab: boolean
  ) {
    super()
  }
  override eq(other: Padding): boolean {
    return other.width === this.width && other.tab === this.tab
  }
  override toDOM(): HTMLElement {
    const span = document.createElement('span')
    span.style.display = 'inline-block'
    span.style.width = `${this.width}ch`
    if (this.tab) span.textContent = '\u200b'
    return span
  }
  override ignoreEvent(): boolean {
    return false
  }
}

const head = Decoration.line({ class: 'cm-table-head' })
const even = Decoration.line({ class: 'cm-table-even' })
const delimiterMark = Decoration.mark({ class: 'cm-table-delimiter' })
const columnMarks = Array.from({ length: COLORS }, (_, i) =>
  Decoration.mark({ class: `cm-col-${i}` })
)

/** Warna dan jarak untuk baris-baris di antara dua posisi. */
function decorate(state: EditorState, first: number, last: number): Range<Decoration>[] {
  const tabs = state.facet(delimiterFacet) === '\t'
  const found: Range<Decoration>[] = []
  const end = state.doc.lineAt(last).number
  for (let n = state.doc.lineAt(first).number; n <= end; n++) {
    const line = state.doc.line(n)
    if (n === 1) found.push(head.range(line.from))
    else if (n % 2) found.push(even.range(line.from))
    const cells = placeCells(state, line)
    for (let i = 0; i < Math.min(cells.length, MAX_COLUMNS); i++) {
      const { from, to, space } = cells[i]
      if (to > from) found.push(columnMarks[i % COLORS].range(line.from + from, line.from + to))
      if (i === cells.length - 1) break
      const at = line.from + to
      if (tabs && space !== null)
        found.push(Decoration.replace({ widget: new Padding(space, true) }).range(at, at + 1))
      else if (!tabs) {
        found.push(delimiterMark.range(at, at + 1))
        if (space !== null)
          found.push(
            Decoration.widget({ widget: new Padding(space - 1, false), side: 1 }).range(at + 1)
          )
      }
    }
  }
  return found
}

export const decorateAll = (state: EditorState, from: number, to: number): DecorationSet =>
  Decoration.set(decorate(state, from, to), true)

/**
 * Hitung ulang baris yang berubah saja, di antara `from` dan `to` (posisi sesudah perubahan).
 * null bila seluruhnya harus dihitung ulang: jumlah baris atau lebar kolom berubah.
 */
export function decorateChanges(
  decorations: DecorationSet,
  { startState, state, changes }: Transaction | ViewUpdate,
  from: number,
  to: number
): DecorationSet | null {
  const { doc } = state
  if (doc.lines !== startState.doc.lines) return null
  if (state.field(widthsField) !== startState.field(widthsField)) return null
  let next = decorations.map(changes)
  changes.iterChangedRanges((_fromA, _toA, start, end) => {
    if (end < from || start > to) return
    const first = doc.lineAt(Math.max(start, from)).from
    const last = doc.lineAt(Math.min(end, to)).to
    next = next.update({
      filterFrom: first,
      filterTo: last,
      filter: () => false,
      add: decorate(state, first, last),
      sort: true
    })
  })
  return next
}

/** Mengetik tidak menggambar ulang seluruh tabel, jadi tabel besar tetap ringan. */
const columns = Prec.highest(
  ViewPlugin.fromClass(
    class {
      decorations: DecorationSet = Decoration.none
      from = 0
      to = 0
      constructor(view: EditorView) {
        this.build(view)
      }
      build(view: EditorView): void {
        ;({ from: this.from, to: this.to } = view.viewport)
        this.decorations = decorateAll(view.state, this.from, this.to)
      }
      update(update: ViewUpdate): void {
        const { viewport } = update.view
        if (update.docChanged) {
          this.from = update.changes.mapPos(this.from, -1)
          this.to = update.changes.mapPos(this.to, 1)
        }
        const next =
          viewport.from < this.from || viewport.to > this.to
            ? null
            : update.docChanged
              ? decorateChanges(this.decorations, update, this.from, this.to)
              : this.decorations
        if (next) this.decorations = next
        else this.build(update.view)
      }
    },
    { decorations: (plugin) => plugin.decorations }
  )
)

/* ---------- Pilihan kolom dengan mouse ---------- */

/** Seret dengan Alt atau tombol tengah, seperti di Sublime Text. */
export const isColumnDrag = (event: MouseEvent): boolean =>
  event.button === 1 || (event.button === 0 && event.altKey)

export interface TablePoint {
  /** Nomor baris, mulai 1. */
  line: number
  /** Posisi di layar, dalam satuan lebar karakter. */
  column: number
}

/**
 * Teks di dalam kotak antara dua titik. Dihitung dari letak sel di layar, bukan dari jumlah
 * karakter, karena kolom diratakan dengan jarak yang tidak ada di teksnya. Pemisah di tepi kotak
 * tidak ikut terpilih.
 */
export function selectBox(state: EditorState, a: TablePoint, b: TablePoint): SelectionRange[] {
  const left = Math.max(0, Math.min(a.column, b.column))
  const right = Math.max(0, a.column, b.column)
  const ranges: SelectionRange[] = []
  for (let n = Math.min(a.line, b.line); n <= Math.max(a.line, b.line); n++) {
    const line = state.doc.line(n)
    const cells = placeCells(state, line)
    const first = cells.find((c) => left < c.start + c.to - c.from)
    const last = cells.findLast((c) => c.start < right)
    const from = first ? first.from + Math.max(0, left - first.start) : line.length
    const to = last ? Math.min(last.to, last.from + right - last.start) : 0
    if (from < to) {
      ranges.push(EditorSelection.range(line.from + from, line.from + to))
      continue
    }
    const at = cells.findLast((c) => c.start <= left)!
    ranges.push(EditorSelection.cursor(line.from + Math.min(at.to, at.from + left - at.start)))
  }
  return ranges
}

function pointAt(view: EditorView, event: MouseEvent): TablePoint {
  const at = view.posAtCoords({ x: event.clientX, y: event.clientY }, false)
  const content = view.contentDOM
  const padding = parseFloat(getComputedStyle(content.querySelector('.cm-line')!).paddingLeft)
  const x = event.clientX - content.getBoundingClientRect().left - padding
  return {
    line: view.state.doc.lineAt(at).number,
    column: Math.round(x / view.defaultCharacterWidth)
  }
}

const boxSelection = Prec.high(
  EditorView.mouseSelectionStyle.of((view, event) => {
    if (!isColumnDrag(event)) return null
    let start = pointAt(view, event)
    let before = view.state.selection
    return {
      update(update) {
        if (!update.docChanged) return
        const line = update.changes.mapPos(update.startState.doc.line(start.line).from)
        start = { ...start, line: update.state.doc.lineAt(line).number }
        before = before.map(update.changes)
      },
      get(current, _extend, multiple) {
        const ranges = selectBox(view.state, start, pointAt(view, current))
        return EditorSelection.create(multiple ? [...ranges, ...before.ranges] : ranges)
      }
    }
  })
)

export const tableView = (delimiter: string): Extension => [
  delimiterFacet.of(delimiter),
  widthsField,
  longField,
  narrowTabs,
  columns,
  boxSelection
]

/** Kolom tabel di posisi kursor: nomor dan judulnya. */
export function currentColumn(state: EditorState): { index: number; title: string } | null {
  const delimiter = state.facet(delimiterFacet)
  if (!delimiter) return null
  const { head: pos } = state.selection.main
  const line = state.doc.lineAt(pos)
  const index = splitCells(line.text, delimiter).findIndex((c) => pos - line.from <= c.to)
  const header = state.doc.line(1).text
  const cell = splitCells(header, delimiter)[index]
  const title = cell ? header.slice(cell.from, cell.to).replace(/^"|"$/g, '') : ''
  return { index: index + 1, title }
}
