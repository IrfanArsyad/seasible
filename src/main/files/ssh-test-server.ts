import { spawn } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client, Server, utils, type Connection, type ServerChannel } from 'ssh2'

/**
 * Hanya untuk test: server SSH sungguhan (ssh2) di proses test. Perintah dijalankan lewat sh
 * dengan alat GNU (Git Bash di Windows), dan hanya menerima koneksi dari komputer ini.
 */

const GIT_BIN = 'C:/Program Files/Git/usr/bin'
export const testShell = process.platform === 'win32' ? `${GIT_BIN}/sh.exe` : '/bin/sh'
/**
 * Skrip di server memakai alat GNU, sedangkan bawaan macOS versi BSD. Di Mac tes ini butuh
 * `brew install coreutils findutils gnu-tar`; ketiganya harus ada.
 */
const GNU_TOOLS = process.platform === 'darwin' ? ['coreutils', 'findutils', 'gnu-tar'] : []
const GNU_BIN = GNU_TOOLS.flatMap((name) =>
  ['/opt/homebrew', '/usr/local']
    .map((prefix) => `${prefix}/opt/${name}/libexec/gnubin`)
    .filter((dir) => existsSync(dir))
    .slice(0, 1)
)
export const hasTestShell = existsSync(testShell) && GNU_BIN.length === GNU_TOOLS.length

/** Path Windows → path yang dipahami sh Git Bash (/c/Users/...). */
export const posixPath = (path: string): string =>
  process.platform === 'win32'
    ? `/${path[0].toLowerCase()}${path.slice(2).replace(/\\/g, '/')}`
    : path

/**
 * Sisi server ssh2 tidak melupakan potongan stdout yang sudah terkirim. Begitu stderr menunggu
 * jatah kirim, potongan lama itu terkirim sekali lagi dan stderr-nya hilang.
 */
function forgetSentChunk(stream: ServerChannel): void {
  const channel = stream as unknown as {
    _write: (data: Buffer, encoding: string | null, done: () => void) => void
    _chunk?: Buffer
    _chunkcb?: () => void
  }
  const write = channel._write
  channel._write = function (data, encoding, done) {
    write.call(this, data, encoding, () => {
      channel._chunk = channel._chunkcb = undefined
      done()
    })
  }
}

export interface TestServer {
  port: number
  connect: () => Promise<Client>
  /** Putuskan semua koneksi yang sedang terbuka, seperti jaringan yang mati mendadak. */
  dropAll: () => void
  /** Jumlah koneksi yang pernah diterima. */
  connections: () => number
  close: () => void
}

/**
 * `rootShims`: folder untuk `id` tiruan yang menjawab 0, supaya cabang skrip untuk root ikut
 * berjalan tanpa akses root sungguhan. Di mode ini `sh` adalah dash bila ada, seperti di Debian
 * dan Ubuntu. Tanpa itu, sudo selalu gagal dan semua jalan sebagai user.
 */
export async function startTestServer(
  rootShims?: string,
  /** Batas channel bersamaan per koneksi, seperti MaxSessions di sshd. */
  maxSessions = Infinity,
  /** Folder home di server, supaya skrip yang menulis ke sana tidak menyentuh home asli. */
  home?: string
): Promise<TestServer> {
  const path = [...GNU_BIN, process.platform === 'win32' ? '/usr/bin' : '/usr/bin:/bin']
  if (rootShims) {
    mkdirSync(rootShims, { recursive: true })
    const shim = join(rootShims, 'id')
    writeFileSync(shim, '#!/bin/sh\ncase "$1" in -u) echo 0;; *) echo root;; esac\n')
    chmodSync(shim, 0o755)
    if (existsSync(`${GIT_BIN}/dash.exe`)) {
      const dash = join(rootShims, 'sh')
      writeFileSync(dash, '#!/usr/bin/bash\nexec /usr/bin/dash "$@"\n')
      chmodSync(dash, 0o755)
    }
    path.unshift(posixPath(rootShims))
  }
  // Mesin CI macOS dan Linux punya sudo tanpa password; tes tidak boleh jadi root sungguhan.
  const noSudo =
    process.platform === 'win32' ? null : mkdtempSync(join(tmpdir(), 'seasible-no-sudo-'))
  if (noSudo) {
    writeFileSync(join(noSudo, 'sudo'), '#!/bin/sh\nexit 1\n')
    chmodSync(join(noSudo, 'sudo'), 0o755)
    path.unshift(noSudo)
  }
  const open = new Set<Connection>()
  let accepted = 0
  const server = new Server(
    { hostKeys: [utils.generateKeyPairSync('ed25519').private] },
    (client) => {
      accepted++
      open.add(client)
      client.on('error', () => undefined)
      client.on('close', () => open.delete(client))
      client.on('authentication', (ctx) =>
        ctx.method === 'password' && ctx.password === 'benar' ? ctx.accept() : ctx.reject()
      )
      client.on('ready', () => {
        let sessions = 0
        client.on('session', (accept, reject) => {
          if (sessions >= maxSessions) return void reject()
          sessions++
          const session = accept()
          session.on('close', () => sessions--)
          session.on('exec', (acceptExec, _reject, info) => {
            const stream = acceptExec()
            // PATH dipasang di dalam sh, supaya sudo.exe milik Windows tidak ikut terpakai.
            const child = spawn(
              testShell,
              ['-c', `PATH='${path.join(':')}'; export PATH; ${info.command}`],
              {
                env: {
                  ...process.env,
                  MSYS: 'winsymlinks:sys',
                  ...(home ? { HOME: posixPath(home) } : {})
                }
              }
            )
            child.stdin.on('error', () => undefined)
            stream.on('error', () => undefined)
            stream.pipe(child.stdin)
            forgetSentChunk(stream)
            child.stdout.pipe(stream, { end: false })
            const stderr: Buffer[] = []
            child.stderr.on('data', (chunk: Buffer) => stderr.push(chunk))
            // stderr menunggu stdout habis: ssh2 membuang stderr yang datang saat stdout masih antre,
            // sedangkan sshd asli mengirim keduanya sampai tuntas.
            child.on('close', (code) =>
              stream.write('', () =>
                stream.stderr.end(Buffer.concat(stderr), () => {
                  stream.exit(code ?? 0)
                  stream.end()
                })
              )
            )
          })
        })
      })
    }
  )
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as AddressInfo).port
  return {
    port,
    connections: () => accepted,
    dropAll: () => {
      for (const client of open) client.end()
    },
    close: () => {
      server.close()
      if (noSudo) rmSync(noSudo, { recursive: true, force: true })
    },
    connect: () =>
      new Promise((resolve, reject) => {
        const client = new Client()
        client
          .on('ready', () => resolve(client))
          .on('error', reject)
          .connect({ host: '127.0.0.1', port, username: 'deploy', password: 'benar' })
      })
  }
}
