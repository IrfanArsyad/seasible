<script lang="ts">
  import { onMount } from 'svelte'
  import {
    autocompletion,
    closeBrackets,
    closeBracketsKeymap,
    completionKeymap
  } from '@codemirror/autocomplete'
  import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
  import { yaml } from '@codemirror/lang-yaml'
  import {
    bracketMatching,
    foldGutter,
    foldKeymap,
    HighlightStyle,
    indentOnInput,
    indentUnit,
    syntaxHighlighting
  } from '@codemirror/language'
  import { lintGutter, lintKeymap } from '@codemirror/lint'
  import { highlightSelectionMatches, searchKeymap } from '@codemirror/search'
  import { Compartment, EditorState, type Extension } from '@codemirror/state'
  import {
    drawSelection,
    EditorView,
    highlightActiveLine,
    highlightActiveLineGutter,
    keymap,
    lineNumbers,
    placeholder as placeholderExt
  } from '@codemirror/view'
  import { tags as t } from '@lezer/highlight'
  import { indentationMarkers } from '@replit/codemirror-indentation-markers'

  /**
   * Editor kode (CodeMirror 6) untuk YAML: warna sintaks, garis bantu indentasi, lipat blok,
   * cari (Ctrl+F), dan Ctrl+S untuk menyimpan. Fitur khusus domain (saran, cek error) masuk
   * lewat `extensions`.
   */
  interface Props {
    value?: string
    readonly?: boolean
    placeholder?: string
    onsave?: () => void
    extensions?: Extension[]
  }

  let {
    value = $bindable(''),
    readonly = false,
    placeholder,
    onsave,
    extensions = []
  }: Props = $props()

  let host: HTMLDivElement | undefined = $state()
  let view: EditorView | null = null
  const readonlyMode = new Compartment()

  /** Warna dari variabel CSS di app.css, jadi ikut tema terang/gelap. */
  const highlight = HighlightStyle.define([
    { tag: [t.definition(t.propertyName), t.propertyName], color: 'var(--code-key)' },
    { tag: [t.string, t.special(t.string)], color: 'var(--code-string)' },
    { tag: t.content, color: 'var(--code-value)' },
    { tag: [t.number, t.bool, t.null, t.atom], color: 'var(--code-number)' },
    { tag: [t.lineComment, t.comment], color: 'var(--code-comment)', fontStyle: 'italic' },
    { tag: [t.separator, t.punctuation, t.squareBracket, t.brace], color: 'var(--code-punct)' },
    { tag: [t.meta, t.documentMeta, t.labelName, t.typeName], color: 'var(--code-meta)' }
  ])

  const theme = EditorView.theme({
    '&': { height: '100%', fontSize: '12.5px', backgroundColor: 'transparent' },
    '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.65' },
    '.cm-content': { padding: '10px 0', caretColor: 'var(--color-zinc-50)' },
    '.cm-gutters': {
      backgroundColor: 'var(--color-card)',
      color: 'var(--color-zinc-600)',
      borderRight: '1px solid var(--color-border)'
    },
    '.cm-lineNumbers .cm-gutterElement': { padding: '0 10px 0 14px' },
    '.cm-activeLine': { backgroundColor: 'var(--code-active-line)' },
    '.cm-activeLineGutter': {
      backgroundColor: 'var(--code-active-line)',
      color: 'var(--color-zinc-300)'
    },
    '.cm-cursor': { borderLeftColor: 'var(--color-zinc-50)' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': {
      backgroundColor: 'var(--code-selection) !important'
    },
    '.cm-foldGutter .cm-gutterElement': { color: 'var(--color-zinc-500)', padding: '0 4px' },
    '.cm-foldPlaceholder': {
      backgroundColor: 'var(--color-muted)',
      border: '1px solid var(--color-border)',
      color: 'var(--color-zinc-400)'
    },
    '.cm-tooltip': {
      backgroundColor: 'var(--color-popover)',
      border: '1px solid var(--color-border)',
      borderRadius: '8px',
      boxShadow: 'var(--shadow-popover)',
      overflow: 'hidden'
    },
    '.cm-tooltip-autocomplete > ul': { fontFamily: 'var(--font-mono)', maxHeight: '16rem' },
    '.cm-tooltip-autocomplete > ul > li': { padding: '3px 10px !important' },
    '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
      backgroundColor: 'var(--code-selection)',
      color: 'var(--color-zinc-50)'
    },
    '.cm-completionDetail': {
      color: 'var(--color-zinc-500)',
      fontStyle: 'normal',
      marginLeft: '12px'
    },
    '.cm-completionInfo': {
      padding: '8px 10px',
      maxWidth: '22rem',
      fontFamily: 'var(--font-sans)'
    },
    '.cm-panels': { backgroundColor: 'var(--color-card)', color: 'var(--color-zinc-200)' },
    '.cm-panel input, .cm-panel button': { fontSize: '12px' },
    '.cm-diagnostic': { fontFamily: 'var(--font-sans)', fontSize: '12px' },
    '.cm-placeholder': { color: 'var(--color-zinc-500)' }
  })

  onMount(() => {
    if (!host) return
    view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          foldGutter(),
          lintGutter(),
          history(),
          drawSelection(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          autocompletion({ icons: false }),
          highlightActiveLine(),
          highlightSelectionMatches(),
          indentUnit.of('  '),
          EditorState.tabSize.of(2),
          yaml(),
          syntaxHighlighting(highlight),
          indentationMarkers({
            hideFirstIndent: false,
            markerType: 'codeOnly',
            thickness: 1,
            colors: {
              light: 'var(--code-guide)',
              dark: 'var(--code-guide)',
              activeLight: 'var(--code-guide-active)',
              activeDark: 'var(--code-guide-active)'
            }
          }),
          theme,
          placeholder ? placeholderExt(placeholder) : [],
          readonlyMode.of(EditorState.readOnly.of(readonly)),
          keymap.of([
            {
              key: 'Mod-s',
              preventDefault: true,
              run: () => {
                onsave?.()
                return true
              }
            },
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...searchKeymap,
            ...historyKeymap,
            ...foldKeymap,
            ...completionKeymap,
            ...lintKeymap,
            indentWithTab
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) value = update.state.doc.toString()
          }),
          ...extensions
        ]
      })
    })
    return () => {
      view?.destroy()
      view = null
    }
  })

  // Isi diganti dari luar (mis. pindah file): perbarui editor tanpa memutus riwayat ketikan.
  $effect(() => {
    const next = value
    if (view && next !== view.state.doc.toString()) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next } })
    }
  })

  $effect(() => {
    const ro = readonly
    view?.dispatch({ effects: readonlyMode.reconfigure(EditorState.readOnly.of(ro)) })
  })

  /**
   * Sisipkan potongan kode di bawah baris kursor, mengikuti indentasi baris itu. Dipakai
   * panel panduan.
   */
  export function insertBlock(text: string): void {
    if (!view) return
    const state = view.state
    const line = state.doc.lineAt(state.selection.main.head)
    const indent = /^\s*/.exec(line.text)?.[0] ?? ''
    const body = text
      .replace(/\n$/, '')
      .split('\n')
      .map((l) => (l ? indent + l : l))
      .join('\n')
    const empty = line.text.trim() === ''
    const from = empty ? line.from : line.to
    const insert = empty ? body : `\n${body}`
    view.dispatch({
      changes: { from, to: empty ? line.to : line.to, insert },
      selection: { anchor: from + insert.length },
      scrollIntoView: true
    })
    view.focus()
  }

  export function focus(): void {
    view?.focus()
  }
</script>

<div
  bind:this={host}
  class="h-full min-h-0 overflow-hidden rounded-md border border-border bg-[var(--code-bg)]"
></div>
