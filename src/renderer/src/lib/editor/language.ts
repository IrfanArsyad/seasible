import { LanguageDescription } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { EditorState, Prec, type Extension } from '@codemirror/state'

/**
 * Kenali jenis file server dari nama, path, dan isinya, lalu muat pewarnaan sintaksnya.
 * Bahasa dimuat saat dibutuhkan, jadi tidak memberatkan pembukaan aplikasi.
 */

/** Akhiran yang tidak mengubah jenis file: `nginx.conf.bak` tetap Nginx. */
const WRAPPER = /(\.(bak|backup|old|orig|save|dist|example|sample|disabled|j2|dpkg-\w+)|~)$/i

/** File server yang tidak dikenali daftar bawaan CodeMirror. Diperiksa berurutan. */
const BY_PATH: [RegExp, string][] = [
  [/(^|\/)(Dockerfile|Containerfile)(\.[\w-]+)?$|\.dockerfile$/i, 'Dockerfile'],
  [
    /\/nginx\/(.*\.conf|(.*\/)?sites-(available|enabled)\/[^/]+|.*_params)$|(^|\/)Caddyfile$/i,
    'Nginx'
  ],
  [/(^|\/)\.env(\.[\w.-]+)?$|\.env$/i, 'Properties files'],
  [
    /\.(service|socket|timer|mount|path|target|slice|network|netdev|desktop|cnf|editorconfig)$/i,
    'Properties files'
  ],
  [/(^|\/)\.(gitconfig|npmrc|my\.cnf|editorconfig)$|\/php\.ini$/i, 'Properties files'],
  [/(^|\/)composer\.lock$/i, 'JSON'],
  [/(^|\/)\.(bashrc|bash_\w+|profile|zshrc|zprofile|zshenv)$|\.zsh$/i, 'Shell'],
  [/\/cron\.[^/]+\/|\/crontabs?(\/|$)|(^|\/)(Makefile|hosts|fstab)$/i, 'Shell']
]

const BY_SHEBANG: [RegExp, string][] = [
  [/python/, 'Python'],
  [/node|deno|bun/, 'JavaScript'],
  [/perl/, 'Perl'],
  [/ruby/, 'Ruby'],
  [/php/, 'PHP'],
  [/sh\b/, 'Shell']
]

const named = (name: string): LanguageDescription | null =>
  languages.find((l) => l.name === name) ?? null

export function detectLanguage(path: string, content = ''): LanguageDescription | null {
  let file = path
  while (WRAPPER.test(file)) file = file.replace(WRAPPER, '')
  const rule = BY_PATH.find(([pattern]) => pattern.test(file))
  if (rule) return named(rule[1])
  const base = file.split('/').pop() ?? file
  const known = LanguageDescription.matchFilename(languages, base)
  if (known) return known
  const shebang = /^#!.*/.exec(content)?.[0]
  const script = shebang && BY_SHEBANG.find(([pattern]) => pattern.test(shebang))
  if (script) return named(script[1])
  if (/\.(log|txt|csv|out|pem|crt|key|pub)$/i.test(base)) return null
  // Config tanpa jenis yang jelas: tebak dari bentuk isinya.
  const sample = content.slice(0, 20_000)
  if (/^\s*[\w-]+[^#\n;]*\{\s*$/m.test(sample) && /;\s*(#.*)?$/m.test(sample)) return named('Nginx')
  if (/^\s*\[[^\]\n]+\]\s*$/m.test(sample)) return named('Properties files')
  if (/\.(conf|cfg|config)$/i.test(base) || /^\s*#/m.test(sample)) return named('Shell')
  return null
}

/** Ctrl+/ tetap berguna di file yang bahasanya tidak menyebutkan tanda komentarnya. */
const hashComments = Prec.lowest(
  EditorState.languageData.of(() => [{ commentTokens: { line: '#' } }])
)

/** Muat pewarnaan untuk `language`; gagal memuat berarti teks polos. */
export async function loadLanguage(language: LanguageDescription | null): Promise<Extension> {
  try {
    return [language ? await language.load() : [], hashComments]
  } catch {
    return hashComments
  }
}

/** Satuan indentasi yang dipakai file ini: tab, atau sejumlah spasi. */
export function detectIndent(content: string, language?: string): string {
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
  return ' '.repeat(/^(YAML|JSON|JavaScript|TypeScript|HTML|CSS)$/.test(language ?? '') ? 2 : 4)
}
