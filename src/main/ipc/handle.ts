import { ipcMain } from 'electron'
import { toMessage } from '@shared/errors'
import type { IpcResult } from '@shared/ipc'

/**
 * Daftarkan handler IPC. Error dibungkus menjadi `IpcResult` agar pesan
 * sampai ke renderer dengan bersih, tanpa awalan "Error invoking remote method".
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function handle<Args extends any[], R>(
  channel: string,
  handler: (...args: Args) => R | Promise<R>
): void {
  ipcMain.handle(channel, async (_event, ...args): Promise<IpcResult<Awaited<R>>> => {
    try {
      return { ok: true, data: await handler(...(args as Args)) }
    } catch (error) {
      return { ok: false, error: toMessage(error) }
    }
  })
}
