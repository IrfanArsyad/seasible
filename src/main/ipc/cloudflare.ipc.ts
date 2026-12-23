import { IpcChannels } from '@shared/ipc'
import type {
  CloudflareDnsInput,
  CloudflareInstallRequest,
  CloudflareRouteInput,
  CloudflareZoneSettingKey
} from '@shared/types'
import type { CloudflareService } from '../services/cloudflare.service'
import { t } from '../app/locale'
import { handle } from './handle'

export function registerCloudflareIpc(cloudflare: CloudflareService): void {
  const ch = IpcChannels.cloudflare
  handle(ch.status, () => cloudflare.status())
  handle(ch.connect, (token: string) => cloudflare.connect(String(token ?? '')))
  handle(ch.disconnect, () => cloudflare.disconnect())
  handle(ch.selectAccount, (id: string) => cloudflare.selectAccount(String(id ?? '')))
  handle(ch.zones, () => cloudflare.zones())
  handle(ch.zone, (id: string) => cloudflare.zone(String(id ?? '')))
  handle(ch.listDns, (id: string) => cloudflare.listDns(String(id ?? '')))
  handle(ch.tunnelInsight, () => cloudflare.tunnelInsight())
  handle(ch.saveDns, (input: CloudflareDnsInput) => {
    if (!input || typeof input !== 'object') throw new Error(t('Data record tidak valid.'))
    return cloudflare.saveDns(input)
  })
  handle(ch.deleteDns, (zoneId: string, recordId: string) =>
    cloudflare.deleteDns(String(zoneId ?? ''), String(recordId ?? ''))
  )
  handle(ch.zoneSettings, (id: string) => cloudflare.zoneSettings(String(id ?? '')))
  handle(ch.setZoneSetting, (id: string, key: CloudflareZoneSettingKey, value: string | boolean) =>
    cloudflare.setZoneSetting(
      String(id ?? ''),
      key,
      typeof value === 'boolean' ? value : String(value)
    )
  )
  handle(ch.purgeCache, (id: string) => cloudflare.purgeCache(String(id ?? '')))
  handle(ch.tunnels, () => cloudflare.tunnels())
  handle(ch.createTunnel, (name: string) => cloudflare.createTunnel(String(name ?? '')))
  handle(ch.deleteTunnel, (id: string) => cloudflare.deleteTunnel(String(id ?? '')))
  handle(ch.routes, (id: string) => cloudflare.routes(String(id ?? '')))
  handle(ch.addRoute, (input: CloudflareRouteInput) =>
    cloudflare.addRoute({
      tunnelId: String(input?.tunnelId ?? ''),
      zoneId: String(input?.zoneId ?? ''),
      subdomain: String(input?.subdomain ?? ''),
      service: String(input?.service ?? ''),
      noTlsVerify: input?.noTlsVerify === true,
      overwriteDns: input?.overwriteDns === true
    })
  )
  handle(ch.removeRoute, (id: string, hostname: string, path?: string | null) =>
    cloudflare.removeRoute(
      String(id ?? ''),
      String(hostname ?? ''),
      typeof path === 'string' ? path : path === null ? null : undefined
    )
  )
  handle(ch.install, (request: CloudflareInstallRequest) =>
    cloudflare.install({
      tunnelId: String(request?.tunnelId ?? ''),
      limit: String(request?.limit ?? '')
    })
  )
}
