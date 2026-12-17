import { IpcChannels } from '@shared/ipc'
import type { CloneRequest } from '@shared/types'
import type { CloneService } from '../services/clone.service'
import { handle } from './handle'

export function registerCloneIpc(clone: CloneService): void {
  const ch = IpcChannels.clone
  handle(ch.scan, (hostId: string) => clone.scan(String(hostId)))
  handle(ch.checkTarget, (hostId: string) => clone.checkTarget(String(hostId)))
  handle(ch.start, (request: CloneRequest) =>
    clone.start({
      sourceId: String(request?.sourceId ?? ''),
      targetId: String(request?.targetId ?? ''),
      items: Array.isArray(request?.items) ? request.items.map(String) : [],
      stopContainers: request?.stopContainers !== false
    })
  )
  handle(ch.cancel, () => clone.cancel())
  handle(ch.current, () => clone.current())
}
