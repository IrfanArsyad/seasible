import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Client, ClientChannel } from 'ssh2'
import type { Host, HostFixJob, SecurityFixId } from '@shared/types'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { hasTestShell, posixPath, startTestServer, type TestServer } from '../files/ssh-test-server'
import { FixLog } from '../monitoring/fix-script'
import { parseUpdates, sections } from '../monitoring/inspect'
import { HostFixService } from './host-fix.service'

const host = (extra: Partial<Host> = {}): Host =>
  ({ id: 'h1', name: 'uji', user: 'deploy', port: 22, authMethod: 'password', ...extra }) as Host

const UPGRADED = '3 upgraded, 1 newly installed, 0 to remove and 2 not upgraded.'

describe('FixLog', () => {
  it('membaca langkah dan output walau potongannya terpotong di mana saja', () => {
    const text = [
      '@@root 1',
      '@@age 65',
      '@@plan updates reboot',
      '',
      '@@step updates',
      'Hit:1 http://contoh stable InRelease',
      '',
      '@@waiting',
      'Setting up libssl3',
      UPGRADED,
      '',
      '@@done updates 0',
      '',
      '@@step reboot',
      '',
      '@@done reboot 0',
      '',
      '@@end 0',
      ''
    ].join('\n')
    for (const size of [1, 7, 1000]) {
      const log = new FixLog()
      for (let i = 0; i < text.length; i += size) log.feed(text.slice(i, i + size))
      expect(log.end).toBe('success')
      expect(log.ageSeconds).toBe(65)
      expect(log.waiting).toBe(false)
      expect(log.steps).toEqual([
        { id: 'updates', status: 'success', note: '4 paket terpasang.' },
        { id: 'reboot', status: 'success', note: '' }
      ])
      expect(log.output).not.toContain('@@')
      expect(log.output).toContain('Setting up libssl3')
    }
  })

  const failed = (output: string, code = 100): string => {
    const log = new FixLog()
    log.feed(`@@plan updates\n@@step updates\n${output}\n@@done updates ${code}\n@@end 1\n`)
    expect(log.end).toBe('failed')
    return log.steps[0].note
  }

  it('menjelaskan penyebab gagal dalam kalimat biasa', () => {
    expect(failed('E: Write error - write (28: No space left on device)')).toContain(
      'Disk server penuh'
    )
    expect(failed("Err:1 http://x Temporary failure resolving 'x'")).toContain(
      'tidak bisa mengunduh'
    )
    expect(failed('W: GPG error: http://x: NO_PUBKEY ABC')).toContain('Kunci salah satu repo')
    expect(failed('dpkg: error processing package nginx (--configure):')).toContain('Paket nginx')
    // Repo pihak ketiga yang mati tidak menutupi penyebab sebenarnya.
    expect(
      failed(
        'Could not connect to dl.x.com:443\ndpkg: error processing package nginx (--configure):'
      )
    ).toContain('Paket nginx')
    expect(failed('', 96)).toContain('dimatikan lagi')
    expect(failed('E: Sesuatu yang lain')).toBe('E: Sesuatu yang lain')
    expect(failed('tanpa petunjuk', 7)).toContain('exit code 7')
    expect(failed('', 91)).toContain('Belum didukung')
  })
})

describe('parseUpdates', () => {
  const parse = (text: string): ReturnType<typeof parseUpdates> => parseUpdates(sections(text))

  it('apt: yang ditahan tidak dihitung sebagai pembaruan', () => {
    expect(
      parse(
        [
          '@@pm apt',
          '@@updates',
          'libssl3/jammy-security 3.0.2-2 amd64 [upgradable from: 3.0.2-1]',
          'linux-image-generic/jammy-updates 6.8 amd64 [upgradable from: 6.7]',
          'tzdata/jammy-updates 2 all [upgradable from: 1]',
          '@@sim',
          'Inst libssl3 [3.0.2-1] (3.0.2-2 Ubuntu:22.04/jammy-security [amd64])',
          'Inst linux-image-6.8 (6.8 Ubuntu:22.04/jammy-updates [amd64])',
          'Inst linux-image-generic [6.7] (6.8 Ubuntu:22.04/jammy-updates [amd64])',
          '2 upgraded, 1 newly installed, 0 to remove and 1 not upgraded.'
        ].join('\n')
      )
    ).toEqual({
      packageManager: 'apt',
      updates: ['libssl3', 'linux-image-generic'],
      securityUpdates: 1,
      heldUpdates: 1
    })
  })

  it('apt: simulasi gagal memakai daftar biasa', () => {
    expect(
      parse('@@pm apt\n@@updates\ncurl/jammy-security 2 amd64 [upgradable from: 1]\n@@sim\n')
    ).toEqual({ packageManager: 'apt', updates: ['curl'], securityUpdates: 1 })
  })

  it('apt: daftar paket yang lama tidak dianggap sudah terbaru', () => {
    const now = 1_800_000_000
    const read = (lists: number, days: number): number | undefined =>
      parse(
        `@@pm apt\n@@updates\n@@sim\n0 upgraded, 0 newly installed\n@@lists\n${lists}\n${now - days * 86_400}\n${now}\n`
      ).updatesStaleDays
    expect(read(8, 1)).toBeUndefined()
    expect(read(8, 90)).toBe(90)
    expect(read(0, 0)).toBe(-1)
    expect(
      parse('@@pm apt\n@@updates\n@@sim\n0 upgraded, 0 newly installed\n@@lists\n').updatesStaleDays
    ).toBeUndefined()
  })

  it('dnf: paket pengganti bukan update, dan gagal membaca bukan berarti terbaru', () => {
    const rows = 'kernel.x86_64   5.14.0-2   baseos\nObsoleting Packages\nfoo.noarch  2  repo\n'
    expect(parse(`@@pm dnf\n@@updates\n${rows}@@pmcode 100\n`)).toMatchObject({
      packageManager: 'dnf',
      updates: ['kernel.x86_64'],
      updatesUnknown: false
    })
    expect(parse('@@pm dnf\n@@updates\n@@pmcode 0\n')).toMatchObject({
      updates: [],
      updatesUnknown: false
    })
    expect(parse('@@pm dnf\n@@updates\n@@pmcode 1\n').updatesUnknown).toBe(true)
    expect(parse('').updatesUnknown).toBe(true)
  })
})

describe.skipIf(!hasTestShell)('HostFixService', () => {
  let dir: string
  let state: string
  let server: TestServer
  let service: HostFixService
  let events: HostFixJob[]

  /** Perintah tiruan di server: mencatat argumennya, lalu menjalankan `body`. */
  const shim = (name: string, body: string): void => {
    const path = join(dir, 'bin', name)
    writeFileSync(
      path,
      `#!/bin/sh\nS='${posixPath(state)}'\necho "${name} $*" >>"$S/calls"\n${body}\n`
    )
    chmodSync(path, 0o755)
  }
  const calls = (): string =>
    existsSync(join(state, 'calls')) ? readFileSync(join(state, 'calls'), 'utf8') : ''
  const flag = (name: string): void => writeFileSync(join(state, name), '')

  const create = (target = server): HostFixService =>
    new HostFixService({
      inventory: { sudoPasswordFor: async () => null },
      connector: { connect: () => target.connect(), findHost: async (id) => host({ id }) },
      events: { emit: (_channel, payload) => events.push(payload as HostFixJob) },
      retryMs: Array.from({ length: 40 }, () => 100),
      busyMs: 100
    })

  /** UFW tiruan; `rules` adalah aturan yang benar-benar termuat di kernel. */
  const firewallShims = (rules?: string): void => {
    shim(
      'ufw',
      `case "$*" in *enable) touch "$S/nyala";; *disable) rm -f "$S/nyala";; status*) [ -f "$S/nyala" ] && echo 'Status: active' || echo 'Status: inactive';; esac`
    )
    shim(
      'iptables',
      rules ??
        `[ "$2" = ufw-user-input ] && sed -n 's|^ufw allow \\([0-9]*\\)/tcp|-A ufw-user-input -p tcp -m tcp --dport \\1 -j ACCEPT|p' "$S/calls"; exit 0`
    )
  }

  const finished = async (id = 'h1'): Promise<HostFixJob> => {
    await expect
      .poll(() => events.findLast((job) => job.hostId === id)?.status, { timeout: 20_000 })
      .not.toBe('running')
    return events.findLast((job) => job.hostId === id)!
  }

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'seasible-fix-'))
    mkdirSync(join(dir, 'home'))
    server = await startTestServer(join(dir, 'bin'), Infinity, join(dir, 'home'))
    state = join(dir, 'state')
    shim('dpkg', '')
    shim('systemctl', '')
    shim('shutdown', '')
    shim('reboot', '')
    // Jeda di skrip dipersingkat supaya tes tidak menunggu sungguhan.
    writeFileSync(
      join(dir, 'bin', 'sleep'),
      '#!/bin/sh\nif [ -x /usr/bin/sleep ]; then exec /usr/bin/sleep 0.1; fi\nexec /bin/sleep 0.1\n'
    )
    chmodSync(join(dir, 'bin', 'sleep'), 0o755)
  })
  beforeEach(() => {
    rmSync(state, { recursive: true, force: true })
    mkdirSync(state)
    events = []
    service = create()
    shim(
      'apt-get',
      `case "$*" in *update) echo 'Hit:1 http://contoh stable InRelease';; *upgrade) echo 'Setting up libssl3'; echo '${UPGRADED}';; esac`
    )
  })
  afterEach(() => service.dispose())
  afterAll(() => {
    server?.close()
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  })

  it('memperbarui paket tanpa bertanya dan melaporkan hasilnya', async () => {
    const first = await service.start('h1', ['updates'])
    expect(first).toMatchObject({ status: 'running', steps: [{ id: 'updates' }] })
    await expect(service.start('h1', ['updates'])).rejects.toThrow('masih berjalan')
    const job = await finished()
    expect(job).toMatchObject({
      status: 'success',
      steps: [{ id: 'updates', status: 'success', note: '4 paket terpasang.' }]
    })
    expect(job.output).toContain('Setting up libssl3')
    expect(calls()).toMatch(/apt-get .*--force-confdef .*--force-confold .*update\n/)
    expect(calls()).toContain('dpkg --configure -a')
    service.dismiss('h1')
    expect(service.list()).toEqual([])
  })

  it('tetap berjalan saat koneksi putus, lalu hasilnya terbaca setelah tersambung lagi', async () => {
    shim(
      'apt-get',
      `case "$*" in *update) echo 'Hit:1 http://contoh';; *upgrade) echo 'Mengunduh...'; while [ ! -f "$S/lanjut" ]; do sleep 1; done; echo '${UPGRADED}'; esac`
    )
    await service.start('h1', ['updates'])
    await expect.poll(() => events.at(-1)?.output, { timeout: 15_000 }).toContain('Mengunduh')
    server.dropAll()
    await expect
      .poll(() => events.some((job) => job.phase === 'reconnecting'), { timeout: 10_000 })
      .toBe(true)
    flag('lanjut')
    const job = await finished()
    expect(job.status).toBe('success')
    // Dibaca ulang dari awal, bukan disambung dua kali.
    expect(job.output.match(/Mengunduh/g)).toHaveLength(1)
    expect(calls().match(/ upgrade\n/g)).toHaveLength(1)
  })

  it('diikuti lagi setelah aplikasi dibuka ulang, tanpa menjalankan dua kali', async () => {
    shim(
      'apt-get',
      `case "$*" in *upgrade) while [ ! -f "$S/lanjut" ]; do sleep 1; done; echo '${UPGRADED}'; esac`
    )
    await service.start('h1', ['updates'])
    await expect.poll(calls, { timeout: 15_000 }).toContain(' upgrade\n')
    service.dispose()
    service = create()
    expect(await service.resume('h1')).toMatchObject({ status: 'running', steps: [] })
    await expect.poll(() => events.at(-1)?.steps[0]?.status, { timeout: 10_000 }).toBe('running')
    flag('lanjut')
    expect((await finished()).steps).toMatchObject([{ id: 'updates', status: 'success' }])
    expect(calls().match(/ upgrade\n/g)).toHaveLength(1)
  })

  it('menunggu proses apt lain selesai', async () => {
    shim(
      'apt-get',
      `case "$*" in *upgrade) if [ ! -f "$S/bebas" ]; then echo 'E: Could not get lock /var/lib/dpkg/lock-frontend. It is held by process 1 (unattended-upgr)'; exit 100; fi; echo '${UPGRADED}';; esac`
    )
    await service.start('h1', ['updates'])
    await expect
      .poll(() => calls().match(/ upgrade\n/g)?.length ?? 0, { timeout: 15_000 })
      .toBeGreaterThan(3)
    // Tetap tertulis menunggu walau sudah dicoba beberapa kali.
    await expect.poll(() => events.at(-1)?.phase, { timeout: 5_000 }).toBe('waiting')
    flag('bebas')
    expect((await finished()).status).toBe('success')
  })

  it('satu repo rusak tidak menggagalkan yang lain, tetapi server tanpa internet gagal', async () => {
    shim(
      'apt-get',
      `case "$*" in *update) echo 'Hit:1 http://a'; echo 'Err:2 http://b'; exit 100;; *upgrade) echo '${UPGRADED}';; esac`
    )
    await service.start('h1', ['updates'])
    expect((await finished()).steps[0]).toMatchObject({
      status: 'success',
      note: '4 paket terpasang. Sebagian repo tidak bisa diambil, jadi paket dari sana belum diperbarui.'
    })
    service.dismiss('h1')
    events = []
    shim(
      'apt-get',
      `case "$*" in *update) echo "W: Failed to fetch http://a  Temporary failure resolving 'a'";; *upgrade) echo '0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.';; esac`
    )
    await service.start('h1', ['updates'])
    const job = await finished()
    expect(job.status).toBe('failed')
  })

  it('langkah gagal: yang lain tetap dikerjakan, tetapi server tidak di-restart', async () => {
    shim('apt-get', `case "$*" in *upgrade) echo 'E: No space left on device'; exit 100;; esac`)
    shim('fail2ban-client', 'echo "Status for the jail: sshd"')
    await service.start('h1', ['reboot', 'fail2ban', 'updates'])
    const job = await finished()
    expect(job.status).toBe('failed')
    expect(job.steps.map((s) => [s.id, s.status])).toEqual([
      ['updates', 'failed'],
      ['fail2ban', 'success'],
      ['reboot', 'failed']
    ])
    expect(job.steps[0].note).toContain('Disk server penuh')
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(calls()).not.toMatch(/systemctl reboot|shutdown|^reboot/m)
  })

  it('firewall: port SSH dan port yang sedang dipakai tetap terbuka', async () => {
    shim('sshd', `[ "$1" = -T ] && echo 'port 2222'`)
    shim(
      'ss',
      `cat <<'X'
tcp LISTEN 0 128 0.0.0.0:2222 0.0.0.0:*
tcp LISTEN 0 128 [::]:1883 [::]:*
tcp LISTEN 0 128 127.0.0.1:5432 0.0.0.0:*
tcp LISTEN 0 128 [::1]:6379 [::]:*
udp UNCONN 0 0 127.0.0.53%lo:53 0.0.0.0:*
udp UNCONN 0 0 *:51820 *:*
X`
    )
    firewallShims()
    await service.start('h1', ['firewall'])
    expect((await finished()).status).toBe('success')
    expect(calls()).not.toContain('--force disable')
    const allowed = [...calls().matchAll(/^ufw allow (\S+)$/gm)].map((m) => m[1])
    expect([...new Set(allowed)].sort()).toEqual(
      ['1883/tcp', '22/tcp', '2222/tcp', '443/tcp', '51820/udp', '80/tcp'].sort()
    )
    expect(calls().indexOf('--force enable')).toBeGreaterThan(calls().lastIndexOf('ufw allow'))
  })

  it('firewall yang hanya termuat separuh dimatikan lagi', async () => {
    shim('sshd', `[ "$1" = -T ] && echo 'port 22'`)
    shim('ss', `echo 'tcp LISTEN 0 128 0.0.0.0:22 0.0.0.0:*'`)
    firewallShims('')
    await service.start('h1', ['firewall'])
    const job = await finished()
    expect(job.status).toBe('failed')
    expect(job.steps[0].note).toContain('dimatikan lagi')
    expect(calls().indexOf('--force disable')).toBeGreaterThan(calls().indexOf('--force enable'))
  })

  it.each([
    ['firewalld', 'systemctl', `[ "$1 $2" = 'is-active firewalld' ] && echo active; exit 0`],
    [
      'nftables',
      'nft',
      `printf 'table inet f {\\n\\tchain c {\\n\\t\\ttype filter hook input priority filter; policy drop;\\n\\t}\\n}\\n'`
    ],
    ['iptables', 'iptables', `echo '-A INPUT -j REJECT --reject-with icmp-host-prohibited'`]
  ])('UFW tidak dinyalakan di atas firewall lain: %s', async (name, command, body) => {
    firewallShims()
    shim(command, body)
    try {
      await service.start('h1', ['firewall'])
      const job = await finished()
      expect(job.steps[0].note).toContain('Firewall lain sudah aktif')
      expect(job.output).toContain(name)
      expect(calls()).not.toContain('--force enable')
    } finally {
      if (command === 'systemctl') shim('systemctl', '')
      else rmSync(join(dir, 'bin', command))
    }
  })

  it('UFW tidak dinyalakan bila akan memutus VRRP', async () => {
    firewallShims()
    shim('ss', `case "$1" in -w*) echo 'UNCONN 0 0 0.0.0.0:112 0.0.0.0:*';; esac`)
    await service.start('h1', ['firewall'])
    expect((await finished()).steps[0].note).toContain('VRRP')
    expect(calls()).not.toContain('--force enable')
  })

  it('perbaikan lain masih berjalan di server: menunggu, lalu yang diminta tetap dikerjakan', async () => {
    shim(
      'apt-get',
      `case "$*" in *upgrade) while [ ! -f "$S/lanjut" ]; do sleep 1; done; echo '${UPGRADED}'; esac`
    )
    shim('fail2ban-client', 'echo "Status for the jail: sshd"')
    const other = create()
    try {
      await other.start('h2', ['updates'])
      await expect.poll(calls, { timeout: 15_000 }).toContain(' upgrade\n')
      await service.start('h1', ['fail2ban'])
      await expect
        .poll(() => events.findLast((job) => job.hostId === 'h1')?.phase, { timeout: 15_000 })
        .toBe('waiting')
      flag('lanjut')
      const job = await finished('h1')
      expect(job).toMatchObject({
        status: 'success',
        steps: [{ id: 'fail2ban', status: 'success' }]
      })
      expect(calls()).toContain('fail2ban-client status sshd')
    } finally {
      other.dispose()
      rmSync(join(dir, 'bin', 'fail2ban-client'))
    }
  })

  it.each([
    ['sudah berjalan', true],
    ['belum sempat jalan', false]
  ])('koneksi putus sebelum server menjawab: %s', async (_name, launched) => {
    let first = true
    const cut = async (): Promise<Client> => {
      const client = await server.connect()
      const exec = client.exec.bind(client) as (
        command: string,
        done: (error: Error | undefined, stream: ClientChannel) => void
      ) => Client
      client.exec = ((command: string, done: Parameters<typeof exec>[1]) =>
        exec(first && !launched ? 'cat >/dev/null' : command, (error, stream) => {
          if (first) {
            first = false
            const emit = stream.emit.bind(stream) as (name: string, ...args: unknown[]) => boolean
            stream.emit = (name: string, ...args: unknown[]) =>
              name !== 'data' && emit(name, ...args)
          }
          done(error, stream)
        })) as typeof client.exec
      return client
    }
    service.dispose()
    service = create({ ...server, connect: cut })
    rmSync(join(dir, 'home', 'seasible-fix'), { recursive: true, force: true })
    await service.start('h1', ['updates'])
    const job = await finished()
    if (launched) expect(job).toMatchObject({ status: 'success', steps: [{ id: 'updates' }] })
    else expect(job.message).toContain('putus sebelum perbaikan dimulai')
    expect(calls().match(/ upgrade\n/g) ?? []).toHaveLength(launched ? 1 : 0)
  })

  it('restart server dikirim setelah hasilnya tercatat', async () => {
    await service.start('h1', ['reboot'])
    const job = await finished()
    expect(job).toMatchObject({ status: 'success' })
    expect(job.message).toContain('sedang restart')
    await expect.poll(calls, { timeout: 5_000 }).toContain('systemctl reboot')
  })

  it('tanpa akses root: tidak menjalankan apa pun dan menawarkan pengaturan root', async () => {
    const plain = await startTestServer(undefined, Infinity, join(dir, 'home'))
    try {
      service.dispose()
      service = create(plain)
      await service.start('h1', ['updates'])
      expect(await finished()).toMatchObject({ status: 'failed', needsRoot: true })
      expect(calls()).toBe('')
    } finally {
      plain.close()
    }
  })

  it('menolak perbaikan yang akan mengunci Seasible sendiri', async () => {
    const root = new HostFixService({
      inventory: { sudoPasswordFor: async () => null },
      connector: { connect: () => server.connect(), findHost: async () => host({ user: 'root' }) },
      events: { emit: () => undefined }
    })
    await expect(root.start('h1', ['ssh-root'])).rejects.toThrow('mengunci diri sendiri')
    await expect(root.start('h1', ['ngawur' as SecurityFixId])).rejects.toThrow('Pilih minimal')
  })
})
