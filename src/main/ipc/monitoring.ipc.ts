import { IpcChannels } from '@shared/ipc'
import type {
  ContainerAction,
  DiskCleanup,
  InspectSection,
  SecurityFixId,
  ServiceAction
} from '@shared/types'
import type { AlertService } from '../services/alert.service'
import type { HostFixService } from '../services/host-fix.service'
import type { MonitoringService } from '../services/monitoring.service'
import { handle } from './handle'

export function registerMonitoringIpc(
  monitoring: MonitoringService,
  alerts: AlertService,
  fixes: HostFixService
): void {
  const ch = IpcChannels.monitoring
  handle(ch.snapshot, async (hostIds: string[]) => {
    const metrics = await monitoring.snapshot(Array.isArray(hostIds) ? hostIds.map(String) : [])
    // Daftar masalah ikut segar setiap kali halaman Monitoring refresh.
    void alerts.ingest(metrics).catch(() => undefined)
    return metrics
  })
  handle(ch.release, () => monitoring.release())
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
  handle(ch.fixes, () => fixes.list())
  handle(ch.startFix, (hostId: string, ids: SecurityFixId[]) =>
    fixes.start(String(hostId), Array.isArray(ids) ? ids : [])
  )
  handle(ch.resumeFix, (hostId: string) => fixes.resume(String(hostId)))
  handle(ch.dismissFix, (hostId: string) => fixes.dismiss(String(hostId)))
}
