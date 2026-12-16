import type { RunAccess, RunHostResult, RunProblem } from '@shared/types'

// eslint-disable-next-line no-control-regex -- kode warna ANSI dari output Ansible
const ANSI = /\u001b\[[0-9;?]*[A-Za-z]/g
/** `fatal: [web-01]: UNREACHABLE! => {...}` atau `failed: [web-01] (item=x) => {...}`. */
const FATAL =
  /^(?:fatal|failed): \[([^\]]+)\](?::| \(item=.*?\)) ?(UNREACHABLE|FAILED)?!? ?=> (.*)$/
const RECAP_LINE = /^(\S+)\s+:\s+(.*)$/
const RECAP_FIELD = /(\w+)=(\d+)/g
const MAX_MESSAGE = 400
/** Awal baris hasil task, untuk tahu host mana yang sedang dicetak. */
const TASK_RESULT = /^(?:ok|changed): \[([^\]]+)\]/
/**
 * Penanda info akses dari task debug (lihat `accessInfo` di recipe). Isinya JSON dalam base64
 * agar tetap satu token di format output mana pun (JSON atau YAML).
 */
export const ACCESS_MARKER = 'SEASIBLE_ACCESS::'
const ACCESS = /SEASIBLE_ACCESS::([A-Za-z0-9+/=]+)/
const ACCESS_FIELDS = ['title', 'url', 'username', 'password', 'note'] as const
const MAX_ACCESS = 40

function readAccess(host: string, encoded: string): RunAccess | null {
  try {
    const data = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')) as Record<
      string,
      unknown
    >
    const access: RunAccess = { host, title: '' }
    for (const key of ACCESS_FIELDS) {
      const value = data[key]
      if (typeof value === 'string' && value.trim()) access[key] = value.trim().slice(0, 500)
    }
    return access.title ? access : null
  } catch {
    return null
  }
}

/** Ambil pesan lengkap yang bisa dibaca dari JSON hasil task Ansible. */
function readMessage(raw: string): string {
  try {
    const data = JSON.parse(raw) as Record<string, unknown>
    const pick = [data.msg, data.module_stderr, data.stderr, data.module_stdout].find(
      (v) => typeof v === 'string' && v.trim()
    ) as string | undefined
    if (pick) return pick.trim()
  } catch {
    // Bukan JSON satu baris; pakai teks apa adanya.
  }
  return raw.trim()
}

export function classifyProblem(unreachable: boolean, message: string): RunProblem {
  if (/host key verification failed|remote host identification has changed/i.test(message))
    return 'hostKey'
  if (
    /missing sudo password|incorrect sudo password|sudo: a password is required|sudo: \d+ incorrect password|sudo: interactive authentication is required|not in the sudoers file|incorrect su password|su: authentication failure|timeout \(\d+s\) waiting for privilege escalation prompt/i.test(
      message
    )
  )
    return 'sudo'
  if (/permission denied|authentication failed|too many authentication failures/i.test(message))
    return 'auth'
  if (
    /python[0-9.]*: (?:command )?not found|no python interpreter|python[0-9.]*: no such file/i.test(
      message
    )
  )
    return 'python'
  return unreachable ? 'unreachable' : 'failed'
}

/**
 * Membaca output ansible-playbook sambil mengalir dan merangkum hasil per host:
 * hitungan dari PLAY RECAP dan kegagalan pertama setiap host.
 */
export class RunOutputParser {
  private pending = ''
  private inRecap = false
  private readonly problems = new Map<string, { kind: RunProblem; message: string }>()
  private readonly recap = new Map<string, Omit<RunHostResult, 'problem'>>()
  private readonly accessList: RunAccess[] = []
  private currentHost = ''

  feed(chunk: string): void {
    const lines = (this.pending + chunk).split('\n')
    this.pending = lines.pop() ?? ''
    for (const line of lines) this.line(line)
  }

  result(): RunHostResult[] {
    if (this.pending) this.line(this.pending)
    this.pending = ''

    const hosts = new Set([...this.recap.keys(), ...this.problems.keys()])
    return [...hosts].sort().map((host) => {
      const counts = this.recap.get(host) ?? {
        host,
        ok: 0,
        changed: 0,
        failed: 0,
        unreachable: 0,
        skipped: 0
      }
      const problem = this.problems.get(host)
      // Kegagalan yang di-ignore (ignore_errors) tidak dihitung di recap.
      const counted = !this.recap.has(host) || counts.failed > 0 || counts.unreachable > 0
      return problem && counted ? { ...counts, problem } : counts
    })
  }

  /** Info akses yang terkumpul. Entri yang sama (host + judul) dipakai yang terakhir. */
  access(): RunAccess[] {
    return this.accessList
  }

  private line(raw: string): void {
    const line = raw.replace(ANSI, '').replace(/\r/g, '').trimEnd()
    const task = TASK_RESULT.exec(line)
    if (task) this.currentHost = task[1]
    const marker = this.currentHost ? ACCESS.exec(line) : null
    if (marker) {
      const access = readAccess(this.currentHost, marker[1])
      if (access) {
        const index = this.accessList.findIndex(
          (a) => a.host === access.host && a.title === access.title
        )
        if (index >= 0) this.accessList[index] = access
        else if (this.accessList.length < MAX_ACCESS) this.accessList.push(access)
      }
      return
    }
    if (line.startsWith('PLAY RECAP')) {
      this.inRecap = true
      return
    }
    if (this.inRecap) {
      const match = RECAP_LINE.exec(line)
      if (match && match[2].includes('ok=')) {
        const fields: Record<string, number> = {}
        for (const [, key, value] of match[2].matchAll(RECAP_FIELD)) fields[key] = Number(value)
        this.recap.set(match[1], {
          host: match[1],
          ok: fields.ok ?? 0,
          changed: fields.changed ?? 0,
          failed: fields.failed ?? 0,
          unreachable: fields.unreachable ?? 0,
          skipped: fields.skipped ?? 0
        })
        return
      }
      if (line.trim()) this.inRecap = false
    }

    const fatal = FATAL.exec(line)
    if (fatal && !this.problems.has(fatal[1])) {
      // Klasifikasi memakai pesan lengkap: banner login yang panjang bisa mendorong
      // "Permission denied" jauh ke belakang. Potongan hanya untuk ditampilkan.
      const full = readMessage(fatal[3])
      const unreachable = fatal[2] === 'UNREACHABLE'
      const kind = classifyProblem(unreachable, full)
      this.problems.set(fatal[1], { kind, message: full.slice(0, MAX_MESSAGE) })
    }
  }
}
