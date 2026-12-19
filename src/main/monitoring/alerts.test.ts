import type { AlertSettings, HostMetrics } from '@shared/types'
import { describe, expect, it } from 'vitest'
import { evaluateHost } from './alerts'

const config: AlertSettings = {
  enabled: true,
  intervalMinutes: 5,
  diskPercent: 90,
  memoryPercent: 95,
  telegram: { enabled: false, chatId: '', notifyRecovery: true }
}
const host = { id: 'h1', name: 'web' }
const online = (extra: Partial<HostMetrics>): HostMetrics => ({
  hostId: 'h1',
  status: 'online',
  collectedAt: '',
  durationMs: 1,
  ...extra
})

describe('evaluateHost', () => {
  it('tidak memberi tahu apa pun untuk server sehat', () => {
    const m = online({
      disks: [{ mount: '/', device: 'sda1', totalKb: 100, usedKb: 50 }],
      memory: { totalKb: 100, availableKb: 60, swapTotalKb: 0, swapFreeKb: 0 },
      failedServices: []
    })
    expect(evaluateHost(host, m, config)).toEqual([])
  })

  it('melaporkan disk, RAM, dan service gagal dengan kunci stabil', () => {
    const m = online({
      disks: [
        { mount: '/', device: 'sda1', totalKb: 100 * 1024 * 1024, usedKb: 93 * 1024 * 1024 },
        { mount: '/boot', device: 'sda2', totalKb: 100, usedKb: 10 }
      ],
      memory: { totalKb: 1000, availableKb: 30, swapTotalKb: 0, swapFreeKb: 0 },
      failedServices: ['nginx.service']
    })
    const alerts = evaluateHost(host, m, config)
    expect(alerts.map((a) => a.key)).toEqual(['h1:disk:/', 'h1:memory', 'h1:service:nginx.service'])
    expect(alerts[0].title).toBe('Disk / di web 93% terpakai')
    expect(alerts[0].prompt).toContain('@web')
  })

  it('melaporkan server tak terjangkau tetapi bukan masalah login', () => {
    const down = {
      ...online({}),
      status: 'offline' as const,
      issue: 'network' as const,
      error: 'timeout'
    }
    expect(evaluateHost(host, down, config)[0].kind).toBe('offline')
    const auth = { ...online({}), status: 'error' as const, issue: 'auth' as const }
    expect(evaluateHost(host, auth, config)).toEqual([])
  })

  it('membungkus nama host berspasi untuk mention', () => {
    const down = { ...online({}), status: 'offline' as const, error: 'x' }
    expect(evaluateHost({ id: 'h2', name: 'Server Kantor' }, down, config)[0].prompt).toContain(
      '@[Server Kantor]'
    )
  })
})
