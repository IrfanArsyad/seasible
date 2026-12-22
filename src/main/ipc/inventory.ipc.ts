import { IpcChannels } from '@shared/ipc'
import type { GroupInput, HostInput } from '@shared/types'
import type { InventoryService } from '../services/inventory.service'
import type { HostConnector } from '../ssh/host-connector'
import { handle } from './handle'

export function registerInventoryIpc(inventory: InventoryService, connector: HostConnector): void {
  const ch = IpcChannels.inventory
  handle(ch.testHost, (input: HostInput) => connector.test(input))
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
