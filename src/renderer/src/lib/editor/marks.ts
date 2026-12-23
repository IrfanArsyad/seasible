import { syntaxTree } from '@codemirror/language'
import { Prec, type Extension, type Range } from '@codemirror/state'
import {
  Decoration,
  ViewPlugin,
  type DecorationSet,
  type EditorView,
  type ViewUpdate
} from '@codemirror/view'

/**
 * Tempelkan penanda pada bagian yang terlihat saja, dihitung ulang saat isi, posisi gulir, atau
 * pohon sintaks berubah. Prioritas tertinggi supaya warnanya menang atas pewarnaan bahasa.
 */
export function visibleMarks(build: (view: EditorView) => Range<Decoration>[]): Extension {
  const compute = (view: EditorView): DecorationSet => Decoration.set(build(view), true)
  return Prec.highest(
    ViewPlugin.fromClass(
      class {
        decorations: DecorationSet
        constructor(view: EditorView) {
          this.decorations = compute(view)
        }
        update(update: ViewUpdate): void {
          if (
            update.docChanged ||
            update.viewportChanged ||
            syntaxTree(update.startState) !== syntaxTree(update.state)
          )
            this.decorations = compute(update.view)
        }
      },
      { decorations: (plugin) => plugin.decorations }
    )
  )
}
