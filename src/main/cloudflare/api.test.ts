import { describe, expect, it } from 'vitest'
import { CloudflareApi, type Fetcher } from './api'

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function fake(verifyOk: boolean): Fetcher {
  return (async (input: string | URL | Request) => {
    const url = String(input)
    if (url.endsWith('/user/tokens/verify'))
      return verifyOk
        ? json(200, { success: true, result: { status: 'active' } })
        : json(401, { success: false })
    return json(403, { success: false, errors: [{ code: 10000, message: 'Authentication error' }] })
  }) as Fetcher
}

describe('CloudflareApi', () => {
  it('menjelaskan token sah yang kurang izin', async () => {
    const api = new CloudflareApi('t', fake(true), 'https://cf.test')
    await expect(api.list('/zones/z/dns_records', 'membaca record DNS')).rejects.toThrow(
      /Token belum punya izin untuk membaca record DNS/
    )
  })

  it('membedakan token yang ditolak', async () => {
    const api = new CloudflareApi('t', fake(false), 'https://cf.test')
    const error = await api.request('GET', '/zones').catch((e: Error) => e)
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).not.toMatch(/Token belum punya izin/)
  })

  it('mengambil semua halaman daftar', async () => {
    const pages: Record<number, number[]> = { 1: [1, 2], 2: [3] }
    const fetcher = (async (input: string | URL | Request) => {
      const page = Number(new URL(String(input)).searchParams.get('page'))
      return json(200, { success: true, result: pages[page], result_info: { total_pages: 2 } })
    }) as Fetcher
    const api = new CloudflareApi('t', fetcher, 'https://cf.test')
    expect(await api.list<number>('/zones', 'zona')).toEqual([1, 2, 3])
  })

  it('endpoint yang mengabaikan page tidak membuat item kembar', async () => {
    let calls = 0
    const fetcher = (async () => {
      calls++
      return json(200, {
        success: true,
        result: [{ id: 'a' }, { id: 'b' }],
        result_info: { total_pages: 5 }
      })
    }) as Fetcher
    const api = new CloudflareApi('t', fetcher, 'https://cf.test')
    expect(await api.list<{ id: string }>('/accounts/x/cfd_tunnel', 'tunnel')).toEqual([
      { id: 'a' },
      { id: 'b' }
    ])
    expect(calls).toBe(2)
  })
})
