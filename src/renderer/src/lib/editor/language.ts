import { LanguageDescription } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { EditorState, Prec, type Extension } from '@codemirror/state'
import { logLanguage, textLanguage } from './log'
import { detectDelimiter, looksLikeTsv, tableView } from './table'
import { templateSyntax } from './templates'

/**
 * Kenali format file server dari nama, path, dan isinya, lalu muat tampilan yang sesuai: warna
 * sintaks, kolom tabel, atau log. Bahasa dimuat saat dibutuhkan, jadi tidak memberatkan
 * pembukaan aplikasi.
 */
export interface FileFormat {
  /** Nama untuk baris status, atau null untuk teks polos. */
  name: string | null
  /** Satuan indentasi yang wajib dipakai format ini, mis. tab untuk TSV. */
  indent?: string
  load: () => Promise<Extension>
}

/** Akhiran yang tidak mengubah jenis file: `nginx.conf.bak` tetap Nginx. */
const WRAPPER =
  /(\.(bak|backup|old|orig|save|dist|example|sample|disabled|j2|tpl|tmpl|template|dpkg-\w+)|~)$/i

/** File yang tidak dikenali daftar bawaan CodeMirror. Diperiksa berurutan. */
const BY_PATH: [RegExp, string][] = [
  [/(^|\/)(Dockerfile|Containerfile)(\.[\w-]+)?$|\.dockerfile$/i, 'Dockerfile'],
  [/\/nginx\/(.*\.conf|(.*\/)?sites-(available|enabled)\/[^/]+|.*_params)$/i, 'Nginx'],
  [/(^|\/)Caddyfile$/i, 'Caddyfile'],
  [/\.(tf|tfvars|hcl)$/i, 'Terraform'],
  [/(^|\/)\.env(\.[\w.-]+)?$|\.env$/i, 'INI'],
  [
    /\.(service|socket|timer|mount|path|target|slice|network|netdev|desktop|cnf|editorconfig)$/i,
    'INI'
  ],
  [/(^|\/)\.(gitconfig|npmrc|my\.cnf|editorconfig)$|\/php\.ini$/i, 'INI'],
  [/(^|\/)(composer|Pipfile|flake)\.lock$/i, 'JSON'],
  [/(^|\/)(Cargo|poetry|uv)\.lock$/i, 'TOML'],
  [/\.(jsonc|json5)$/i, 'JavaScript'],
  [/\.(edge|ejs|eta|hbs|handlebars|mustache|svelte|astro|cshtml|jsp)$/i, 'HTML'],
  [/\.(twig|njk|nunjucks)$/i, 'Jinja'],
  [/\.mdx$/i, 'Markdown'],
  [/(^|\/)\.(bashrc|bash_\w+|profile|zshrc|zprofile|zshenv)$|\.zsh$/i, 'Shell'],
  [/(^|\/)\.(git|docker|npm|prettier|eslint)ignore$|(^|\/)\.gitattributes$/i, 'Shell'],
  [/\/cron\.[^/]+\/|\/crontabs?(\/|$)|(^|\/)(Makefile|hosts|fstab)$/i, 'Shell']
]
const TABLE = /\.(tsv|tab|csv|psv)$/i
const LOG = /\.(log|err|out)([.-]\d[\w.-]*)?$|^\/var\/log\//i
const TEXT = /\.(txt|pem|crt|key|pub|asc)$/i
const TEMPLATE = /\.(edge|blade\.php|ejs|eta|hbs|handlebars|mustache|j2|tpl|tmpl|template)$/i

const BY_SHEBANG: [RegExp, string][] = [
  [/python/, 'Python'],
  [/node|deno|bun/, 'JavaScript'],
  [/perl/, 'Perl'],
  [/ruby/, 'Ruby'],
  [/php/, 'PHP'],
  [/sh\b/, 'Shell']
]

/** Nama di daftar CodeMirror yang diberi sebutan lebih dikenal. */
const LABEL: Record<string, string> = { 'Properties files': 'INI' }

/**
 * Bahasa yang belum ada di CodeMirror, dan bahasa yang dipakai untuk mewarnainya. Bukan Nginx
 * walau mirip: tanpa titik koma, indentasinya selalu maju satu tingkat.
 */
const ALIAS: Record<string, string> = { Caddyfile: 'Shell', Terraform: 'Shell' }

/** Ctrl+/ tetap berguna di file yang bahasanya tidak menyebutkan tanda komentarnya. */
const hashComments = Prec.lowest(
  EditorState.languageData.of(() => [{ commentTokens: { line: '#' } }])
)

/** Kenali nama bahasa dari nama file lalu dari isinya; null bila tidak ada yang cocok. */
function detectName(file: string, content: string): string | null {
  const rule = BY_PATH.find(([pattern]) => pattern.test(file))
  if (rule) return rule[1]
  const base = file.split('/').pop() ?? file
  const known = LanguageDescription.matchFilename(languages, base)
  if (known) return LABEL[known.name] ?? known.name
  const shebang = /^#!.*/.exec(content)?.[0]
  const script = shebang && BY_SHEBANG.find(([pattern]) => pattern.test(shebang))
  if (script) return script[1]
  if (TEXT.test(base)) return null
  // Tanpa jenis yang jelas: tebak dari bentuk isinya.
  const sample = content.slice(0, 20_000)
  if (/^\s*<\?php/.test(sample)) return 'PHP'
  if (/^\s*<\?xml/.test(sample)) return 'XML'
  if (/^\s*<(!doctype html|html|head|body|div|template)\b/i.test(sample)) return 'HTML'
  if (/^\s*<\/(html|head|body|div|table|ul|form|script|style)>/im.test(sample)) return 'HTML'
  if (/^\s*[{[]/.test(sample) && /"[^"\n]*"\s*:/.test(sample)) return 'JSON'
  if (/^\s*[\w-]+[^#\n;]*\{\s*$/m.test(sample) && /;\s*(#.*)?$/m.test(sample)) return 'Nginx'
  if (/^\s*\[[^\]\n]+\]\s*$/m.test(sample)) return 'INI'
  if (/\.(conf|cfg|config)$/i.test(base) || /^\s*#/m.test(sample)) return 'Shell'
  return null
}

export function detectFormat(path: string, content = ''): FileFormat {
  let file = path
  while (WRAPPER.test(file)) file = file.replace(WRAPPER, '')
  if (TABLE.test(file)) {
    const delimiter = /\.(tsv|tab)$/i.test(file) ? '\t' : detectDelimiter(content)
    return table(delimiter, /\.(\w+)$/.exec(file)![1].toUpperCase())
  }
  if (LOG.test(file)) return { name: 'Log', load: async () => [logLanguage, hashComments] }
  const name = detectName(file, content)
  if (!name) {
    if (looksLikeTsv(content)) return table('\t', 'TSV')
    return { name: null, load: async () => [textLanguage, hashComments] }
  }
  const wanted = ALIAS[name] ?? name
  const language = languages.find((l) => (LABEL[l.name] ?? l.name) === wanted)
  const extras = [hashComments, TEMPLATE.test(path) ? templateSyntax : []]
  return {
    name,
    load: async () => {
      try {
        return [language ? await language.load() : [], extras]
      } catch {
        // Gagal memuat bahasa berarti tanpa warna; filenya tetap bisa disunting.
        return extras
      }
    }
  }
}

const table = (delimiter: string, name: string): FileFormat => ({
  name,
  indent: '\t',
  load: async () => [tableView(delimiter), hashComments]
})

/** Satuan indentasi yang dipakai file ini: tab, atau sejumlah spasi. */
export function detectIndent(content: string, language?: string | null): string {
  let tabs = 0
  let previous = 0
  const steps = new Map<number, number>()
  for (const line of content.split('\n', 3000)) {
    if (!line.trim()) continue
    if (line.startsWith('\t')) {
      tabs++
      continue
    }
    const width = line.length - line.trimStart().length
    const step = width - previous
    // Satu spasi biasanya lanjutan komentar blok ` *`, bukan indentasi.
    if (step > 1 && step <= 8) steps.set(step, (steps.get(step) ?? 0) + 1)
    previous = width
  }
  const [best] = [...steps].sort((a, b) => b[1] - a[1] || a[0] - b[0])
  if (tabs > (best?.[1] ?? 0)) return '\t'
  if (best) return ' '.repeat(best[0])
  return ' '.repeat(
    /^(YAML|JSON|JavaScript|TypeScript|HTML|CSS|Terraform)$/.test(language ?? '') ? 2 : 4
  )
}
