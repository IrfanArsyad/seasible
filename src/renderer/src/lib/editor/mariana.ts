import { HighlightStyle, syntaxHighlighting, syntaxTree } from '@codemirror/language'
import { Prec, type Extension, type Range } from '@codemirror/state'
import { Decoration, EditorView } from '@codemirror/view'
import { tags } from '@lezer/highlight'
import { visibleMarks } from './marks'

/**
 * Skema warna Mariana, bawaan Sublime Text 4. Warna latar, garis, dan teks antarmuka di sekitar
 * editor ada di kelas `.editor-mariana` (app.css); di sini warna sintaksnya.
 */
const COLOR = {
  text: '#d8dee9',
  white: '#ffffff',
  gray: '#a6acb9',
  pink: '#c695c6',
  red: '#ec5f66',
  coral: '#f97b58',
  orange: '#f9ae58',
  background: '#303841',
  green: '#99c794',
  teal: '#5fb4b4',
  blue: '#6699cc'
}

/** Bahasa yang isinya pasangan kunci dan nilai: kuncinya diwarnai supaya mudah dibaca. */
const KEYED = /^(YAML|JSON|JSON-LD|TOML|INI|Shell|Nginx|Caddyfile|Terraform|Dockerfile|Log)$/

const italic = { fontStyle: 'italic' }

function colors(language: string | null): HighlightStyle {
  const keyed = KEYED.test(language ?? 'Log')
  return HighlightStyle.define([
    {
      tag: [tags.comment, tags.separator, tags.punctuation, tags.derefOperator],
      color: COLOR.gray
    },
    { tag: [tags.string, tags.attributeValue, tags.regexp, tags.inserted], color: COLOR.green },
    // Mode INI menandai nilai sebagai "quote"; di Markdown itu benar-benar kutipan.
    { tag: tags.quote, color: language === 'INI' ? COLOR.green : COLOR.gray },
    { tag: [tags.number, tags.labelName, tags.changed], color: COLOR.orange },
    { tag: [tags.bool, tags.null, tags.self], color: COLOR.red, ...italic },
    { tag: [tags.atom, tags.definitionKeyword, tags.documentMeta], color: COLOR.pink, ...italic },
    {
      tag: [tags.keyword, tags.attributeName, tags.character, tags.escape, tags.unit, tags.color],
      color: COLOR.pink
    },
    { tag: tags.function(tags.punctuation), color: COLOR.pink, ...italic },
    { tag: [tags.tagName, tags.modifier, tags.deleted], color: COLOR.red },
    { tag: tags.operator, color: COLOR.coral },
    { tag: [tags.paren, tags.squareBracket, tags.brace], color: COLOR.white },
    {
      tag: [tags.angleBracket, tags.special(tags.brace), tags.meta, tags.processingInstruction],
      color: COLOR.teal
    },
    {
      tag: [
        tags.function(tags.variableName),
        tags.function(tags.propertyName),
        tags.url,
        tags.link
      ],
      color: COLOR.blue
    },
    { tag: tags.function(tags.definition(tags.variableName)), color: COLOR.teal },
    { tag: [tags.standard(tags.variableName), tags.typeName], color: COLOR.blue, ...italic },
    { tag: [tags.className, tags.definition(tags.typeName)], color: COLOR.orange },
    {
      tag: [tags.propertyName, tags.definition(tags.variableName)],
      color: keyed ? COLOR.teal : COLOR.text
    },
    { tag: [tags.variableName, tags.content, tags.name], color: COLOR.text },
    { tag: tags.heading, color: COLOR.text, fontWeight: 'bold' },
    { tag: tags.strong, fontWeight: 'bold' },
    { tag: tags.emphasis, ...italic },
    { tag: tags.strikethrough, textDecoration: 'line-through' },
    { tag: tags.invalid, color: COLOR.white, backgroundColor: COLOR.red }
  ])
}

const mark = (name: string): Decoration => Decoration.mark({ class: `cm-m-${name}` })
const quote = mark('quote')
const key = mark('key')
const parameter = mark('parameter')
const operator = mark('operator')

const STRING = /string|QuotedLiteral|AttributeValue/i
const QUOTE = /["'`]/

/** Detail Mariana yang tidak bisa dinyatakan lewat tag sintaks: tanda kutip, parameter, `$`. */
const details = visibleMarks((view) => {
  const { doc } = view.state
  const found: Range<Decoration>[] = []
  for (const { from, to } of view.visibleRanges)
    syntaxTree(view.state).iterate({
      from,
      to,
      enter: (node) => {
        // Kode yang belum lengkap bisa punya simpul kosong, dan penanda kosong ditolak CodeMirror.
        if (node.to === node.from) return
        const { name } = node
        const at = (pos: number): string => doc.sliceString(pos, pos + 1)
        if (name === 'VariableDefinition' || name === 'VariableName') {
          const parent = node.node.parent?.name
          if (parent === 'ParamList' || parent === 'Parameter' || parent === 'PropertyParameter')
            found.push(parameter.range(node.from, node.to))
          if (at(node.from) === '$' && node.to > node.from + 1 && name === 'VariableName')
            found.push(quote.range(node.from, node.from + 1))
        } else if (name === 'Spread') {
          found.push(operator.range(node.from, node.to))
        } else if (STRING.test(name) || name === 'PropertyName') {
          const inner = node.node
          // Kunci objek yang ditulis sebagai string: `{ '@shared': … }`.
          if (inner.parent?.name === 'Property' && !inner.prevSibling && QUOTE.test(at(node.from)))
            found.push(key.range(node.from, node.to))
          if (QUOTE.test(at(node.from))) found.push(quote.range(node.from, node.from + 1))
          if (node.to > node.from + 1 && QUOTE.test(at(node.to - 1)))
            found.push(quote.range(node.to - 1, node.to))
        }
      }
    })
  return found
})

const theme = Prec.high(
  EditorView.theme(
    {
      '.cm-content': { color: COLOR.text },
      '.cm-cursor, .cm-dropCursor': { borderLeftColor: COLOR.orange, borderLeftWidth: '2px' },
      '&.cm-focused .cm-matchingBracket, .cm-matchingBracket': {
        backgroundColor: 'transparent',
        boxShadow: `inset 0 -1px ${COLOR.orange}`
      },
      '&.cm-focused .cm-nonmatchingBracket, .cm-nonmatchingBracket': {
        backgroundColor: 'transparent',
        boxShadow: `inset 0 -1px ${COLOR.red}`
      },
      '.cm-activeLineGutter': { backgroundColor: '#46525c', color: COLOR.white },
      '.cm-m-quote, .cm-m-key': { color: COLOR.teal },
      '.cm-m-parameter': { color: COLOR.orange },
      '.cm-m-operator': { color: COLOR.coral },
      '.cm-t-comment, .cm-t-comment *': { color: `${COLOR.gray} !important` },
      '.cm-t-delimiter, .cm-t-delimiter *': { color: `${COLOR.teal} !important` },
      '.cm-t-directive, .cm-t-directive *': { color: `${COLOR.pink} !important` },
      '.cm-t-string, .cm-t-string *': { color: `${COLOR.green} !important` },
      // Teks yang dicari dan kata yang sama dengan pilihan harus tetap terbaca di semua warna.
      '.cm-searchMatch': {
        backgroundColor: 'rgb(249 174 88 / 0.12) !important',
        outline: '1px solid rgb(249 174 88 / 0.6)'
      },
      '.cm-searchMatch-selected': { backgroundColor: `${COLOR.orange} !important` },
      '.cm-searchMatch-selected, .cm-searchMatch-selected *': {
        color: `${COLOR.background} !important`
      },
      '.cm-selectionMatch': {
        backgroundColor: 'rgb(255 255 255 / 0.06)',
        outline: '1px solid rgb(166 172 185 / 0.6)'
      },
      '.cm-table-head': { fontWeight: 'bold', boxShadow: `inset 0 -1px ${COLOR.teal}` },
      '.cm-table-even': { backgroundColor: 'rgb(255 255 255 / 0.025)' },
      '.cm-table-delimiter': { opacity: '0.35' },
      '.cm-col-0': { color: COLOR.text },
      '.cm-col-1': { color: COLOR.blue },
      '.cm-col-2': { color: COLOR.green },
      '.cm-col-3': { color: COLOR.orange },
      '.cm-col-4': { color: COLOR.pink },
      '.cm-col-5': { color: COLOR.teal },
      '.cm-col-6': { color: COLOR.coral }
    },
    { dark: true }
  )
)

export const mariana = (language: string | null): Extension => [
  theme,
  syntaxHighlighting(colors(language)),
  details
]
