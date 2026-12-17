import { IpcChannels } from '@shared/ipc'
import type { ContainerAction, DiskCleanup, InspectSection, ServiceAction } from '@shared/types'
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
  handle(ch.diskBrowse, (hostId: string, path: string) =>
    monitoring.diskBrowse(String(hostId), String(path))
  )
  handle(ch.diskAnalyze, (hostId: string, mount: string) =>
    monitoring.diskAnalyze(String(hostId), String(mount))
  )
  handle(ch.diskCleanup, (hostId: string, mount: string, action: DiskCleanup) =>
    monitoring.diskCleanup(String(hostId), String(mount), action)
  )
  handle(ch.processAction, (hostId: string, pid: number, force: boolean) =>
    monitoring.processAction(String(hostId), Number(pid), Boolean(force))
  )
  handle(ch.containerAction, (hostId: string, id: string, action: ContainerAction) =>
    monitoring.containerAction(String(hostId), String(id), action)
  )
}
