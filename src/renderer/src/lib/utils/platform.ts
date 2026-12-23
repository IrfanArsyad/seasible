export const isMac = /mac/i.test(navigator.platform)

/** Urutan penulisan di macOS: ⌥ ⇧ ⌘. */
const SYMBOLS = { Alt: '⌥', Shift: '⇧', Ctrl: '⌘' }
const MODIFIERS = /(?:(?:Ctrl|Shift|Alt)(?:[+ ]|$))+/g

/** `Ctrl+Shift+K` jadi `⇧⌘K`. Ctrl selalu dianggap ⌘; Control asli ditulis langsung `⌃`. */
export const macKeys = (text: string): string =>
  text.replace(MODIFIERS, (found) =>
    Object.entries(SYMBOLS)
      .filter(([name]) => found.includes(name))
      .map(([, symbol]) => symbol)
      .join('')
  )

/** Label tombol sesuai sistem. `mac` diisi bila pintasannya di macOS memang lain. */
export const keys = (text: string, mac = text): string => (isMac ? macKeys(mac) : text)
