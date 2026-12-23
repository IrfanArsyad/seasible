import { StreamLanguage, type StringStream } from '@codemirror/language'

/**
 * Pewarnaan log dan teks biasa: waktu, tingkat pesan, alamat IP, URL, path, angka, dan teks
 * dalam kutip. Cocok untuk log aplikasi, syslog, Nginx, dan catatan tanpa format khusus.
 */
const TIME = [
  /^\d{4}[-/]\d\d[-/]\d\d(?:[T ]\d\d:\d\d(?::\d\d(?:[.,]\d+)?)?(?:Z|[+-]\d\d:?\d\d)?)?/,
  /^\d\d\/[A-Z][a-z]{2}\/\d{4}:\d\d:\d\d:\d\d(?: [+-]\d{4})?/,
  /^[A-Z][a-z]{2} [ \d]\d \d\d:\d\d:\d\d/,
  /^\d\d:\d\d:\d\d(?:[.,]\d+)?/
]

/** Token CodeMirror per tingkat: merah, jingga, hijau, abu-abu. */
const LEVEL: [RegExp, string][] = [
  [/^(emerg|emergency|alert|crit|critical|fatal|panic|error|err|severe|exception)$/i, 'deleted'],
  [/^(failed|failure|denied|refused|timeout)$/i, 'deleted'],
  [/^(warn|warning)$/i, 'changed'],
  [/^(info|notice|ok|success|started|accepted)$/i, 'inserted'],
  [/^(debug|trace|verbose)$/i, 'comment'],
  [/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/, 'keyword']
]

const levelOf = (word: string): string | null =>
  LEVEL.find(([pattern]) => pattern.test(word))?.[1] ?? null

function token(stream: StringStream, log: boolean): string | null {
  if (stream.eatSpace()) return null
  if (!log && stream.sol() && stream.match(/^#.*/)) return 'comment'
  if (TIME.some((pattern) => stream.match(pattern))) return 'meta'
  if (stream.match(/^[a-z][a-z\d+.-]{0,30}:\/\/[^\s"'<>)\]\\]+/i)) return 'url'
  if (stream.match(/^\d{1,3}(?:\.\d{1,3}){3}(?:[:/]\d+)?(?![\w.])/)) return 'number'
  // JSON di dalam log: `\"` bukan pembuka teks. Tanpa ini tiap kutip mencari penutupnya sampai
  // ujung baris, dan baris yang panjang membuat editor macet.
  if (stream.match(/^\\./)) return null
  if (stream.match(/^"(?:\\.|[^"\\])*"/)) return 'string'
  if (stream.match(/^~?(?:\/[\w.@%+-]+)+\/?/)) return 'url'
  if (stream.match(/^[\w.-]{1,200}(?=[=:](?!\/))/)) {
    const word = stream.current()
    // `production.ERROR:` milik Laravel: yang menentukan bagian terakhirnya.
    const level = log && levelOf(word.slice(word.lastIndexOf('.') + 1))
    return level || (/^\d+$/.test(word) ? 'number' : 'propertyName')
  }
  if (stream.match(/^-?\d+(?:\.\d+)?(?:%|ms|s|[KMGT]i?B?)?(?![\w-])/)) return 'number'
  if (stream.match(/^[\p{L}\d_-]+/u)) {
    return log ? levelOf(stream.current()) : null
  }
  stream.next()
  return null
}

export const logLanguage = StreamLanguage.define({ name: 'log', token: (s) => token(s, true) })
export const textLanguage = StreamLanguage.define({ name: 'text', token: (s) => token(s, false) })
