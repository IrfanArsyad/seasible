import type { Extension, Text } from '@codemirror/state'
import { Decoration } from '@codemirror/view'
import { visibleMarks } from './marks'

/**
 * Penanda untuk file template (Edge, Blade, Handlebars, EJS, Jinja): bahasa dasarnya HTML atau
 * config biasa, jadi `{{ … }}`, komentar, dan `@perintah(…)` diwarnai terpisah di atasnya.
 */
export type TemplatePart = 'comment' | 'delimiter' | 'directive' | 'string'

export interface TemplateMark {
  from: number
  to: number
  part: TemplatePart
}

/** Pembuka dan penutupnya. Komentar lebih dulu karena awalnya sama dengan ekspresi. */
const BLOCKS: [open: string, close: string, comment?: boolean][] = [
  ['{{!--', '--}}', true],
  ['{{--', '--}}', true],
  ['{#', '#}', true],
  ['<%#', '%>', true],
  ['{!!', '!!}'],
  ['{{{', '}}}'],
  ['{{', '}}'],
  ['{%', '%}'],
  ['<%', '%>']
]
const START = /\{\{|\{#|\{!!|\{%|<%|(?<![\w@.])@!?[a-zA-Z_][\w.]*/g
const STRINGS = /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\\n])*`/g
/** Argumen perintah yang lebih panjang dari ini tidak diwarnai. */
const MAX_ARGUMENTS = 500

/** Akhir argumen `(…)` yang dimulai di `from`, di baris yang sama; -1 bila tidak ditutup. */
function argumentsEnd(text: string, from: number): number {
  let depth = 0
  for (let i = from; i < Math.min(text.length, from + MAX_ARGUMENTS); i++) {
    if (text[i] === '\n') return -1
    if (text[i] === '(') depth++
    else if (text[i] === ')' && --depth === 0) return i + 1
  }
  return -1
}

export function templateMarks(text: string): TemplateMark[] {
  const marks: TemplateMark[] = []
  const strings = (from: number, to: number): void => {
    for (const match of text.slice(from, to).matchAll(STRINGS))
      marks.push({
        from: from + match.index,
        to: from + match.index + match[0].length,
        part: 'string'
      })
  }
  // Penutup yang sudah pasti tidak ada lagi: tanpa ini, banyak pembuka yang tidak ditutup
  // membuat sisa file dicari berulang-ulang.
  const missing = new Set<string>()
  START.lastIndex = 0
  for (let match = START.exec(text); match; match = START.exec(text)) {
    const from = match.index
    if (match[0].includes('@')) {
      const to = from + match[0].length
      marks.push({ from, to, part: 'directive' })
      const open = text[to] === ' ' ? to + 1 : to
      const end = text[open] === '(' ? argumentsEnd(text, open) : -1
      if (end === -1) continue
      strings(open, end)
      START.lastIndex = end
      continue
    }
    const [open, close, comment] = BLOCKS.find(([o]) => text.startsWith(o, from))!
    const at = missing.has(close) ? -1 : text.indexOf(close, from + open.length)
    if (at === -1) {
      missing.add(close)
      START.lastIndex = from + open.length
      continue
    }
    const to = at + close.length
    if (comment) marks.push({ from, to, part: 'comment' })
    else {
      marks.push({ from, to: from + open.length, part: 'delimiter' })
      strings(from + open.length, at)
      marks.push({ from: at, to, part: 'delimiter' })
    }
    START.lastIndex = to
  }
  return marks
}

const MARK: Record<TemplatePart, Decoration> = {
  comment: Decoration.mark({ class: 'cm-t-comment' }),
  delimiter: Decoration.mark({ class: 'cm-t-delimiter' }),
  directive: Decoration.mark({ class: 'cm-t-directive' }),
  string: Decoration.mark({ class: 'cm-t-string' })
}

/** Seluruh isi dibaca karena komentar bisa mulai jauh di atas; menggulir memakai hasil lama. */
const cache = new WeakMap<Text, TemplateMark[]>()

export const templateSyntax: Extension = visibleMarks((view) => {
  const { doc } = view.state
  const marks = cache.get(doc) ?? templateMarks(doc.toString())
  cache.set(doc, marks)
  const { from, to } = view.viewport
  return marks
    .filter((m) => m.to > from && m.from < to)
    .map((m) => MARK[m.part].range(m.from, m.to))
})
