import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import type { AiUsage } from '@shared/types'
import { forgetShellPath, unixCliDirs } from './cli-path'
import { EXTENSION, type ImageRef } from './images'

/**
 * Menjalankan Claude Code CLI dan Codex CLI sebagai subprocess. Keduanya memakai login
 * pengguna di komputer ini (langganan Claude / akun ChatGPT), bukan API key.
 * Tool bawaan CLI dimatikan; tool Seasible dijalankan oleh aplikasi sendiri.
 */

export type CliKind = 'claude' | 'codex'

const WIN = process.platform === 'win32'

/** Lokasi umum di luar PATH: aplikasi GUI kadang tidak mewarisi PATH terminal. */
function windowsCliDirs(kind: CliKind): string[] {
  const home = homedir()
  return [
    ...(process.env.PATH ?? '').split(delimiter).filter(Boolean),
    join(home, '.local', 'bin'),
    join(process.env.APPDATA ?? join(home, 'AppData', 'Roaming'), 'npm'),
    join(process.env.LOCALAPPDATA ?? join(home, 'AppData', 'Local'), 'Programs', kind)
  ]
}

/** CLI yang ditemukan beserta env untuk menjalankannya. */
interface Cli {
  kind: CliKind
  path: string
  env: NodeJS.ProcessEnv
}

async function findCli(kind: CliKind): Promise<Cli | null> {
  const names = WIN ? [`${kind}.exe`, `${kind}.cmd`] : [kind]
  const dirs = WIN ? windowsCliDirs(kind) : await unixCliDirs()
  const path = dirs
    .flatMap((dir) => names.map((name) => join(dir, name)))
    .find((candidate) => existsSync(candidate))
  if (!path) {
    if (!WIN) forgetShellPath()
    return null
  }
  const env = cliEnv(kind)
  // Versi npm adalah skrip `env node`: node harus ada di PATH, utamakan yang sefolder dengan CLI.
  if (!WIN) env.PATH = [...new Set([dirname(path), ...dirs])].join(delimiter)
  return { kind, path, env }
}

export const INSTALL_HINT: Record<CliKind, string> = {
  claude: WIN
    ? 'irm https://claude.ai/install.ps1 | iex'
    : 'curl -fsSL https://claude.ai/install.sh | bash',
  // Perintah resmi OpenAI untuk macOS/Linux; tidak butuh Node.
  codex: WIN
    ? 'npm install -g @openai/codex'
    : 'curl -fsSL https://chatgpt.com/codex/install.sh | sh'
}

export const LOGIN_HINT: Record<CliKind, string> = {
  claude: 'claude auth login',
  codex: 'codex login'
}

export const CLI_LABEL: Record<CliKind, string> = { claude: 'Claude Code', codex: 'Codex' }

/** Env tanpa API key supaya CLI memakai login langganan, bukan tagihan API. */
function cliEnv(kind: CliKind): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, NO_COLOR: '1' }
  if (kind === 'claude') {
    delete env.ANTHROPIC_API_KEY
    delete env.ANTHROPIC_AUTH_TOKEN
    delete env.CLAUDECODE
    delete env.CLAUDE_CODE_ENTRYPOINT
  }
  return env
}

/** `.cmd` di Windows harus lewat cmd.exe; argumen di sini hanya flag dan nilai yang sudah divalidasi. */
function start({ path, env }: Cli, args: string[], cwd: string): ChildProcess {
  if (WIN && path.toLowerCase().endsWith('.cmd')) {
    const line = [path, ...args].map((a) => (/[\s"&|<>^]/.test(a) ? `"${a}"` : a)).join(' ')
    return spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${line}"`], {
      cwd,
      env,
      windowsHide: true,
      windowsVerbatimArguments: true
    })
  }
  return spawn(path, args, { cwd, env, windowsHide: true })
}

function kill(child: ChildProcess): void {
  if (child.exitCode !== null || !child.pid) return
  if (WIN) {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true })
  } else {
    child.kill('SIGTERM')
  }
}

interface RunResult {
  code: number | null
  stdout: string
  stderr: string
}

/** Jalankan CLI, kirim prompt lewat stdin, dan baca stdout per baris. */
function run(
  cli: Cli,
  args: string[],
  options: {
    cwd: string
    stdin?: string
    signal?: AbortSignal
    onLine?: (line: string) => void
    timeoutMs?: number
  }
): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    let child: ChildProcess
    try {
      child = start(cli, args, options.cwd)
    } catch (error) {
      reject(error)
      return
    }
    let stdout = ''
    let stderr = ''
    let buffer = ''
    const abort = (): void => kill(child)
    options.signal?.addEventListener('abort', abort, { once: true })
    // Bisa saja sudah dibatalkan selagi CLI dicari.
    if (options.signal?.aborted) abort()
    const timer = options.timeoutMs ? setTimeout(abort, options.timeoutMs) : undefined

    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string) => {
      stdout += chunk
      if (!options.onLine) return
      buffer += chunk
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) if (line.trim()) options.onLine(line.trim())
    })
    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', (chunk: string) => {
      stderr = (stderr + chunk).slice(-8_000)
    })
    child.on('error', (error) => {
      clearTimeout(timer)
      options.signal?.removeEventListener('abort', abort)
      reject(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      options.signal?.removeEventListener('abort', abort)
      if (buffer.trim()) options.onLine?.(buffer.trim())
      resolve({ code, stdout, stderr })
    })
    child.stdin?.on('error', () => undefined)
    child.stdin?.end(options.stdin ?? '')
  })
}

/** Folder kerja kosong supaya CLI tidak membaca proyek atau CLAUDE.md di folder lain. */
async function workDir(): Promise<string> {
  const base = join(tmpdir(), 'seasible-ai')
  await mkdir(base, { recursive: true })
  return mkdtemp(join(base, 'run-'))
}

/**
 * Folder kerja tetap untuk sesi Claude Code: sesi disimpan per folder, jadi `--resume` harus
 * dijalankan dari folder yang sama. Folder ini tetap kosong (prompt sistem ditulis di luar).
 */
async function sessionDir(): Promise<string> {
  const dir = join(tmpdir(), 'seasible-ai', 'sessions')
  await mkdir(dir, { recursive: true })
  if (!sessionsPruned) {
    sessionsPruned = true
    void pruneSessions()
  }
  return dir
}

let sessionsPruned = false
const SESSION_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000

/** Hapus catatan sesi Claude Code milik Seasible yang sudah lama tidak dipakai. */
async function pruneSessions(): Promise<void> {
  try {
    const projects = join(homedir(), '.claude', 'projects')
    for (const name of await readdir(projects)) {
      if (!/seasible-ai-sessions$/i.test(name)) continue
      const dir = join(projects, name)
      for (const file of await readdir(dir)) {
        if (!file.endsWith('.jsonl')) continue
        const info = await stat(join(dir, file))
        if (Date.now() - info.mtimeMs > SESSION_MAX_AGE_MS)
          await rm(join(dir, file), { force: true })
      }
    }
  } catch {
    // Folder belum ada atau tidak terbaca: tidak apa-apa.
  }
}

/** Sesi CLI yang diminta dilanjutkan sudah tidak ada (dihapus atau kedaluwarsa). */
export class SessionLostError extends Error {}

function explainFailure(kind: CliKind, text: string): string {
  const lower = text.toLowerCase()
  if (/not logged in|login|log in|authenticat|unauthorized|401|credential/.test(lower)) {
    return `${CLI_LABEL[kind]} belum login. Jalankan "${LOGIN_HINT[kind]}" di terminal, lalu coba lagi.`
  }
  if (/rate.?limit|usage limit|429|quota/.test(lower)) {
    return `Batas pemakaian ${CLI_LABEL[kind]} sedang habis. Tunggu sampai batasnya reset atau ganti provider di Settings.`
  }
  const tail = text.trim().split('\n').slice(-4).join(' ').slice(0, 400)
  return `${CLI_LABEL[kind]} gagal: ${tail || 'tanpa pesan kesalahan.'}`
}

export interface CliCompletion {
  system: string
  prompt: string
  /** Gambar yang dilampirkan, sesuai nomornya di transkrip. */
  images?: ImageRef[]
  model: string
  signal: AbortSignal
  onText: (text: string) => void
  /** Pemakaian token yang dilaporkan CLI di akhir jawaban. */
  onUsage?: (usage: Omit<AiUsage, 'provider'>) => void
  /**
   * Sesi Claude Code: `resume` melanjutkan sesi `id` (prompt hanya berisi bagian baru), selain
   * itu sesi baru dibuat dengan id ini. Tanpa sesi, tidak ada yang disimpan.
   */
  session?: { id: string; resume: boolean; costSoFar?: number }
  /** Biaya kumulatif sesi menurut CLI (untuk dikurangkan pada panggilan berikutnya). */
  onSessionCost?: (costUsd: number) => void
}

const count = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0

/* ---------- Claude Code ---------- */

interface ClaudeLine {
  type?: string
  subtype?: string
  is_error?: boolean
  result?: string
  error?: string
  event?: { type?: string; delta?: { type?: string; text?: string } }
  message?: { content?: { type?: string; text?: string }[] }
  model?: string
  total_cost_usd?: number
  usage?: {
    input_tokens?: number
    output_tokens?: number
    cache_read_input_tokens?: number
    cache_creation_input_tokens?: number
  }
  modelUsage?: Record<string, { contextWindow?: number }>
}

/** Satu jawaban dari Claude Code (`claude -p`), teks dialirkan lewat `onText`. */
export async function completeWithClaude(input: CliCompletion): Promise<string> {
  const cli = await findCli('claude')
  if (!cli) {
    throw new Error(
      `Claude Code belum terpasang. Pasang dengan "${INSTALL_HINT.claude}", lalu jalankan "${LOGIN_HINT.claude}".`
    )
  }
  const session = input.session
  // Prompt sistem ditulis di folder sementara; folder sesi tetap kosong.
  const scratch = await workDir()
  const cwd = session ? await sessionDir() : scratch
  try {
    const systemFile = join(scratch, 'system.md')
    await writeFile(systemFile, input.system, 'utf8')
    const args = [
      '-p',
      '--output-format',
      'stream-json',
      '--verbose',
      '--include-partial-messages',
      '--tools',
      '',
      '--strict-mcp-config',
      ...(session
        ? session.resume
          ? ['--resume', session.id]
          : ['--session-id', session.id]
        : ['--no-session-persistence']),
      '--system-prompt-file',
      systemFile,
      ...(input.model ? ['--model', input.model] : [])
    ]
    // Gambar hanya bisa dikirim lewat input stream-json: satu pesan pengguna berisi teks dan gambar.
    const images = input.images ?? []
    if (images.length) args.push('--input-format', 'stream-json')
    const stdin = images.length
      ? `${JSON.stringify({
          type: 'user',
          message: {
            role: 'user',
            content: [
              { type: 'text', text: input.prompt },
              ...images.flatMap((ref) => [
                { type: 'text', text: `Gambar #${ref.n}:` },
                {
                  type: 'image',
                  source: { type: 'base64', media_type: ref.image.mediaType, data: ref.image.data }
                }
              ])
            ]
          }
        })}\n`
      : input.prompt
    let streamed = ''
    let final = ''
    let failure = ''
    let model = input.model
    const result = await run(cli, args, {
      cwd,
      stdin,
      signal: input.signal,
      onLine: (line) => {
        let data: ClaudeLine
        try {
          data = JSON.parse(line) as ClaudeLine
        } catch {
          return
        }
        if (data.type === 'stream_event' && data.event?.type === 'content_block_delta') {
          const text = data.event.delta?.type === 'text_delta' ? data.event.delta.text : ''
          if (text) {
            streamed += text
            input.onText(text)
          }
        } else if (data.type === 'system' && data.subtype === 'init' && data.model) {
          model = data.model
        } else if (data.type === 'result') {
          if (session) input.onSessionCost?.(count(data.total_cost_usd))
          if (data.is_error) failure = data.result || data.error || data.subtype || 'error'
          else final = data.result ?? ''
          if (data.usage) {
            const u = data.usage
            const cached = count(u.cache_read_input_tokens)
            input.onUsage?.({
              model,
              inputTokens: count(u.input_tokens) + count(u.cache_creation_input_tokens) + cached,
              outputTokens: count(u.output_tokens),
              cachedTokens: cached,
              // Saat sesi dilanjutkan, CLI melaporkan biaya kumulatif sesi: ambil selisihnya.
              costUsd:
                Math.max(
                  0,
                  count(data.total_cost_usd) - (session?.resume ? (session.costSoFar ?? 0) : 0)
                ) || undefined,
              contextWindow: count(data.modelUsage?.[model]?.contextWindow) || undefined
            })
          }
        }
      }
    })
    if (input.signal.aborted) throw new Error('Dibatalkan.')
    const problem =
      failure || (result.code !== 0 && !streamed && !final ? result.stderr || result.stdout : '')
    if (problem && session?.resume && /no conversation found|session.*not found/i.test(problem))
      throw new SessionLostError(problem)
    if (failure) throw new Error(explainFailure('claude', failure))
    if (problem) throw new Error(explainFailure('claude', problem))
    // Bila stream parsial tidak tersedia, pakai hasil akhir dan alirkan sekaligus.
    if (!streamed && final) input.onText(final)
    return streamed || final
  } finally {
    await rm(scratch, { recursive: true, force: true }).catch(() => undefined)
  }
}

/* ---------- Codex ---------- */

interface CodexLine {
  type?: string
  message?: string
  error?: { message?: string }
  item?: { type?: string; text?: string }
  msg?: { type?: string; message?: string; delta?: string }
  usage?: { input_tokens?: number; cached_input_tokens?: number; output_tokens?: number }
}

/** Satu jawaban dari Codex (`codex exec`). Codex tidak punya flag system prompt, jadi digabung. */
export async function completeWithCodex(input: CliCompletion): Promise<string> {
  const cli = await findCli('codex')
  if (!cli) {
    throw new Error(
      `Codex belum terpasang. Pasang dengan "${INSTALL_HINT.codex}", lalu jalankan "${LOGIN_HINT.codex}" dan pilih Sign in with ChatGPT.`
    )
  }
  const cwd = await workDir()
  try {
    const lastFile = join(cwd, 'last.txt')
    // Codex menerima gambar sebagai file (-i); urutannya sama dengan nomor gambar.
    const images = input.images ?? []
    const imageArgs: string[] = []
    for (const ref of images) {
      const file = join(cwd, `gambar-${ref.n}.${EXTENSION[ref.image.mediaType]}`)
      await writeFile(file, Buffer.from(ref.image.data, 'base64'))
      imageArgs.push('-i', file)
    }
    const args = [
      'exec',
      '--json',
      '--skip-git-repo-check',
      '--sandbox',
      'read-only',
      '--color',
      'never',
      '--output-last-message',
      lastFile,
      ...(input.model ? ['--model', input.model] : []),
      ...imageArgs,
      // `--` supaya `-` (prompt dari stdin) tidak terbaca sebagai file gambar berikutnya.
      ...(imageArgs.length ? ['--'] : []),
      '-'
    ]
    const imageNote = images.length
      ? `\n\nGambar terlampir berurutan: ${images.map((ref) => `gambar #${ref.n}`).join(', ')}.`
      : ''
    const prompt = `<instruksi_sistem>\n${input.system}\nJangan memakai shell atau tool bawaan Codex; pakai hanya tools Seasible.\n</instruksi_sistem>\n\n${input.prompt}${imageNote}`
    let text = ''
    let failure = ''
    const result = await run(cli, args, {
      cwd,
      stdin: prompt,
      signal: input.signal,
      onLine: (line) => {
        let data: CodexLine
        try {
          data = JSON.parse(line) as CodexLine
        } catch {
          return
        }
        // Format baru: item.completed berisi agent_message.
        if (
          data.type === 'item.completed' &&
          data.item?.type === 'agent_message' &&
          data.item.text
        ) {
          const chunk = (text ? '\n\n' : '') + data.item.text
          text += chunk
          input.onText(chunk)
        } else if (data.type === 'turn.completed' && data.usage) {
          input.onUsage?.({
            model: input.model || undefined,
            inputTokens: count(data.usage.input_tokens),
            outputTokens: count(data.usage.output_tokens),
            cachedTokens: count(data.usage.cached_input_tokens)
          })
        } else if (data.type === 'turn.failed' || data.type === 'error') {
          failure = data.error?.message || data.message || 'error'
        } else if (data.msg?.type === 'agent_message_delta' && data.msg.delta) {
          // Format lama: pesan mengalir per potongan.
          text += data.msg.delta
          input.onText(data.msg.delta)
        } else if (data.msg?.type === 'agent_message' && data.msg.message && !text) {
          text = data.msg.message
          input.onText(text)
        } else if (data.msg?.type === 'error') {
          failure = data.msg.message || 'error'
        }
      }
    })
    if (input.signal.aborted) throw new Error('Dibatalkan.')
    if (!text) text = (await readFile(lastFile, 'utf8').catch(() => '')).trim()
    if (!text && (failure || result.code !== 0)) {
      throw new Error(explainFailure('codex', failure || result.stderr || result.stdout))
    }
    if (text && !result.stdout.includes('agent_message')) input.onText(text)
    return text
  } finally {
    await rm(cwd, { recursive: true, force: true }).catch(() => undefined)
  }
}

/* ---------- Status ---------- */

export interface CliStatus {
  ok: boolean
  message: string
  fix?: string
}

/** Cek CLI terpasang dan sudah login. */
export async function checkCli(kind: CliKind): Promise<CliStatus> {
  const cli = await findCli(kind)
  const label = CLI_LABEL[kind]
  if (!cli) {
    return {
      ok: false,
      message: `${label} belum terpasang di komputer ini. Jalankan perintah ini di ${WIN ? 'PowerShell' : 'Terminal'}, lalu login.`,
      fix: INSTALL_HINT[kind]
    }
  }
  const cwd = tmpdir()
  try {
    const version = await run(cli, ['--version'], { cwd, timeoutMs: 20_000 })
    // Tidak bisa jalan sama sekali (node tidak ada, salah arsitektur): login tidak akan menolong.
    // Di Windows tidak dipakai: kode keluar 1 juga berarti --version hanya lambat (antivirus).
    if (!WIN && version.code !== 0) {
      const reason = (version.stderr.trim() || version.stdout.trim()).split('\n').pop()?.trim()
      return {
        ok: false,
        message: `${label} tidak bisa dijalankan: ${reason || (version.code === null ? 'prosesnya terhenti atau tidak menjawab' : `kode ${version.code}`)}`
      }
    }
    const ver = version.stdout.trim().split('\n')[0] || label
    const status =
      kind === 'claude'
        ? await run(cli, ['auth', 'status'], { cwd, timeoutMs: 20_000 })
        : await run(cli, ['login', 'status'], { cwd, timeoutMs: 20_000 })
    const out = `${status.stdout}\n${status.stderr}`
    if (kind === 'claude') {
      let info: { loggedIn?: boolean; authMethod?: string; email?: string } = {}
      try {
        info = JSON.parse(status.stdout) as typeof info
      } catch {
        info = { loggedIn: status.code === 0 }
      }
      if (!info.loggedIn) {
        return {
          ok: false,
          message: `${ver} terpasang, tetapi belum login. Jalankan perintah ini di terminal lalu ikuti login di browser.`,
          fix: LOGIN_HINT.claude
        }
      }
      if (info.authMethod && !/claude\.ai|oauth|subscription/i.test(info.authMethod)) {
        return {
          ok: true,
          message: `${ver} siap, tetapi login memakai ${info.authMethod} (bukan langganan claude.ai). Jalankan "${LOGIN_HINT.claude}" bila ingin memakai langganan.`
        }
      }
      return { ok: true, message: `${ver} siap, memakai login langganan Claude Anda.` }
    }
    if (status.code !== 0 || /not logged in/i.test(out)) {
      return {
        ok: false,
        message: `${ver} terpasang, tetapi belum login. Jalankan perintah ini lalu pilih Sign in with ChatGPT.`,
        fix: LOGIN_HINT.codex
      }
    }
    const method = /chatgpt/i.test(out)
      ? 'akun ChatGPT'
      : /api key/i.test(out)
        ? 'API key'
        : 'login'
    return { ok: true, message: `${ver} siap, memakai ${method}.` }
  } catch (error) {
    return {
      ok: false,
      message: `${label} tidak bisa dijalankan: ${error instanceof Error ? error.message : String(error)}`
    }
  }
}
