import type { AiMessage } from '@shared/types'
import { describe, expect, it } from 'vitest'
import { parseToolCalls, renderTranscript, ToolCallStream } from './text-tools'

const call = (id: string, name: string, args: object): AiMessage => ({
  role: 'assistant',
  content: null,
  tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }]
})

describe('parseToolCalls', () => {
  it('memisahkan teks dan beberapa tool call', () => {
    const msg = parseToolCalls(
      'Saya cek dulu.\n<tool_call>{"name":"list_hosts","arguments":{}}</tool_call>\n<tool_call>{"name":"read_file","arguments":{"host":"web","path":"/etc/hosts"}}</tool_call>'
    )
    expect(msg.content).toBe('Saya cek dulu.')
    expect(msg.tool_calls?.map((c) => c.function.name)).toEqual(['list_hosts', 'read_file'])
    expect(JSON.parse(msg.tool_calls![1].function.arguments)).toEqual({
      host: 'web',
      path: '/etc/hosts'
    })
  })

  it('menerima JSON dalam code fence dan mengabaikan blok rusak', () => {
    const msg = parseToolCalls(
      '<tool_call>```json\n{"name":"a","arguments":{}}\n```</tool_call><tool_call>bukan json</tool_call>'
    )
    expect(msg.tool_calls?.length).toBe(1)
    expect(msg.content).toBeNull()
  })
})

describe('ToolCallStream', () => {
  it('menahan awal tag yang terpotong lalu berhenti di tool call', () => {
    const s = new ToolCallStream()
    expect(s.push('Halo <tool')).toBe('Halo ')
    expect(s.push('_call>{"name":"x","arguments":{}}</tool_call>')).toBe('')
    expect(s.flush()).toBe('')
    expect(s.result().tool_calls?.[0].function.name).toBe('x')
  })

  it('mengeluarkan teks tertahan yang ternyata bukan tag', () => {
    const s = new ToolCallStream()
    expect(s.push('a <to')).toBe('a ')
    expect(s.flush()).toBe('<to')
  })
})

describe('renderTranscript', () => {
  const messages: AiMessage[] = [
    { role: 'user', content: 'cek server' },
    call('c1', 'server_facts', { host: 'web' }),
    { role: 'tool', tool_call_id: 'c1', content: 'os: Ubuntu' },
    { role: 'assistant', content: 'Ubuntu.' },
    { role: 'user', content: 'lalu?' }
  ]

  it('merender transkrip penuh dengan nama tool', () => {
    const out = renderTranscript(messages)
    expect(out.startsWith('Percakapan sejauh ini:')).toBe(true)
    expect(out).toContain('[Hasil tool server_facts]\nos: Ubuntu')
    expect(out.endsWith('Jawab pesan Pengguna terakhir sebagai Asisten.')).toBe(true)
  })

  it('hanya merender pesan baru untuk sesi yang dilanjutkan', () => {
    const out = renderTranscript(messages, { from: 4 })
    expect(out).not.toContain('cek server')
    expect(out).not.toContain('Percakapan sejauh ini')
    expect(out.startsWith('[Pengguna]\nlalu?')).toBe(true)
  })

  it('menempel konteks halaman hanya ke pesan pengguna terakhir', () => {
    const out = renderTranscript(messages, { context: 'Halaman: Inventory' })
    expect(out.match(/Halaman yang sedang dibuka/g)?.length).toBe(1)
    expect(out.indexOf('Halaman: Inventory')).toBeGreaterThan(out.indexOf('lalu?'))
  })

  it('memotong hasil tool lama saat dipadatkan', () => {
    const long: AiMessage[] = [{ role: 'user', content: 'mulai' }]
    for (let i = 0; i < 8; i++)
      long.push(call(`c${i}`, 'run_command', { i }), {
        role: 'tool',
        tool_call_id: `c${i}`,
        content: `hasil-${i} ${'x'.repeat(2000)}`
      })
    const out = renderTranscript(long, { compact: true })
    expect(out.match(/hasil lama dipotong/g)?.length).toBe(2)
    expect(out).toContain(`hasil-7 ${'x'.repeat(2000)}`)
    expect(out.endsWith('Lanjutkan sebagai Asisten berdasarkan hasil tool di atas.')).toBe(true)
  })
})
