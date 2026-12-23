import { marked } from 'marked'
import { localeTag } from '@shared/i18n'
import type { AiDocumentFormat } from '@shared/types'
import { getLocale, t } from '../app/locale'

/**
 * Nama file yang aman di Windows dan enak dibaca penerima: huruf kecil, tanpa karakter
 * terlarang, ekstensi sesuai format. Dipakai dari judul bila nama file tidak diberikan.
 */
export function documentFileName(
  title: string,
  filename: string | undefined,
  format: AiDocumentFormat
): string {
  const base = (filename || title || 'dokumen')
    .replace(/\.(md|markdown|pdf)$/i, '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 80)
  return `${base || 'dokumen'}.${format}`
}

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** Gaya cetak dokumen: bersih, hitam-putih, nyaman dibaca di HP maupun dicetak A4. */
const STYLE = `
  @page { size: A4; margin: 18mm 16mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', Inter, system-ui, sans-serif; color: #171717; font-size: 10.5pt;
    line-height: 1.6; margin: 0; }
  h1, h2, h3, h4 { line-height: 1.3; margin: 1.4em 0 0.5em; color: #0a0a0a; }
  h1 { font-size: 20pt; margin-top: 0; }
  h2 { font-size: 14pt; padding-bottom: 4px; border-bottom: 1px solid #e5e5e5; }
  h3 { font-size: 12pt; }
  p, ul, ol, table, pre, blockquote { margin: 0 0 0.8em; }
  ul, ol { padding-left: 1.4em; }
  li { margin: 0.15em 0; }
  a { color: #0a0a0a; }
  code { font-family: 'Cascadia Code', Consolas, Menlo, monospace; font-size: 9pt; background: #f5f5f5;
    border-radius: 4px; padding: 1px 4px; }
  pre { background: #f5f5f5; border: 1px solid #e5e5e5; border-radius: 6px; padding: 10px 12px;
    white-space: pre-wrap; word-break: break-word; }
  pre code { background: none; padding: 0; }
  table { border-collapse: collapse; width: 100%; font-size: 9.5pt; }
  th, td { border: 1px solid #e5e5e5; padding: 5px 8px; text-align: left; vertical-align: top; }
  th { background: #fafafa; font-weight: 600; }
  tr, pre, blockquote, img { page-break-inside: avoid; }
  blockquote { border-left: 3px solid #d4d4d4; padding-left: 12px; color: #525252; }
  hr { border: none; border-top: 1px solid #e5e5e5; margin: 1.5em 0; }
  img { max-width: 100%; }
  .meta { color: #737373; font-size: 8.5pt; margin: -0.3em 0 1.6em; }
`

/**
 * Halaman HTML lengkap untuk dicetak menjadi PDF. Isi Markdown dari asisten diperlakukan
 * sebagai data: Content-Security-Policy menolak skrip, form, dan muatan dari internet.
 * Judul ditambahkan di atas bila isi belum diawali judul.
 */
export function markdownToHtml(title: string, markdown: string, createdAt = new Date()): string {
  const body = marked.parse(markdown, { async: false, gfm: true, breaks: false })
  const locale = getLocale()
  const date = createdAt.toLocaleString(localeTag(locale), {
    dateStyle: 'long',
    timeStyle: 'short'
  })
  const meta = `<p class="meta">${escapeHtml(t('Dibuat dengan Seasible · {date}', { date }))}</p>`
  // Keterangan tanggal tepat di bawah judul: judul dari isi bila ada, selain itu dari `title`.
  const content = /^\s*#\s/.test(markdown)
    ? body.replace('</h1>', `</h1>\n${meta}`)
    : `<h1>${escapeHtml(title)}</h1>\n${meta}\n${body}`
  return `<!doctype html>
<html lang="${locale}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:">
<title>${escapeHtml(title)}</title><style>${STYLE}</style></head>
<body>${content}</body></html>`
}
