import { IpcChannels } from '@shared/ipc'
import type { GroupInput, HostInput } from '@shared/types'
import type { InventoryService } from '../services/inventory.service'
import { handle } from './handle'

export function registerInventoryIpc(inventory: InventoryService): void {
  const ch = IpcChannels.inventory
  handle(ch.listHosts, () => inventory.listHosts())
  handle(ch.saveHost, (input: HostInput) => inventory.saveHost(input))
  handle(ch.deleteHost, (id: string) => inventory.deleteHost(id))
  handle(ch.setHostDisabled, (id: string, disabled: boolean) =>
    inventory.setHostDisabled(id, disabled)
  )
  handle(ch.importHosts, (inputs: HostInput[]) => inventory.importHosts(inputs))
  handle(ch.listGroups, () => inventory.listGroups())
  handle(ch.saveGroup, (input: GroupInput) => inventory.saveGroup(input))
  handle(ch.deleteGroup, (id: string) => inventory.deleteGroup(id))
  handle(ch.exportIni, () => inventory.exportIni())
}
