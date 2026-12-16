import { IpcChannels } from '@shared/ipc'
import type { ContainerAction, InspectSection, ServiceAction } from '@shared/types'
import type { MonitoringService } from '../services/monitoring.service'
import { handle } from './handle'

export function registerMonitoringIpc(monitoring: MonitoringService): void {
  const ch = IpcChannels.monitoring
  handle(ch.snapshot, (hostIds: string[]) =>
    monitoring.snapshot(Array.isArray(hostIds) ? hostIds.map(String) : [])
  )
  handle(ch.stop, () => monitoring.stop())
  handle(ch.forgetHostKey, (hostId: string) => monitoring.forgetHostKey(String(hostId)))
  handle(ch.serviceAction, (hostId: string, unit: string, action: ServiceAction) =>
    monitoring.serviceAction(String(hostId), String(unit), action)
  )
  handle(ch.inspect, (hostId: string, section: InspectSection) =>
    monitoring.inspect(String(hostId), section)
  )
  handle(ch.diskUsage, (hostId: string, path: string) =>
    monitoring.diskUsage(String(hostId), String(path))
  )
  handle(ch.processAction, (hostId: string, pid: number, force: boolean) =>
    monitoring.processAction(String(hostId), Number(pid), Boolean(force))
  )
  handle(ch.containerAction, (hostId: string, id: string, action: ContainerAction) =>
    monitoring.containerAction(String(hostId), String(id), action)
  )
}
