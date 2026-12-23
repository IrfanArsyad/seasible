import type {
  DbConnection,
  DbDatabase,
  DbEngine,
  DbEngineState,
  DbFirewall,
  DbHostState,
  DbUser
} from '@shared/types'
import {
  containerConnection,
  containerError,
  containerOf,
  emptyContainerState,
  type RawDockerInstance
} from './docker'
import { t } from '../app/locale'
import { INSPECT_MARKER } from './playbook'

// eslint-disable-next-line no-control-regex -- kode warna ANSI dari output Ansible
const ANSI = /\u001b\[[0-9;?]*[A-Za-z]/g
const DATA_BLOCK = new RegExp(
  String.raw`ok: \[([^\]]+)\] => \{\s*"msg": "` + INSPECT_MARKER + String.raw`([A-Za-z0-9+/=]+)"`,
  'g'
)
const FATAL = /^fatal: \[([^\]]+)\]: (UNREACHABLE|FAILED)! => (.*)$/gm
const MAX_ERROR = 300

interface RawEngine {
  installed?: unknown
  rc?: unknown
  stdout?: unknown
  stderr?: unknown
  msg?: unknown
}

const CLIENT_ONLY =
  /could not connect to server|connection to server on socket|No such file or directory|unknown user:? postgres|user postgres does not exist|Can't connect to local (MySQL|server)|Can't connect to server on 'localhost'|ERROR 2002/i

const emptyEngine = (): DbEngineState => ({ installed: false, users: [], databases: [] })

const shorten = (text: string): string => {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > MAX_ERROR ? `${clean.slice(0, MAX_ERROR - 1)}…` : clean
}

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}

/** MariaDB kadang mengembalikan JSON bersarang sebagai string. Terima keduanya. */
function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }
  return []
}

function toUser(value: unknown): DbUser | null {
  const r = asRecord(value)
  if (typeof r.name !== 'string' || !r.name) return null
  const user: DbUser = { name: r.name }
  if (typeof r.host === 'string') user.host = r.host
  if (typeof r.superuser === 'boolean') user.superuser = r.superuser
  if (typeof r.canLogin === 'boolean') user.canLogin = r.canLogin
  if (typeof r.createDb === 'boolean') user.createDb = r.createDb
  // MySQL mengembalikan 1/0, PostgreSQL true/false.
  if (typeof r.hasPassword === 'boolean' || typeof r.hasPassword === 'number')
    user.hasPassword = Boolean(r.hasPassword)
  if (typeof r.plugin === 'string' && r.plugin) user.plugin = r.plugin
  return user
}

function toDatabase(value: unknown): DbDatabase | null {
  const r = asRecord(value)
  if (typeof r.name !== 'string' || !r.name) return null
  return typeof r.owner === 'string' ? { name: r.name, owner: r.owner } : { name: r.name }
}

/** Proses yang mendengarkan port untuk tiap mesin database, dari kolom proses `ss -p`. */
const PROCESS: Record<DbEngine, RegExp> = {
  postgresql: /"postgres"/,
  mysql: /"(mysqld|mariadbd)"/
}

const LOOPBACK = /^(127\.|\[?::1\]?$|localhost$)/

/** Alamat dan port yang didengarkan proses database, dari output `ss -ltnpH`. */
export function listenAddresses(ss: string, engine: DbEngine): { address: string; port: number }[] {
  const found: { address: string; port: number }[] = []
  for (const line of ss.split('\n')) {
    if (!PROCESS[engine].test(line)) continue
    const local = line.trim().split(/\s+/)[3] ?? ''
    const match = /^(.*):(\d+)$/.exec(local)
    if (!match) continue
    const address = match[1].replace(/%.*$/, '')
    const port = Number(match[2])
    if (!found.some((f) => f.address === address && f.port === port)) found.push({ address, port })
  }
  return found
}

/** Status UFW untuk satu port. */
export function firewallFor(ufw: string, port: number): DbFirewall {
  if (ufw.includes('SEASIBLE_NO_UFW') || !ufw.trim()) return 'none'
  if (!/Status:\s*active/i.test(ufw)) return 'inactive'
  const rule = new RegExp(`^${port}(/tcp)?(\\s+\\(v6\\))?\\s+(ALLOW|LIMIT)`, 'm')
  return rule.test(ufw) ? 'open' : 'closed'
}

/** Jumlah bit netmask: `255.255.255.0` → 24, `ffff:ffff::` → 32. Null bila bukan netmask. */
function maskBits(mask: string): number | null {
  if (/^\d+(\.\d+){3}$/.test(mask))
    return mask.split('.').reduce((sum, octet) => sum + countBits(Number(octet)), 0)
  if (!/^[0-9a-f:]+$/i.test(mask) || !mask.includes(':')) return null
  const [head, tail = ''] = mask.split('::')
  const groups = [...head.split(':'), ...tail.split(':')].filter(Boolean)
  return groups.reduce((sum, group) => sum + countBits(parseInt(group, 16)), 0)
}

function countBits(value: number): number {
  let bits = 0
  for (let v = value; v > 0; v >>= 1) bits += v & 1
  return bits
}

/** `host all all 127.0.0.1 255.255.255.255 scram-sha-256` → `host all all 127.0.0.1/32 scram-sha-256`. */
export function compactRule(rule: string): string {
  const parts = rule.split(/\s+/)
  if (parts.length === 6 && parts[0].startsWith('host')) {
    const bits = maskBits(parts[4])
    if (bits !== null) return [...parts.slice(0, 3), `${parts[3]}/${bits}`, parts[5]].join(' ')
  }
  return rule
}

function connectionOf(
  engine: DbEngine,
  data: Record<string, unknown>,
  ss: string,
  ufw: string
): DbConnection {
  const listening = listenAddresses(ss, engine)
  const configured = Number(data.port)
  const port =
    Number.isInteger(configured) && configured > 0
      ? configured
      : (listening[0]?.port ?? (engine === 'postgresql' ? 5432 : 3306))
  const listen = listening.filter((l) => l.port === port).map((l) => l.address)
  const connection: DbConnection = {
    port,
    listen,
    localOnly: listen.every((a) => LOOPBACK.test(a)),
    firewall: firewallFor(ufw, port)
  }
  if (typeof data.version === 'string' && data.version)
    connection.version = data.version.split(' ')[0]
  const rules = asArray(data.rules)
    .filter((r): r is string => typeof r === 'string' && Boolean(r))
    .map(compactRule)
  if (rules.length) connection.rules = rules
  return connection
}

function parseEngine(
  engine: DbEngine,
  raw: RawEngine | undefined,
  ss = '',
  ufw = ''
): DbEngineState {
  const state = emptyEngine()
  if (!raw || raw.installed !== true) return state
  state.installed = true

  const errorText = (): string =>
    shorten([raw.stderr, raw.msg].filter((v) => typeof v === 'string' && v.trim()).join(' ')) ||
    t('Gagal membaca database.')

  if (raw.rc !== 0) {
    const text = errorText()
    // Hanya klien (psql/mysql) yang terpasang, servernya tidak ada (misalnya database di Docker).
    if (CLIENT_ONLY.test(text)) return emptyEngine()
    state.error = text
    return state
  }

  try {
    const data = asRecord(JSON.parse(String(raw.stdout ?? '').trim()))
    state.users = asArray(data.users)
      .map(toUser)
      .filter((u): u is DbUser => u !== null)
    state.databases = asArray(data.databases)
      .map(toDatabase)
      .filter((d): d is DbDatabase => d !== null)
    state.connection = connectionOf(engine, data, ss, ufw)
  } catch {
    state.error = t('Output database tidak bisa dibaca.')
  }
  return state
}

const ENGINES: DbEngine[] = ['postgresql', 'mysql']

const noDocker = (): Record<DbEngine, DbEngineState[]> => ({ postgresql: [], mysql: [] })

function toInstance(value: unknown): RawDockerInstance | null {
  const r = asRecord(value)
  if (typeof r.name !== 'string' || !r.name) return null
  if (r.engine !== 'postgresql' && r.engine !== 'mysql') return null
  const ports = (Array.isArray(r.ports) ? r.ports : []).map(asRecord).map((p) => ({
    container: Number(p.container) || 0,
    ip: typeof p.ip === 'string' ? p.ip : '',
    host: Number(p.host) || 0
  }))
  return {
    id: String(r.id ?? ''),
    name: r.name,
    image: String(r.image ?? ''),
    network: String(r.network ?? ''),
    engine: r.engine,
    ports,
    rc: Number(r.rc),
    stdout: String(r.stdout ?? ''),
    stderr: String(r.stderr ?? '')
  }
}

function dockerList(raw: unknown): unknown[] {
  try {
    return asArray(typeof raw === 'string' ? JSON.parse(raw.trim() || '[]') : raw)
  } catch {
    return []
  }
}

/** Database di container Docker, dikelompokkan per mesin. */
export function parseDocker(raw: unknown, ss = ''): Record<DbEngine, DbEngineState[]> {
  const result = noDocker()
  for (const item of dockerList(raw)) {
    const instance = toInstance(item)
    if (!instance) continue
    const engine = instance.engine
    const state = emptyContainerState(instance)
    if (instance.rc !== 0) {
      state.error = shorten(containerError(engine, instance.stderr))
      state.connection = containerConnection(engine, instance, 0, [])
    } else {
      try {
        const data = asRecord(JSON.parse(instance.stdout))
        state.users = asArray(data.users)
          .map(toUser)
          .filter((u): u is DbUser => u !== null)
        state.databases = asArray(data.databases)
          .map(toDatabase)
          .filter((d): d is DbDatabase => d !== null)
        const inner = Number(data.port)
        const hostListen = listenAddresses(ss, engine)
          .filter((l) => l.port === inner)
          .map((l) => l.address)
        state.connection = containerConnection(engine, instance, inner, hostListen)
        if (typeof data.version === 'string' && data.version)
          state.connection.version = data.version.split(' ')[0]
        const rules = asArray(data.rules)
          .filter((r): r is string => typeof r === 'string' && Boolean(r))
          .map(compactRule)
        if (rules.length) state.connection.rules = rules
      } catch {
        state.error = t('Output database di container tidak bisa dibaca.')
      }
    }
    state.container = containerOf(instance)
    result[engine].push(state)
  }
  for (const engine of ENGINES)
    result[engine].sort((a, b) => a.container!.name.localeCompare(b.container!.name))
  return result
}

function decode(base64: string): Record<string, unknown> | null {
  try {
    return asRecord(JSON.parse(Buffer.from(base64, 'base64').toString('utf8')))
  } catch {
    return null
  }
}

function fatalMessage(json: string, kind: string): string {
  try {
    const msg = asRecord(JSON.parse(json)).msg
    if (typeof msg === 'string' && msg.trim()) return shorten(msg)
  } catch {
    /* bukan JSON: pakai pesan umum */
  }
  return kind === 'UNREACHABLE' ? t('Host tidak bisa dijangkau.') : t('Gagal membaca host.')
}

/** Baca log run inspect menjadi status database per host, sesuai urutan kemunculan. */
export function parseInspectLog(log: string): DbHostState[] {
  const text = log.replace(ANSI, '').replace(/\r\n?/g, '\n')
  const hosts = new Map<string, DbHostState>()

  for (const match of text.matchAll(DATA_BLOCK)) {
    const data = decode(match[2])
    if (!data) continue
    const ss = typeof data.listen === 'string' ? data.listen : ''
    const ufw = typeof data.ufw === 'string' ? data.ufw : ''
    hosts.set(match[1], {
      host: match[1],
      reachable: true,
      postgresql: parseEngine('postgresql', data.postgresql as RawEngine, ss, ufw),
      mysql: parseEngine('mysql', data.mysql as RawEngine, ss, ufw),
      docker: parseDocker(data.docker, ss)
    })
  }

  for (const match of text.matchAll(FATAL)) {
    const [, host, kind, json] = match
    if (hosts.has(host)) continue
    hosts.set(host, {
      host,
      reachable: kind !== 'UNREACHABLE',
      error: fatalMessage(json, kind),
      postgresql: emptyEngine(),
      mysql: emptyEngine(),
      docker: noDocker()
    })
  }

  return [...hosts.values()]
}
