import { randomUUID } from 'node:crypto'
import { createServer, type AddressInfo, type Server, type Socket } from 'node:net'
import { StringDecoder } from 'node:string_decoder'
import type { Client, ClientChannel } from 'ssh2'
import { toMessage } from '@shared/errors'
import { IpcChannels } from '@shared/ipc'
import type { Host, TerminalSession, TerminalSize, TunnelInfo } from '@shared/types'
import type { EventBus } from '../app/event-bus'
import type { HostConnector } from '../ssh/host-connector'
import type { InventoryService } from './inventory.service'
import { t } from '../app/locale'

interface Session {
  info: TerminalSession
  host: Host
  client: Client
  stream: ClientChannel
  /** Pendengar output sementara, misalnya menunggu prompt password saat "Jadi root". */
  watchers: Set<(text: string) => void>
}

interface Tunnel {
  info: TunnelInfo
  client: Client
  server: Server
  sockets: Set<Socket>
}

const MAX_SESSIONS = 12
const ROOT_PROMPT_MS = 8_000
/** Prompt password sudo atau su. */
const PASSWORD_PROMPT = /(password[^\n:]*|kata sandi[^\n:]*):\s*$/i

function clampSize(size: TerminalSize): TerminalSize {
  const clamp = (value: number, min: number, max: number): number =>
    Math.max(min, Math.min(max, Math.trunc(Number(value) || min)))
  return { cols: clamp(size.cols, 20, 500), rows: clamp(size.rows, 5, 200) }
}

/**
 * Terminal SSH interaktif dan tunnel port, langsung dari komputer ini ke host inventory.
 * Tidak memakai Ansible, WSL, maupun control node.
 */
export class TerminalService {
  private readonly sessions = new Map<string, Session>()
  private readonly tunnels = new Map<string, Tunnel>()

  constructor(
    private readonly deps: {
      connector: HostConnector
      inventory: InventoryService
      events: EventBus
    }
  ) {}

  async open(hostId: string, size: TerminalSize): Promise<TerminalSession> {
    if (this.sessions.size >= MAX_SESSIONS) {
      throw new Error(
        t('Maksimal {max} terminal terbuka. Tutup salah satu dulu.', { max: MAX_SESSIONS })
      )
    }
    const host = await this.deps.connector.findHost(hostId)
    const client = await this.deps.connector.connect(host)
    const { cols, rows } = clampSize(size)

    const stream = await new Promise<ClientChannel>((resolve, reject) => {
      client.shell({ term: 'xterm-256color', cols, rows }, (error, channel) =>
        error ? reject(error) : resolve(channel)
      )
    }).catch((error: unknown) => {
      client.end()
      throw new Error(
        t('Terhubung, tetapi shell tidak bisa dibuka: {error}', { error: toMessage(error) }),
        {
          cause: error
        }
      )
    })

    const info: TerminalSession = {
      id: randomUUID(),
      hostId: host.id,
      hostName: host.name,
      target: `${host.user || 'root'}@${host.address}`,
      openedAt: new Date().toISOString()
    }
    const session: Session = { info, host, client, stream, watchers: new Set() }
    this.sessions.set(info.id, session)

    const decoder = new StringDecoder('utf8')
    const forward = (data: Buffer): void => {
      const text = decoder.write(data)
      if (!text) return
      for (const watch of session.watchers) watch(text)
      this.deps.events.emit(IpcChannels.terminal.data, { id: info.id, data: text })
    }
    stream.on('data', forward)
    stream.stderr.on('data', forward)

    let ended = false
    const finish = (message: string): void => {
      if (ended) return
      ended = true
      this.sessions.delete(info.id)
      client.end()
      this.deps.events.emit(IpcChannels.terminal.exit, { id: info.id, message })
    }
    stream.on('close', () => finish(t('Sesi selesai.')))
    client.on('close', () => finish(t('Koneksi ke server terputus.')))

    return info
  }

  list(): TerminalSession[] {
    return [...this.sessions.values()].map((s) => s.info)
  }

  write(id: string, data: string): void {
    this.sessions.get(id)?.stream.write(String(data))
  }

  resize(id: string, size: TerminalSize): void {
    const session = this.sessions.get(id)
    if (!session) return
    const { cols, rows } = clampSize(size)
    session.stream.setWindow(rows, cols, 0, 0)
  }

  close(id: string): void {
    const session = this.sessions.get(id)
    if (!session) return
    session.stream.close()
    session.client.end()
  }

  /**
   * Masuk sebagai root di terminal: `sudo -i` atau `su -` sesuai pengaturan host. Bila server
   * meminta password dan password tersimpan, Seasible mengisinya. Password tidak pernah
   * dikirim ke tampilan.
   */
  async becomeRoot(id: string): Promise<'sent' | 'already-root'> {
    const session = this.sessions.get(id)
    if (!session) throw new Error(t('Terminal ini sudah tertutup.'))
    if ((session.host.user || 'root') === 'root') return 'already-root'

    const password = session.host.hasSudoPassword
      ? await this.deps.inventory.sudoPasswordFor(session.host.id)
      : null
    const command = session.host.becomeMethod === 'su' ? 'su -' : 'sudo -i'

    if (password) {
      let tail = ''
      const watch = (text: string): void => {
        tail = (tail + text).slice(-200)
        if (PASSWORD_PROMPT.test(tail)) {
          session.watchers.delete(watch)
          session.stream.write(`${password}\r`)
        }
      }
      session.watchers.add(watch)
      setTimeout(() => session.watchers.delete(watch), ROOT_PROMPT_MS)
    }
    session.stream.write(`${command}\r`)
    return 'sent'
  }

  /**
   * Teruskan port di server (misalnya panel web yang hanya mendengar di 127.0.0.1) ke port lokal
   * di komputer ini lewat SSH. Port lokal sama dengan port server bila masih kosong.
   */
  async openTunnel(hostId: string, remotePort: number): Promise<TunnelInfo> {
    const port = Math.trunc(Number(remotePort))
    if (!(port >= 1 && port <= 65535)) throw new Error(t('Port harus di antara 1 dan 65535.'))
    const existing = [...this.tunnels.values()].find(
      (t) => t.info.hostId === hostId && t.info.remotePort === port
    )
    if (existing) return existing.info

    const host = await this.deps.connector.findHost(hostId)
    const client = await this.deps.connector.connect(host)
    const sockets = new Set<Socket>()

    const server = createServer((socket) => {
      sockets.add(socket)
      socket.on('close', () => sockets.delete(socket))
      socket.on('error', () => undefined)
      client.forwardOut('127.0.0.1', socket.remotePort ?? 0, '127.0.0.1', port, (error, ch) => {
        if (error) {
          socket.destroy()
          return
        }
        ch.on('error', () => socket.destroy())
        socket.pipe(ch).pipe(socket)
      })
    })

    const listen = (local: number): Promise<number> =>
      new Promise((resolve, reject) => {
        server.once('error', reject)
        server.listen(local, '127.0.0.1', () => {
          server.off('error', reject)
          resolve((server.address() as AddressInfo).port)
        })
      })

    let localPort: number
    try {
      localPort = await listen(port).catch(() => listen(0))
    } catch (error) {
      client.end()
      throw new Error(t('Port lokal tidak bisa dibuka: {error}', { error: toMessage(error) }), {
        cause: error
      })
    }

    const info: TunnelInfo = {
      id: randomUUID(),
      hostId: host.id,
      hostName: host.name,
      remotePort: port,
      localPort,
      url: `http://127.0.0.1:${localPort}`
    }
    const tunnel: Tunnel = { info, client, server, sockets }
    this.tunnels.set(info.id, tunnel)
    client.on('close', () => {
      if (this.tunnels.delete(info.id)) {
        server.close()
        this.deps.events.emit(IpcChannels.terminal.tunnelClosed, info.id)
      }
    })
    return info
  }

  listTunnels(): TunnelInfo[] {
    return [...this.tunnels.values()].map((t) => t.info)
  }

  closeTunnel(id: string): void {
    const tunnel = this.tunnels.get(id)
    if (!tunnel) return
    this.tunnels.delete(id)
    for (const socket of tunnel.sockets) socket.destroy()
    tunnel.server.close()
    tunnel.client.end()
    this.deps.events.emit(IpcChannels.terminal.tunnelClosed, id)
  }

  closeAll(): void {
    for (const id of [...this.sessions.keys()]) this.close(id)
    for (const id of [...this.tunnels.keys()]) this.closeTunnel(id)
  }
}
