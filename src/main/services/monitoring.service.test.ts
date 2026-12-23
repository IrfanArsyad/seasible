import { EventEmitter } from 'node:events'
import type { Host } from '@shared/types'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MonitoringService } from './monitoring.service'

const SAMPLE = '@@cpu\ncpu 10 0 0 90 0 0 0 0\n@@cpu2\ncpu 20 0 0 180 0 0 0 0\n@@end\n'

/** Koneksi SSH tiruan: mencatat skrip yang dijalankan, dan menjawab setelah `delay`. */
class FakeClient extends EventEmitter {
  scripts: string[] = []
  ended = false
  delay = 0
  exec(_command: string, done: (error: undefined, stream: unknown) => void): void {
    const stream = Object.assign(new EventEmitter(), {
      stderr: new EventEmitter(),
      close: () => undefined,
      end: (script: string) => {
        this.scripts.push(script)
        setTimeout(() => {
          if (!this.ended) stream.emit('data', Buffer.from(`${SAMPLE}@@code 0\n`))
          stream.emit('close')
        }, this.delay)
      }
    })
    done(undefined, stream)
  }
  end(): void {
    this.ended = true
  }
}

const host = (id: string): Host => ({ id, name: id, address: id, port: 22, user: 'root' }) as Host

let hosts: Host[]
let clients: Record<string, FakeClient[]>
let service: MonitoringService

beforeEach(() => {
  vi.useFakeTimers()
  hosts = [host('a'), host('b')]
  clients = { a: [], b: [] }
  service = new MonitoringService({
    connector: {
      connect: async ({ id }: Host) => {
        const client = new FakeClient()
        clients[id].push(client)
        return client
      }
    } as never,
    inventory: { listHosts: async () => hosts, sudoPasswordFor: async () => null } as never,
    verifier: {} as never
  })
})
afterEach(() => {
  service.stop()
  vi.useRealTimers()
})

async function poll(...ids: string[]): Promise<void> {
  const result = service.snapshot(ids)
  await vi.advanceTimersByTimeAsync(10)
  expect((await result).map((m) => m.status)).toEqual(ids.map(() => 'online'))
}

describe('koneksi monitoring', () => {
  it('dipakai lagi setelah pindah halaman, dan akses sudo dicek ulang', async () => {
    await poll('a')
    await poll('a')
    service.release()
    await vi.advanceTimersByTimeAsync(20_000)
    await poll('a')
    await poll('a')

    expect(clients.a).toHaveLength(1)
    const checked = clients.a[0].scripts.map((s) => s.includes('@@sudo'))
    expect(checked).toEqual([true, false, true, false])
  })

  it('ditutup bila halaman ditinggalkan lebih lama', async () => {
    await poll('a')
    service.release()
    await vi.advanceTimersByTimeAsync(31_000)
    expect(clients.a[0].ended).toBe(true)
  })

  it('bertahan di antara dua refresh yang berjarak satu menit', async () => {
    await poll('a')
    await vi.advanceTimersByTimeAsync(65_000)
    await poll('a')
    expect(clients.a).toHaveLength(1)
  })

  it('host yang dihapus langsung diputus walau yang dipantau tinggal host lain', async () => {
    await poll('a', 'b')
    hosts = [host('b')]
    await poll('b')
    expect(clients.a[0].ended).toBe(true)
    expect(clients.b[0].ended).toBe(false)
  })

  it('aksi yang lama tidak diputus saat halaman ditinggalkan', async () => {
    await poll('a')
    clients.a[0].delay = 200_000
    const cleanup = service.diskCleanup('a', '/', 'journal')
    await vi.advanceTimersByTimeAsync(1_000)
    service.release()
    await vi.advanceTimersByTimeAsync(200_000)
    expect((await cleanup).ok).toBe(true)
    // Setelah selesai, koneksi yang menganggur tetap ditutup.
    await vi.advanceTimersByTimeAsync(91_000)
    expect(clients.a[0].ended).toBe(true)
  })
})
