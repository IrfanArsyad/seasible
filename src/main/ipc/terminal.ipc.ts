import { clipboard } from 'electron'
import { IpcChannels } from '@shared/ipc'
import type { TerminalSize } from '@shared/types'
import type { TerminalService } from '../services/terminal.service'
import { handle } from './handle'

export function registerTerminalIpc(terminal: TerminalService): void {
  const ch = IpcChannels.terminal
  handle(ch.open, (hostId: string, size: TerminalSize) => terminal.open(String(hostId), size))
  handle(ch.list, () => terminal.list())
  handle(ch.write, (id: string, data: string) => terminal.write(String(id), String(data)))
  handle(ch.resize, (id: string, size: TerminalSize) => terminal.resize(String(id), size))
  handle(ch.close, (id: string) => terminal.close(String(id)))
  handle(ch.becomeRoot, (id: string) => terminal.becomeRoot(String(id)))
  handle(ch.openTunnel, (hostId: string, port: number) =>
    terminal.openTunnel(String(hostId), Number(port))
  )
  handle(ch.listTunnels, () => terminal.listTunnels())
  handle(ch.closeTunnel, (id: string) => terminal.closeTunnel(String(id)))
  // Clipboard sistem untuk salin/tempel di terminal; modul clipboard tidak ada lagi di preload.
  handle(ch.readClipboard, () => clipboard.readText())
  handle(ch.writeClipboard, (text: string) => clipboard.writeText(String(text)))
}
