import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import type { TerminalSession, TunnelInfo } from '@shared/types'
import { api } from '../api/client'
import { toast } from './toast.svelte'

export interface TerminalTab {
  session: TerminalSession
  term: Terminal
  fit: FitAddon
  /** Sesi SSH sudah selesai; tab tetap terbuka supaya isinya masih bisa dibaca. */
  closed: boolean
}

const THEME = {
  background: '#050912',
  foreground: '#e4e4e7',
  cursor: '#00deb7',
  selectionBackground: '#00deb740',
  black: '#18181b',
  brightBlack: '#52525b'
}

/**
 * Terminal yang terbuka disimpan di sini, bukan di komponen halaman, supaya sesi dan isinya
 * tetap ada saat pindah halaman lalu kembali.
 */
class TerminalStore {
  tabs = $state<TerminalTab[]>([])
  activeId = $state<string | null>(null)
  tunnels = $state<TunnelInfo[]>([])
  connecting = $state(false)

  private connected = false

  readonly active = $derived(this.tabs.find((t) => t.session.id === this.activeId) ?? null)

  /** Dengarkan event dari main process. Dipanggil sekali saat aplikasi dibuka. */
  connect(): () => void {
    if (this.connected) return () => undefined
    this.connected = true
    const offData = api.terminal.onData(({ id, data }) => this.find(id)?.term.write(data))
    const offExit = api.terminal.onExit(({ id, message }) => {
      const tab = this.find(id)
      if (!tab) return
      tab.closed = true
      tab.term.write(`\r\n\x1b[33m[seasible] ${message}\x1b[0m\r\n`)
    })
    const offTunnel = api.terminal.onTunnelClosed((id) => {
      this.tunnels = this.tunnels.filter((t) => t.id !== id)
    })
    void api.terminal.listTunnels().then((list) => (this.tunnels = list))
    return () => {
      offData()
      offExit()
      offTunnel()
      this.connected = false
    }
  }

  async open(hostId: string): Promise<void> {
    this.connecting = true
    const term = new Terminal({
      fontFamily: "'JetBrains Mono Variable', 'Cascadia Code', Consolas, monospace",
      fontSize: 13,
      lineHeight: 1.15,
      cursorBlink: true,
      scrollback: 5000,
      theme: THEME,
      allowProposedApi: false
    })
    const fit = new FitAddon()
    term.loadAddon(fit)

    try {
      const session = await api.terminal.open(hostId, { cols: 120, rows: 32 })
      const tab: TerminalTab = { session, term, fit, closed: false }
      term.onData((data) => {
        if (!this.find(session.id)?.closed) void api.terminal.write(session.id, data)
      })
      term.onResize(({ cols, rows }) => {
        if (!this.find(session.id)?.closed) void api.terminal.resize(session.id, { cols, rows })
      })
      this.tabs.push(tab)
      this.activeId = session.id
    } catch (error) {
      term.dispose()
      throw error
    } finally {
      this.connecting = false
    }
  }

  /** Tutup sesi SSH dan buang tabnya. */
  async close(id: string): Promise<void> {
    const tab = this.find(id)
    if (!tab) return
    if (!tab.closed) await api.terminal.close(id).catch(() => undefined)
    tab.term.dispose()
    this.tabs = this.tabs.filter((t) => t.session.id !== id)
    if (this.activeId === id) this.activeId = this.tabs.at(-1)?.session.id ?? null
  }

  async becomeRoot(id: string): Promise<void> {
    const result = await api.terminal.becomeRoot(id)
    if (result === 'already-root') toast.info('Terminal ini sudah login sebagai root.')
    this.find(id)?.term.focus()
  }

  async openTunnel(hostId: string, port: number): Promise<TunnelInfo> {
    const tunnel = await api.terminal.openTunnel(hostId, port)
    if (!this.tunnels.some((t) => t.id === tunnel.id)) this.tunnels.push(tunnel)
    return tunnel
  }

  async closeTunnel(id: string): Promise<void> {
    await api.terminal.closeTunnel(id)
    this.tunnels = this.tunnels.filter((t) => t.id !== id)
  }

  private find(id: string): TerminalTab | undefined {
    return this.tabs.find((t) => t.session.id === id)
  }
}

export const terminals = new TerminalStore()
