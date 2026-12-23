import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Server, utils, type Connection } from 'ssh2'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Host } from '@shared/types'
import { issueOf } from './issue'

// Tidak ada ssh-agent di tes: login hanya lewat key yang diberikan atau password.
vi.mock('./connect', async (original) => ({
  ...(await original<typeof import('./connect')>()),
  defaultAgent: () => undefined
}))

const { connectSsh, hostConnectConfig } = await import('./connect')

type Method = 'password' | 'keyboard-interactive' | 'publickey'

const PASSWORD = 'rahasia-123'
const clientKey = utils.generateKeyPairSync('ed25519')
const hostKey = utils.generateKeyPairSync('ed25519')
const parsedKey = utils.parseKey(clientKey.public)
if (parsedKey instanceof Error || Array.isArray(parsedKey)) throw new Error('Key uji tidak valid.')
const allowedKey = parsedKey

/** Server SSH kecil yang hanya menerima metode di `accept`, dan mencatat urutan percobaan. */
let accept: Method[] = []
let attempts: string[] = []
let server: Server
let port = 0

beforeAll(async () => {
  server = new Server({ hostKeys: [hostKey.private] }, (client: Connection) => {
    client.on('authentication', (ctx) => {
      attempts.push(ctx.method)
      if (!accept.includes(ctx.method as Method)) return ctx.reject(accept)
      if (ctx.method === 'password') return ctx.password === PASSWORD ? ctx.accept() : ctx.reject()
      if (ctx.method === 'keyboard-interactive') {
        return ctx.prompt([{ prompt: 'Password: ', echo: false }], (answers) =>
          answers[0] === PASSWORD ? ctx.accept() : ctx.reject()
        )
      }
      if (ctx.method === 'publickey') {
        const same = ctx.key.data.equals(allowedKey.getPublicSSH() as Buffer)
        if (!same) return ctx.reject()
        if (!ctx.signature) return ctx.accept()
        return allowedKey.verify(ctx.blob!, ctx.signature, ctx.hashAlgo)
          ? ctx.accept()
          : ctx.reject()
      }
      return ctx.reject()
    })
    client.on('ready', () => client.end())
    client.on('error', () => undefined)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  port = (server.address() as AddressInfo).port
})

afterAll(() => server.close())

let home: string
let saved: { HOME?: string; USERPROFILE?: string }

beforeEach(() => {
  attempts = []
  // Folder .ssh kosong: tidak ada key default yang ikut dicoba.
  home = mkdtempSync(join(tmpdir(), 'seasible-pw-'))
  mkdirSync(join(home, '.ssh'))
  saved = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE }
  process.env.HOME = home
  process.env.USERPROFILE = home
})

afterEach(() => {
  process.env.HOME = saved.HOME
  process.env.USERPROFILE = saved.USERPROFILE
  rmSync(home, { recursive: true, force: true })
})

function host(extra: Partial<Host>): Host {
  return {
    id: 'h1',
    name: 'srv',
    address: '127.0.0.1',
    port,
    user: 'deploy',
    groupIds: [],
    vars: {},
    notes: '',
    privateKeyPath: '',
    hasPassphrase: false,
    hasSudoPassword: false,
    createdAt: '',
    updatedAt: '',
    ...extra
  }
}

async function login(h: Host, password: string | null): Promise<void> {
  const client = await connectSsh(await hostConnectConfig(h, null, password), null)
  client.end()
}

function writeClientKey(): string {
  const path = join(home, '.ssh', 'deploy_key')
  writeFileSync(path, clientKey.private)
  return path
}

describe('login SSH dengan password', () => {
  it('masuk dengan password tanpa SSH key sama sekali', async () => {
    accept = ['password']
    await login(host({ authMethod: 'password', hasPassword: true }), PASSWORD)
    expect(attempts).toContain('password')
    expect(attempts).not.toContain('publickey')
  })

  it('menjawab prompt keyboard-interactive dengan password', async () => {
    accept = ['keyboard-interactive']
    await login(host({ authMethod: 'password', hasPassword: true }), PASSWORD)
    expect(attempts).toContain('keyboard-interactive')
  })

  it('password salah ditolak dengan saran yang jelas', async () => {
    accept = ['password']
    const error = await login(host({ authMethod: 'password' }), 'salah').catch((e: Error) => e)
    expect(issueOf(error)).toBe('auth')
    expect(String(error)).toMatch(/password SSH/)
  })

  it('password belum diisi langsung diberi tahu, tanpa mencoba konek', async () => {
    const error = await login(host({ authMethod: 'password' }), null).catch((e: Error) => e)
    expect(String(error)).toMatch(/password SSH belum diisi/)
    expect(attempts).toEqual([])
  })
})

describe('login key dan password berdampingan', () => {
  it('mencoba key lebih dulu', async () => {
    accept = ['publickey', 'password']
    const privateKeyPath = writeClientKey()
    await login(host({ authMethod: 'both', privateKeyPath, hasPassword: true }), PASSWORD)
    expect(attempts.filter((m) => m !== 'none')[0]).toBe('publickey')
    expect(attempts).not.toContain('password')
  })

  it('jatuh ke password bila server menolak key', async () => {
    accept = ['password']
    const privateKeyPath = writeClientKey()
    await login(host({ authMethod: 'both', privateKeyPath, hasPassword: true }), PASSWORD)
    expect(attempts).toContain('publickey')
    expect(attempts).toContain('password')
  })

  it('tetap masuk dengan password bila file key hilang', async () => {
    accept = ['password']
    const privateKeyPath = join(home, '.ssh', 'tidak-ada')
    await login(host({ authMethod: 'both', privateKeyPath, hasPassword: true }), PASSWORD)
    expect(attempts).toContain('password')
  })

  it('host lama (tanpa authMethod) tetap login dengan key saja', async () => {
    accept = ['publickey']
    const privateKeyPath = writeClientKey()
    await login(host({ privateKeyPath }), PASSWORD)
    expect(attempts).not.toContain('password')
  })
})

it('server yang menutup koneksi sebelum login selesai: gagal, tidak menggantung', async () => {
  // Seperti sshd yang sedang dimatikan: banner terkirim, lalu koneksi ditutup baik-baik.
  const closing = createServer((socket) => {
    socket.on('error', () => undefined)
    socket.end('SSH-2.0-OpenSSH_9.6\r\n')
  })
  await new Promise<void>((resolve) => closing.listen(0, '127.0.0.1', resolve))
  try {
    const { port } = closing.address() as AddressInfo
    const error = await connectSsh(
      { host: '127.0.0.1', port, username: 'deploy', password: PASSWORD, readyTimeout: 60_000 },
      null
    ).catch((reason: unknown) => reason)
    expect(issueOf(error)).toBe('network')
  } finally {
    closing.close()
  }
})
