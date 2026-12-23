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
  import { tags } from '@lezer/highlight'
  import { indentationMarkers } from '@replit/codemirror-indentation-markers'
  import { t } from '../../i18n/index.svelte'

  /**
   * Editor kode (CodeMirror 6): warna sintaks, garis bantu indentasi, lipat blok, cari
   * (Ctrl+F), dan Ctrl+S untuk menyimpan. Bawaannya YAML; bahasa lain lewat `language`. Fitur
   * khusus (saran, cek error, shortcut ala Sublime) masuk lewat `extensions`. `language`,
   * `indent`, `colors`, dan `extensions` dibaca sekali saat editor dipasang.
   */
  interface Props {
    value?: string
    readonly?: boolean
    placeholder?: string
    onsave?: () => void
    language?: Extension
    /** Satuan indentasi: tab atau beberapa spasi. */
    indent?: string
    /** Warna sintaks pengganti; bawaannya mengikuti tema aplikasi. */
    colors?: Extension
    extensions?: Extension[]
  }

  let {
    value = $bindable(''),
    readonly = false,
    placeholder,
    onsave,
    language = yaml(),
    indent = '  ',
    colors,
    extensions = []
  }: Props = $props()

  let host: HTMLDivElement | undefined = $state()
  let view: EditorView | null = null
  const readonlyMode = new Compartment()

  /** Warna dari variabel CSS di app.css, jadi ikut tema terang/gelap. */
  const appColors = HighlightStyle.define([
    {
      tag: [
        tags.definition(tags.propertyName),
        tags.propertyName,
        tags.definition(tags.variableName),
        tags.tagName
      ],
      color: 'var(--code-key)'
    },
    { tag: [tags.string, tags.special(tags.string), tags.quote], color: 'var(--code-string)' },
    { tag: tags.content, color: 'var(--code-value)' },
    {
      tag: [tags.number, tags.bool, tags.null, tags.atom, tags.attributeName, tags.self],
      color: 'var(--code-number)'
    },
    { tag: [tags.lineComment, tags.comment], color: 'var(--code-comment)', fontStyle: 'italic' },
    {
      tag: [tags.separator, tags.punctuation, tags.squareBracket, tags.brace, tags.operator],
      color: 'var(--code-punct)'
    },
    {
      tag: [tags.meta, tags.documentMeta, tags.labelName, tags.typeName, tags.keyword],
      color: 'var(--code-meta)'
    },
    {
      tag: [
        tags.className,
        tags.standard(tags.variableName),
        tags.function(tags.variableName),
        tags.function(tags.propertyName),
        tags.function(tags.definition(tags.variableName))
      ],
      color: 'var(--code-module)'
    },
    { tag: [tags.regexp, tags.escape, tags.url], color: 'var(--code-jinja)' },
    { tag: tags.heading, color: 'var(--code-task)', fontWeight: '600' },
    { tag: tags.strong, fontWeight: '600' },
    { tag: tags.emphasis, fontStyle: 'italic' }
  ])

  /** Teks bawaan CodeMirror (panel cari, lipatan) dalam bahasa antarmuka. */
  const phrases = (): Record<string, string> => ({
    Find: t('Cari'),
    Replace: t('Ganti dengan'),
    next: t('berikutnya'),
    previous: t('sebelumnya'),
    all: t('semua'),
    'match case': t('besar/kecil huruf'),
    regexp: 'regex',
    'by word': t('kata utuh'),
    replace: t('ganti'),
    'replace all': t('ganti semua'),
    close: t('Tutup'),
    'Go to line': t('Ke baris'),
    go: t('Buka'),
    'Fold line': t('Lipat blok'),
    'Unfold line': t('Buka lipatan'),
    unfold: t('Buka lipatan')
  })

  const theme = EditorView.theme({
    '&': {
      height: '100%',
      fontSize: 'var(--editor-font-size, 12.5px)',
      backgroundColor: 'transparent'
    },
    '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: 'var(--code-line-height, 1.65)' },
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
    '.cm-panels.cm-panels-bottom': { borderTop: '1px solid var(--color-border)' },
    '.cm-panel.cm-search, .cm-dialog': { padding: '6px 28px 6px 10px', fontSize: '12px' },
    '.cm-textfield, .cm-button': {
      fontSize: '12px',
      padding: '3px 8px',
      border: '1px solid var(--color-input)',
      borderRadius: '6px',
      color: 'var(--color-zinc-100)',
      backgroundImage: 'none',
      backgroundColor: 'var(--code-bg)'
    },
    '.cm-textfield': { width: '16rem' },
    '.cm-textfield:focus': { outline: 'none', borderColor: 'var(--color-zinc-400)' },
    '.cm-button:hover': { backgroundColor: 'var(--color-muted)' },
    '.cm-searchMatch': {
      backgroundColor: 'rgb(250 204 21 / 0.25) !important',
      outline: '1px solid rgb(250 204 21 / 0.5)'
    },
    '.cm-searchMatch-selected': { backgroundColor: 'rgb(250 204 21 / 0.5) !important' },
    '.cm-selectionMatch': { backgroundColor: 'var(--code-guide-active)' },
    '.cm-diagnostic': { fontFamily: 'var(--font-sans)', fontSize: '12px' },
    '.cm-placeholder': { color: 'var(--color-zinc-500)' }
  })

  onMount(() => {
    if (!host) return
    const element = host
    // Esc yang sudah dipakai editor (tutup panel cari, satu kursor) tidak ikut menutup dialog.
    const keepEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && event.defaultPrevented) event.stopPropagation()
    }
    element.addEventListener('keydown', keepEscape)
    view = new EditorView({
      parent: element,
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
          indentUnit.of(indent),
          EditorState.tabSize.of(indent === '\t' ? 4 : indent.length),
          EditorState.phrases.of(phrases()),
          language,
          colors ?? syntaxHighlighting(appColors),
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
      element.removeEventListener('keydown', keepEscape)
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
