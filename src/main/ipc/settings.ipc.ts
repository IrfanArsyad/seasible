import { IpcChannels } from '@shared/ipc'
import type { SettingsInput } from '@shared/types'
import type { ExecutorFactory } from '../ansible/executor-factory'
import { listWslDistros } from '../ansible/wsl-executor'
import type { InventoryService } from '../services/inventory.service'
import type { SettingsService } from '../services/settings.service'
import { handle } from './handle'

/** Password sudo milik host inventory yang sama dengan control node, bila tersimpan. */
async function controlNodeSudo(
  settings: SettingsService,
  inventory: InventoryService
): Promise<string | null> {
  const { executor, ssh } = await settings.getSettings()
  if (executor !== 'ssh') return null
  const host = (await inventory.listHosts()).find(
    (h) =>
      h.hasSudoPassword &&
      h.address === ssh.host &&
      (h.port || 22) === ssh.port &&
      (h.user || 'root') === ssh.username
  )
  return host ? inventory.sudoPasswordFor(host.id) : null
}

export function registerSettingsIpc(
  settings: SettingsService,
  executors: ExecutorFactory,
  inventory: InventoryService
): void {
  const ch = IpcChannels.settings
  handle(ch.get, () => settings.getView())
  handle(ch.save, (input: SettingsInput) => settings.save(input))
  handle(ch.testConnection, async () => {
    const missing = await settings.missingConfig()
    if (missing) return { ok: false, message: missing }
    return (await executors.create()).test()
  })
  handle(ch.installAnsible, async () => {
    await executors.ensureReady()
    return (await executors.create()).installAnsible(await controlNodeSudo(settings, inventory))
  })
  handle(ch.listWslDistros, () => listWslDistros())
}
