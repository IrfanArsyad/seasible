import { randomBytes, createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { Header, list } from 'tar'
import { runRoot, sq } from '../clone/remote'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { CHUNK_SIZE, stageName, type Session } from './chunks'
import { partPathFor, receiveFile, statRemote } from './download'
import {
  cleanName,
  cleanRemotePath,
  isProtectedPath,
  listDir,
  makeDir,
  parseListing,
  readText,
  removePaths,
  removeScript,
  renamePath,
  writeText
} from './remote-fs'
import { packFolder, unpackArchive } from './local-archive'
import { hasTestShell, posixPath, startTestServer, type TestServer } from './ssh-test-server'
import { probeUpload, sendFile } from './upload'

describe('parseListing', () => {
  it('membaca kepala dan entri berpemisah NUL, termasuk nama aneh dan symlink', () => {
    const out =
      '@@user deploy\n@@home /home/deploy\n@@path /srv\n@@entries\n' +
      'd\td\t4096\t1700000000.5\t755\tdeploy\tdeploy\tapp\t\0' +
      'f\tf\t12\t1700000001.0\t644\troot\troot\tnama\tber tab\t\0' +
      'l\td\t7\t1700000002\t777\troot\troot\tcurrent\t/srv/app\0' +
      'l\tN\t5\t1700000003\t777\troot\troot\trusak\t/hilang\0'
    const listing = parseListing(out, null)
    expect(listing).toMatchObject({
      status: 'ok',
      path: '/srv',
      user: 'deploy',
      home: '/home/deploy'
    })
    expect(listing.entries.map((e) => [e.name, e.type, e.target])).toEqual([
      ['app', 'dir', undefined],
      ['nama\tber tab', 'file', undefined],
      ['current', 'link', 'dir'],
      ['rusak', 'link', 'broken']
    ])
    expect(listing.entries[0]).toMatchObject({
      path: '/srv/app',
      size: 4096,
      modified: 1700000000500,
      mode: '755'
    })
    expect(listing.entries[2].linkTo).toBe('/srv/app')
  })

  it('folder yang diminta tidak pernah diganti path dari server', () => {
    // dash mencetak "/srv/app\new" sebagai "/srv/app" + baris baru.
    const out = '@@path /srv/app\new\n@@entries\nf\tf\t1\t1\t644\troot\troot\ta.txt\t\0'
    expect(parseListing(out, '/srv/app\\new').entries[0].path).toBe('/srv/app\\new/a.txt')
  })

  it('nama bukan UTF-8 dan waktu rusak tetap bisa ditampilkan, tetapi tidak bisa diolah', () => {
    const bad = 'f\tf\t1\t9000000000000\t644\troot\troot\tcaf\ufffd.txt\t\0'
    const { entries } = parseListing(`@@entries\n${bad}${bad}`, '/srv')
    expect(entries.map((e) => [e.unsupported, e.modified])).toEqual([
      [true, 0],
      [true, 0]
    ])
    expect(entries[0].path).not.toBe(entries[1].path)
    for (const e of entries) expect(() => cleanRemotePath(e.path)).toThrow(/UTF-8/)
  })

  it('status khusus dan path root', () => {
    expect(parseListing('@@path /nope\n@@missing\n', '/nope').status).toBe('missing')
    expect(parseListing('@@denied\n', '/root').status).toBe('denied')
    const root = parseListing('@@path /\n@@entries\nd\td\t1\t1\t755\troot\troot\tetc\t\0', '/')
    expect(root.entries[0].path).toBe('/etc')
  })
})

describe('validasi path', () => {
  it('path absolut dinormalkan, nama satu komponen', () => {
    expect(cleanRemotePath('/srv//app/../www/')).toBe('/srv/www')
    expect(cleanRemotePath('/')).toBe('/')
    expect(() => cleanRemotePath('srv')).toThrow()
    // Spasi atau baris baru di ujung adalah bagian nama, bukan sesuatu yang dirapikan.
    for (const path of ['/srv/backup ', '/srv/app/ ', '/srv/x\u00a0', '/srv/Icon\r'])
      expect(cleanRemotePath(path)).toBe(path)
    expect(cleanName(' baru.txt ')).toBe('baru.txt')
    expect(() => cleanName('a/b')).toThrow()
    expect(() => cleanName('..')).toThrow()
  })

  it('folder sistem dilindungi dari hapus dan ganti nama', () => {
    for (const path of ['/', '/etc', '/home', '/var/lib', '/usr/local'])
      expect(isProtectedPath(path)).toBe(true)
    for (const path of ['/etc/nginx', '/home/deploy', '/var/www', '/srv/app'])
      expect(isProtectedPath(path)).toBe(false)
  })
})

describe.skipIf(!hasTestShell)('dengan server SSH lokal', () => {
  let server: TestServer
  const dir = mkdtempSync(join(tmpdir(), 'files-test-'))
  const remoteRoot = join(dir, 'server')
  const localRoot = join(dir, 'local')
  mkdirSync(remoteRoot)
  mkdirSync(localRoot)
  const remote = posixPath(remoteRoot)
  const signal = new AbortController().signal

  const connect = async (): Promise<Session> => ({
    client: await server.connect(),
    password: null,
    asRoot: false
  })

  beforeAll(async () => {
    server = await startTestServer()
  })

  afterAll(() => {
    server?.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('jelajah, buat folder, ganti nama, sunting teks, dan hapus', async () => {
    const s = await connect()
    try {
      await makeDir(s, `${remote}/web`)
      await expect(makeDir(s, `${remote}/web`)).rejects.toThrow(/sudah ada/)
      const saved = await writeText(s, `${remote}/web/app.conf`, 'listen 80;\nserver_name a;\n')
      expect(saved.size).toBe(26)

      const listing = await listDir(s, remote)
      expect(listing.status).toBe('ok')
      expect(listing.entries.map((e) => `${e.name}:${e.type}`)).toEqual(['web:dir'])

      const file = await readText(s, `${remote}/web/app.conf`)
      expect(file.content).toBe('listen 80;\nserver_name a;\n')
      // Simpan dengan waktu ubah lama ditolak (file diubah orang lain).
      await expect(writeText(s, `${remote}/web/app.conf`, 'x', file.mtime - 100)).rejects.toThrow(
        /sudah diubah/
      )
      await writeText(s, `${remote}/web/app.conf`, 'listen 8080;\n', file.mtime)
      expect((await readText(s, `${remote}/web/app.conf`)).content).toBe('listen 8080;\n')

      await renamePath(s, `${remote}/web/app.conf`, `${remote}/web/site.conf`)
      await expect(renamePath(s, `${remote}/web/site.conf`, `${remote}/web`)).rejects.toThrow(
        /sudah ada/
      )
      expect((await listDir(s, `${remote}/web`)).entries.map((e) => e.name)).toEqual(['site.conf'])
      expect((await listDir(s, `${remote}/tidak-ada`)).status).toBe('missing')

      writeFileSync(join(remoteRoot, 'web', 'blob.bin'), Buffer.from([0, 1, 2, 0, 255]))
      await expect(readText(s, `${remote}/web/blob.bin`)).rejects.toThrow(/biner/)

      await removePaths(s, [`${remote}/web`])
      expect((await listDir(s, remote)).entries).toEqual([])
    } finally {
      s.client.end()
    }
  }, 30_000)

  it('menyunting lewat symlink menulis ke file aslinya', async () => {
    const s = await connect()
    try {
      const d = `${remote}/nginx`
      await runRoot(
        s.client,
        `mkdir -p ${sq(d)}/available ${sq(d)}/enabled && echo lama > ${sq(d)}/available/site && ln -s ../available/site ${sq(d)}/enabled/site`,
        null,
        { asRoot: false }
      )
      const entry = (await listDir(s, `${d}/enabled`)).entries[0]
      expect(entry).toMatchObject({ type: 'link', target: 'file', linkTo: '../available/site' })
      await writeText(s, `${d}/enabled/site`, 'baru\n')
      expect((await listDir(s, `${d}/enabled`)).entries[0].type).toBe('link')
      expect(readFileSync(join(remoteRoot, 'nginx/available/site'), 'utf8')).toBe('baru\n')
      // Tidak ada file sementara yang tertinggal.
      expect((await listDir(s, `${d}/available`)).entries.map((e) => e.name)).toEqual(['site'])
    } finally {
      s.client.end()
    }
  })

  it('teks: penanda di dalam isi, CRLF, file kosong, dan file bukan UTF-8', async () => {
    const s = await connect()
    try {
      const f = `${remote}/teks.txt`
      const text = '@@big\r\n@@content\r\n@@denied é 日本\r\n'
      await writeText(s, f, text)
      expect((await readText(s, f)).content).toBe(text)
      await writeText(s, f, '')
      expect(await readText(s, f)).toMatchObject({ content: '', size: 0 })
      writeFileSync(join(remoteRoot, 'latin1.txt'), Buffer.from('caf\xe9\n', 'latin1'))
      await expect(readText(s, `${remote}/latin1.txt`)).rejects.toThrow(/UTF-8/)
      // Emoji terpotong 3 byte: panjangnya sama dengan �, jadi hanya checksum yang mengenalinya.
      writeFileSync(join(remoteRoot, 'potong.txt'), Buffer.from([0x61, 0xf0, 0x9f, 0x98, 0x0a]))
      await expect(readText(s, `${remote}/potong.txt`)).rejects.toThrow(/UTF-8/)
      await writeText(s, f, 'karakter \ufffd asli\n')
      expect((await readText(s, f)).content).toBe('karakter \ufffd asli\n')
    } finally {
      s.client.end()
    }
  })

  it('menghapus ribuan path sekaligus, dan nama yang aneh', async () => {
    const s = await connect()
    try {
      const d = join(remoteRoot, 'banyak')
      mkdirSync(d)
      writeFileSync(join(d, "-rf it's $HOME.txt"), 'x')
      const paths = [`${remote}/banyak/-rf it's $HOME.txt`]
      // Lebih dari 128 KB nama: gagal bila dikirim sebagai argumen.
      for (let i = 0; i < 3000; i++) paths.push(`${remote}/banyak/${'n'.repeat(60)}-${i}.log`)
      for (const i of [0, 1500, 2999]) writeFileSync(join(d, `${'n'.repeat(60)}-${i}.log`), '')
      await removePaths(s, paths)
      expect((await listDir(s, `${remote}/banyak`)).entries).toEqual([])
    } finally {
      s.client.end()
    }
  })

  it('daftar hapus yang terpotong karena koneksi putus tidak menghapus apa pun', async () => {
    const s = await connect()
    const d = join(remoteRoot, 'situs')
    mkdirSync(join(d, 'unggahan'), { recursive: true })
    const paths: string[] = []
    for (let i = 0; i < 4000; i++) paths.push(`${remote}/situs/unggahan/${'n'.repeat(60)}-${i}`)
    const removing = removePaths(s, paths)
    server.dropAll()
    await expect(removing).rejects.toThrow()
    expect(existsSync(join(d, 'unggahan'))).toBe(true)

    // Perintah hapus yang sama dengan daftar terpotong tepat di folder induk.
    const again = await connect()
    try {
      const full = Buffer.from(`${remote}/situs/unggahan/a\0${remote}/situs/b\0`).toString('base64')
      const cut = Buffer.from(`${remote}/situs/unggahan/a\0${remote}/situs`).toString('base64')
      const result = await runRoot(again.client, removeScript(full.length), null, {
        asRoot: false,
        input: cut
      })
      expect(result.stdout).toContain('@@short')
      expect(existsSync(d)).toBe(true)
    } finally {
      again.client.end()
    }
  })

  it('folder sistem lewat symlink juga dilindungi', async () => {
    const s = await connect()
    try {
      await runRoot(s.client, `ln -s / ${sq(remote)}/akar`, null, { asRoot: false })
      // /libx32 dilindungi tetapi tidak ada di komputer mana pun yang menjalankan tes ini, jadi
      // tidak ada yang hilang seandainya perlindungannya rusak.
      const target = `${remote}/akar/libx32`
      await expect(removePaths(s, [target])).rejects.toThrow(/folder sistem/)
      await expect(renamePath(s, target, `${target}-baru`)).rejects.toThrow(/folder sistem/)
    } finally {
      s.client.end()
    }
  })

  it('unggahan besar dilanjutkan walau catatan potongannya panjang', async () => {
    const s = await connect()
    try {
      const size = CHUNK_SIZE * 2000
      const stage = stageName('besar.iso', size, 1)
      mkdirSync(join(remoteRoot, stage))
      writeFileSync(join(remoteRoot, stage, 'meta'), `${size} ${CHUNK_SIZE}\n`)
      writeFileSync(
        join(remoteRoot, stage, 'done'),
        Array.from({ length: 1500 }, (_, i) => i).join('\n')
      )
      const plan = await probeUpload(s, {
        name: 'besar.iso',
        remote,
        wantsDir: true,
        size,
        stage,
        signal
      })
      expect(plan.done.size).toBe(1500)
      expect(plan.stagePath).toBe(`${remote}/${stage}`)
      await removePaths(s, [`${remote}/${stage}`])
    } finally {
      s.client.end()
    }
  })

  it('server dengan MaxSessions kecil tetap bisa menerima file multi-potongan', async () => {
    const limited = await startTestServer(undefined, 2)
    try {
      const open = async (): Promise<Session> => ({
        client: await limited.connect(),
        password: null,
        asRoot: false
      })
      const local = join(localRoot, 'sesi.bin')
      const data = randomBytes(CHUNK_SIZE * 5)
      writeFileSync(local, data)
      const first = await open()
      const plan = await probeUpload(first, {
        name: 'sesi.bin',
        remote,
        wantsDir: true,
        size: data.length,
        stage: stageName(local, data.length, 1),
        signal
      })
      const result = await sendFile(first, plan, {
        local,
        size: data.length,
        mtimeMs: statSync(local).mtimeMs,
        hostName: 'lokal',
        signal,
        open,
        onProgress: () => undefined
      })
      expect(result.sha256).toBe(createHash('sha256').update(data).digest('hex'))
      expect(result.reconnects).toBe(0)
    } finally {
      limited.close()
    }
  }, 60_000)

  it('potongan yang rusak setelah dicek diperbaiki, bukan membuang seluruh unduhan', async () => {
    const data = randomBytes(CHUNK_SIZE * 3 + 99)
    const remotePath = `${remote}/pulih.bin`
    writeFileSync(join(remoteRoot, 'pulih.bin'), data)
    const s = await connect()
    const { size, mtime } = await statRemote(s, remotePath, signal)
    const part = partPathFor(join(localRoot, 'pulih.bin'))
    let checks = 0
    const result = await receiveFile(s, {
      remotePath,
      size,
      mtime,
      part,
      hostName: 'lokal',
      signal,
      open: connect,
      onProgress: ({ phase }) => {
        if (phase !== 'verifying' || ++checks > 1) return
        const broken = readFileSync(part)
        broken.fill(0, CHUNK_SIZE + 5, CHUNK_SIZE + 500)
        broken.fill(0, CHUNK_SIZE * 3)
        writeFileSync(part, broken)
      }
    })
    expect(checks).toBe(2)
    expect(result.resent).toBe(2)
    expect(readFileSync(part).equals(data)).toBe(true)
  }, 60_000)

  it('unggah lalu unduh file multi-potongan dengan SHA-256 cocok, dan bisa dilanjutkan', async () => {
    const size = CHUNK_SIZE * 2 + 12345
    const data = randomBytes(size)
    const local = join(localRoot, 'backup.bin')
    writeFileSync(local, data)
    const digest = createHash('sha256').update(data).digest('hex')

    /* ---- unggah ---- */
    const first = await connect()
    const plan = await probeUpload(first, {
      name: 'backup.bin',
      remote,
      wantsDir: true,
      size,
      stage: stageName(local, size, 1),
      signal
    })
    expect(plan).toMatchObject({ finalPath: `${remote}/backup.bin`, existing: null, isDir: false })
    const seen: number[] = []
    const uploaded = await sendFile(first, plan, {
      local,
      size,
      mtimeMs: statSync(local).mtimeMs,
      hostName: 'lokal',
      signal,
      open: connect,
      onProgress: ({ bytes }) => seen.push(bytes),
      finish: { inherit: true }
    })
    expect(uploaded.sha256).toBe(digest)
    expect(
      createHash('sha256')
        .update(readFileSync(join(remoteRoot, 'backup.bin')))
        .digest('hex')
    ).toBe(digest)
    expect(seen.at(-1)).toBe(size)

    /* ---- unduh, putus di tengah lalu dilanjutkan ---- */
    const s = await connect()
    const stat = await statRemote(s, `${remote}/backup.bin`, signal)
    expect(stat).toMatchObject({ type: 'file', size })
    const target = join(localRoot, 'hasil.bin')
    const part = partPathFor(target)
    const controller = new AbortController()
    await expect(
      receiveFile(s, {
        remotePath: `${remote}/backup.bin`,
        size,
        mtime: stat.mtime,
        part,
        hostName: 'lokal',
        signal: controller.signal,
        open: connect,
        onProgress: ({ bytes }) => {
          if (bytes >= CHUNK_SIZE) controller.abort()
        }
      })
    ).rejects.toThrow()
    const meta = JSON.parse(readFileSync(`${part}.json`, 'utf8')) as { done: number[] }
    expect(meta.done.length).toBeGreaterThan(0)

    const again = await connect()
    const result = await receiveFile(again, {
      remotePath: `${remote}/backup.bin`,
      size,
      mtime: stat.mtime,
      part,
      hostName: 'lokal',
      signal,
      open: connect,
      onProgress: () => undefined
    })
    expect(result.resumedBytes).toBeGreaterThan(0)
    expect(result.sha256).toBe(digest)
    expect(createHash('sha256').update(readFileSync(part)).digest('hex')).toBe(digest)
    expect(existsSync(`${part}.json`)).toBe(false)
  }, 60_000)
})

describe('kemas dan buka folder', () => {
  const signal = new AbortController().signal

  it('nama non-ASCII, spasi, dan awalan - tetap utuh', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'archive-test-'))
    try {
      const source = join(dir, '-proyek é')
      mkdirSync(join(source, 'sub 日本', 'kosong'), { recursive: true })
      writeFileSync(join(source, '@café.txt'), 'satu')
      writeFileSync(join(source, 'sub 日本', 'data.bin'), randomBytes(300_000))
      const archive = join(dir, 'a.tar.gz')
      expect(await packFolder(source, archive, signal)).toBeNull()
      const out = join(dir, 'hasil')
      mkdirSync(out)
      expect(await unpackArchive(archive, out, signal)).toBeNull()
      const result = join(out, '-proyek é')
      expect(readFileSync(join(result, '@café.txt'), 'utf8')).toBe('satu')
      expect(
        readFileSync(join(result, 'sub 日本', 'data.bin')).equals(
          readFileSync(join(source, 'sub 日本', 'data.bin'))
        )
      ).toBe(true)
      expect(existsSync(join(result, 'sub 日本', 'kosong'))).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it.runIf(process.platform === 'win32')(
    'nama yang bermasalah di Windows diganti dan dilaporkan',
    async () => {
      const dir = mkdtempSync(join(tmpdir(), 'archive-test-'))
      try {
        const archive = join(dir, 'a.tar')
        const add = (name: string, type: '0' | '5'): Buffer => {
          const header = new Header({
            path: name,
            mode: 0o644,
            size: 0,
            type: type === '5' ? 'Directory' : 'File'
          })
          header.encode()
          return header.block!
        }
        const tarball = Buffer.concat([
          add('x/', '5'),
          add('x/nul', '0'),
          add('x/foo.', '0'),
          add('x/Foo', '0'),
          add('x/foo/', '5'),
          add('x/foo/isi.txt', '0'),
          Buffer.alloc(1024)
        ])
        writeFileSync(archive, gzipSync(tarball))
        const out = join(dir, 'hasil')
        mkdirSync(out)
        expect(await unpackArchive(archive, out, signal)).toContain('nul')
        expect(readdirSync(join(out, 'x')).sort()).toEqual(['Foo', '_nul', 'foo_'])
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    }
  )

  it.runIf(process.platform === 'darwin')(
    'di Mac: file Finder tidak ikut, dan nama beraksen dikirim dalam bentuk biasa',
    async () => {
      const dir = mkdtempSync(join(tmpdir(), 'archive-test-'))
      try {
        const source = join(dir, 'proyek')
        mkdirSync(source)
        for (const name of ['.DS_Store', '._gambar.png', '.env', 'cafe\u0301.txt'])
          writeFileSync(join(source, name), 'x')
        const archive = join(dir, 'a.tar.gz')
        expect(await packFolder(source, archive, signal)).toBeNull()
        const names: string[] = []
        await list({ file: archive, onReadEntry: (entry) => names.push(entry.path) })
        expect(names.sort()).toEqual(['./proyek/', './proyek/.env', './proyek/caf\u00e9.txt'])
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    }
  )

  it.runIf(process.platform === 'darwin')(
    'di Mac: dua nama yang hanya beda huruf besar/kecil tidak saling menimpa',
    async () => {
      const dir = mkdtempSync(join(tmpdir(), 'archive-test-'))
      try {
        const add = (path: string): Buffer => {
          const header = new Header({ path, mode: 0o644, size: 0, type: 'File' })
          header.encode()
          return header.block!
        }
        const archive = join(dir, 'a.tar.gz')
        writeFileSync(
          archive,
          gzipSync(Buffer.concat([add('README'), add('readme'), Buffer.alloc(1024)]))
        )
        const out = join(dir, 'hasil')
        mkdirSync(out)
        expect(await unpackArchive(archive, out, signal)).toContain('readme = README')
        expect(readdirSync(out)).toEqual(['README'])
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    }
  )

  it('arsip rusak dan pembatalan dilaporkan sebagai galat', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'archive-test-'))
    try {
      const broken = join(dir, 'rusak.tar.gz')
      writeFileSync(broken, 'bukan gzip')
      await expect(unpackArchive(broken, dir, signal)).rejects.toThrow()
      mkdirSync(join(dir, 'x'))
      await expect(
        packFolder(join(dir, 'x'), join(dir, 'x.tar.gz'), AbortSignal.abort())
      ).rejects.toThrow('Dibatalkan.')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
