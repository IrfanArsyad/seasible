import { IpcChannels } from '@shared/ipc'
import type { CloudflareInstallRequest, CloudflareRouteInput } from '@shared/types'
import type { CloudflareService } from '../services/cloudflare.service'
import { handle } from './handle'

export function registerCloudflareIpc(cloudflare: CloudflareService): void {
  const ch = IpcChannels.cloudflare
  handle(ch.status, () => cloudflare.status())
  handle(ch.connect, (token: string) => cloudflare.connect(String(token ?? '')))
  handle(ch.disconnect, () => cloudflare.disconnect())
  handle(ch.selectAccount, (id: string) => cloudflare.selectAccount(String(id ?? '')))
  handle(ch.zones, () => cloudflare.zones())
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
  handle(ch.removeRoute, (id: string, hostname: string) =>
    cloudflare.removeRoute(String(id ?? ''), String(hostname ?? ''))
  )
  handle(ch.install, (request: CloudflareInstallRequest) =>
    cloudflare.install({
      tunnelId: String(request?.tunnelId ?? ''),
      limit: String(request?.limit ?? '')
    })
  )
}
