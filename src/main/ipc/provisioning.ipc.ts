import { IpcChannels } from '@shared/ipc'
import type { ProvisionRequest } from '@shared/types'
import type { ProvisioningService } from '../services/provisioning.service'
import { handle } from './handle'

export function registerProvisioningIpc(provisioning: ProvisioningService): void {
  const ch = IpcChannels.provisioning
  handle(ch.catalog, () => provisioning.catalog())
  handle(ch.preview, (request: ProvisionRequest) => provisioning.preview(request))
  handle(ch.run, (request: ProvisionRequest) => provisioning.run(request))
  handle(ch.saveAsPlaybook, (request: ProvisionRequest, name: string) =>
    provisioning.saveAsPlaybook(request, name)
  )
}
