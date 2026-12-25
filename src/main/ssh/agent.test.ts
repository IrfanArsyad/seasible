import { mkdtempSync, rmSync } from 'node:fs'
import { createServer, type Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { utils } from 'ssh2'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { usableAgent } from './connect'
import { testKeyPair } from './test-key'

/** Jawaban SSH_AGENT_IDENTITIES_ANSWER (12) berisi key publik yang diberikan. */
function answer(keys: Buffer[]): Buffer {
  const length = (n: number): Buffer => {
    const out = Buffer.alloc(4)
    out.writeUInt32BE(n)
    return out
  }
  const body = Buffer.concat([
    Buffer.from([12]),
    length(keys.length),
    ...keys.flatMap((key) => [length(key.length), key, length(0)])
  ])
  return Buffer.concat([length(body.length), body])
}

// Windows memakai service OpenSSH, bukan soket di SSH_AUTH_SOCK.
describe.skipIf(process.platform === 'win32')('usableAgent', () => {
  let dir: string
  let server: Server
  const listen = async (keys: Buffer[]): Promise<string> => {
    const path = join(dir, 'agent.sock')
    server = createServer((socket) => socket.once('data', () => socket.write(answer(keys))))
    await new Promise<void>((resolve) => server.listen(path, resolve))
    vi.stubEnv('SSH_AUTH_SOCK', path)
    return path
  }

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'agent-'))
    vi.stubEnv('HOME', dir)
  })
  afterEach(() => {
    server.close()
    vi.unstubAllEnvs()
    rmSync(dir, { recursive: true, force: true })
  })

  it('agent tanpa key dianggap tidak ada', async () => {
    await listen([])
    expect(await usableAgent()).toBeUndefined()
  })

  it('agent yang memegang key dipakai', async () => {
    const key = utils.parseKey(testKeyPair().public)
    if (key instanceof Error) throw key
    const path = await listen([key.getPublicSSH()])
    expect(await usableAgent()).toBe(path)
  })
})
