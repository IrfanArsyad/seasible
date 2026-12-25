import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Server, utils } from 'ssh2'
import type { HostInput } from '@shared/types'
import { parseProbe, testHostInput } from './host-test'
import { testKeyPair } from './test-key'

const SH = 'C:/Program Files/Git/usr/bin/sh.exe'
const shell = process.platform === 'win32' ? SH : '/bin/sh'
const fixtureDir = join(import.meta.dirname, '__fixtures__')

const base: HostInput = {
  name: 'web',
  address: '127.0.0.1',
  port: 22,
  user: 'deploy',
  groupIds: [],
  vars: {},
  notes: '',
  privateKeyPath: '',
  authMethod: 'password',
  becomeMethod: 'sudo'
}
const none = { passphrase: null, password: null, sudoPassword: null }

describe('parseProbe', () => {
  it('membaca keluaran skrip pemeriksaan', () => {
    const info = parseProbe(
      '@@hostname web-01\n@@os Ubuntu 24.04 LTS\n@@user deploy\n@@sudo password\n@@sudopw bad\n'
    )
    expect(info).toEqual({
      hostname: 'web-01',
      os: 'Ubuntu 24.04 LTS',
      user: 'deploy',
      sudo: 'password',
      sudoPasswordOk: false
    })
    expect(parseProbe('@@sudo aneh\n').sudo).toBeUndefined()
  })
})

describe('testHostInput', () => {
  it('isian tidak lengkap langsung dijawab tanpa koneksi', async () => {
    expect(await testHostInput({ ...base, address: ' ' }, none, null)).toMatchObject({
      ok: false,
      message: 'Isi alamat host dulu.'
    })
    expect(await testHostInput({ ...base, port: 70000 }, none, null)).toMatchObject({ ok: false })
    expect(await testHostInput(base, none, null)).toMatchObject({
      ok: false,
      issue: 'auth',
      message: expect.stringMatching(/password SSH belum diisi/)
    })
  })

  it('port tertutup dilaporkan sebagai masalah jaringan', async () => {
    const result = await testHostInput({ ...base, port: 1 }, { ...none, password: 'x' }, null)
    expect(result).toMatchObject({ ok: false, issue: 'network' })
  })

  // Server SSH sungguhan (ssh2) di proses test: login password dan key .ppk, lalu skrip
  // pemeriksaan dijalankan lewat sh.
  describe.skipIf(!existsSync(shell))('dengan server SSH lokal', () => {
    let server: Server
    let port = 0
    const dir = mkdtempSync(join(tmpdir(), 'host-test-'))
    const ppkPath = join(dir, 'server.ppk')
    writeFileSync(ppkPath, readFileSync(join(fixtureDir, 'ppk_rsa_enc.ppk')))
    const allowed = utils.parseKey(readFileSync(ppkPath, 'utf8'), 'node.js')

    beforeAll(async () => {
      const hostKey = testKeyPair().private
      server = new Server({ hostKeys: [hostKey] }, (client) => {
        client.on('error', () => undefined)
        client.on('authentication', (ctx) => {
          if (ctx.username !== 'deploy') return ctx.reject()
          if (ctx.method === 'password' && ctx.password === 'benar') return ctx.accept()
          if (ctx.method === 'publickey' && !(allowed instanceof Error)) {
            const key = Array.isArray(allowed) ? allowed[0] : allowed
            const same = Buffer.from(key.getPublicSSH()).equals(ctx.key.data)
            if (!same) return ctx.reject()
            if (!ctx.signature) return ctx.accept()
            return key.verify(ctx.blob!, ctx.signature, ctx.hashAlgo) ? ctx.accept() : ctx.reject()
          }
          ctx.reject()
        })
        client.on('ready', () => {
          client.on('session', (accept) => {
            accept().on('exec', (acceptExec, _reject, info) => {
              const stream = acceptExec()
              const child = spawn(shell, ['-c', info.command])
              stream.pipe(child.stdin)
              child.stdout.pipe(stream)
              child.stderr.pipe(stream.stderr)
              child.on('close', (code) => {
                stream.exit(code ?? 0)
                stream.end()
              })
            })
          })
        })
      })
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
      port = (server.address() as AddressInfo).port
    })

    afterAll(() => {
      server?.close()
      rmSync(dir, { recursive: true, force: true })
    })

    it('login password berhasil dan info server terbaca', async () => {
      const result = await testHostInput({ ...base, port }, { ...none, password: 'benar' }, null)
      expect(result.ok, result.message).toBe(true)
      expect(result.message).toMatch(/^Login berhasil/)
      expect(result.hostname).toBeTruthy()
      expect(result.user).toBeTruthy()
      expect(result.sudo).toBeDefined()
      expect(result.latencyMs).toBeGreaterThanOrEqual(0)
    })

    it('password salah ditolak dengan pesan yang jelas', async () => {
      const result = await testHostInput({ ...base, port }, { ...none, password: 'keliru' }, null)
      expect(result).toMatchObject({ ok: false, issue: 'auth' })
      expect(result.message).toMatch(/login ditolak/)
    })

    it('login dengan key PuTTY (.ppk) berpassphrase', async () => {
      const input = { ...base, port, authMethod: 'key' as const, privateKeyPath: ppkPath }
      const ok = await testHostInput(input, { ...none, passphrase: 'node.js' }, null)
      expect(ok.ok, ok.message).toBe(true)

      const locked = await testHostInput(input, none, null)
      expect(locked).toMatchObject({ ok: false, issue: 'passphrase' })
      const wrong = await testHostInput(input, { ...none, passphrase: 'salah' }, null)
      expect(wrong).toMatchObject({ ok: false, issue: 'passphrase' })
      expect(wrong.message).toMatch(/salah/)
    })
  })
})
