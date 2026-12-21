import type { AlertSettings, Host, HostMetrics } from '@shared/types'
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getFocusedWindow: () => ({}) },
  Notification: { isSupported: () => false }
}))

const { AlertService } = await import('./alert.service')

const config: AlertSettings = {
  enabled: true,
  intervalMinutes: 5,
  diskPercent: 90,
  memoryPercent: 95,
  telegram: { enabled: false, chatId: '', notifyRecovery: true }
}

const host = (id: string): Host => ({ id, name: id }) as Host

const metrics = (hostId: string, extra: Partial<HostMetrics> = {}): HostMetrics => ({
  hostId,
  status: 'online',
  collectedAt: '',
  durationMs: 1,
  failedServices: [],
  ...extra
})

type Setup = { service: InstanceType<typeof AlertService>; emitted: string[] }

function setup(hosts: Host[], first: HostMetrics[]): Setup {
  const emitted: string[] = []
  const snapshot = vi.fn(async () => first)
  const service = new AlertService({
    settings: {
      getSettings: async () => ({ alerts: config }),
      getTelegramToken: async () => null
    } as never,
    inventory: { listHosts: async () => hosts } as never,
    monitoring: { snapshot } as never,
    events: { emit: (channel: string) => emitted.push(channel) } as never,
    focus: () => undefined
  })
  return { service, emitted }
}

describe('AlertService.ingest', () => {
  it('menghapus masalah yang sudah beres dari hasil refresh Monitoring', async () => {
    const { service } = setup(
      [host('a'), host('b')],
      [
        metrics('a', { failedServices: ['x.service'] }),
        metrics('b', { failedServices: ['y.service'] })
      ]
    )
    await service.check()
    expect(service.list().map((a) => a.key)).toEqual(['a:service:x.service', 'b:service:y.service'])

    // Refresh hanya untuk host a: masalah host b dibiarkan.
    await service.ingest([metrics('a')])
    expect(service.list().map((a) => a.key)).toEqual(['b:service:y.service'])
  })

  it('mempertahankan waktu pertama terlihat dan memperbarui waktu cek', async () => {
    const { service } = setup([host('a')], [metrics('a', { failedServices: ['x.service'] })])
    await service.check()
    const [before] = service.list()
    expect(before.checkedAt).toBe(before.at)

    await new Promise((r) => setTimeout(r, 5))
    await service.ingest([metrics('a', { failedServices: ['x.service'] })])
    const [after] = service.list()
    expect(after.at).toBe(before.at)
    expect(after.checkedAt! > before.checkedAt!).toBe(true)
  })

  it('tidak langsung menyatakan server mati dari satu refresh yang gagal', async () => {
    const { service } = setup([host('a')], [metrics('a')])
    await service.check()
    await service.ingest([metrics('a', { status: 'offline', issue: 'network', error: 'timeout' })])
    expect(service.list()).toEqual([])
  })
})
