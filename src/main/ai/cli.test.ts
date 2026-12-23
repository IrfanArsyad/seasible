import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkCli } from './cli'
import { commonDirs, parseShellPath, readShellPath } from './cli-path'

const isWin = process.platform === 'win32'

let dir = ''
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'cli-'))
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await rm(dir, { recursive: true, force: true })
})

async function script(path: string, body: string): Promise<void> {
  await writeFile(path, body)
  await chmod(path, 0o755)
}

describe('parseShellPath', () => {
  const mark = '__SEASIBLE_PATH__'
  it('hanya mengambil PATH di antara penanda', () => {
    expect(
      parseShellPath(
        `Selamat datang\n${mark}/opt/homebrew/bin::~/x:/usr/bin\n${mark}\nsampai jumpa`
      )
    ).toEqual(['/opt/homebrew/bin', '/usr/bin'])
  })
  it('null selama penanda belum lengkap', () => {
    expect(parseShellPath('')).toBeNull()
    expect(parseShellPath(`banner ${mark}/usr/bin`)).toBeNull()
  })
})

describe('readShellPath', () => {
  it('shell yang tidak ada: daftar kosong, tidak melempar', async () => {
    expect(await readShellPath(join(dir, 'tidak-ada'))).toEqual([])
  })
  it.skipIf(isWin)('membaca PATH dari shell sungguhan', async () => {
    expect(await readShellPath('/bin/sh')).toContain('/usr/bin')
  })
  it.skipIf(isWin)('shell yang macet dihentikan setelah batas waktu', async () => {
    const shell = join(dir, 'macet')
    await script(shell, '#!/bin/sh\necho banner\nsleep 60\n')
    const started = Date.now()
    expect(await readShellPath(shell, 300)).toEqual([])
    expect(Date.now() - started).toBeLessThan(10_000)
  })
})

describe('commonDirs', () => {
  it('hanya folder yang ada, versi node nvm terbaru dulu', async () => {
    const node = (version: string): string => join(dir, '.nvm', 'versions', 'node', version, 'bin')
    const expected = [
      join(dir, '.local', 'bin'),
      join(dir, '.claude', 'local'),
      node('v20.11.0'),
      node('v8.17.0')
    ]
    for (const path of expected) await mkdir(path, { recursive: true })
    const found = await commonDirs(dir)
    expect(found.filter((path) => path.startsWith(dir))).toEqual(expected)
  })
})

describe('checkCli', () => {
  it.skipIf(isWin)('CLI yang gagal dijalankan tidak dilaporkan sebagai belum login', async () => {
    await script(
      join(dir, 'codex'),
      '#!/bin/sh\necho peringatan >&2\necho "env: node: No such file" >&2\nexit 127\n'
    )
    vi.stubEnv('PATH', `${dir}${delimiter}${process.env.PATH}`)
    expect(await checkCli('codex')).toEqual({
      ok: false,
      message: 'Codex tidak bisa dijalankan: env: node: No such file'
    })
  })

  it.runIf(isWin)('Windows: login tetap dicek walau --version gagal', async () => {
    await script(join(dir, 'codex.cmd'), '@if "%1"=="--version" exit /b 1\r\n@exit /b 0\r\n')
    vi.stubEnv('PATH', `${dir}${delimiter}${process.env.PATH}`)
    expect(await checkCli('codex')).toMatchObject({ ok: true })
  })

  it.skipIf(isWin)('proses CLI mendapat folder di luar PATH aplikasi', async () => {
    // Seperti Codex versi npm: skripnya ketemu, tetapi penerjemahnya ada di folder lain.
    const bin = join(dir, 'bin')
    const local = join(dir, '.local', 'bin')
    await mkdir(bin)
    await mkdir(local, { recursive: true })
    await script(join(bin, 'codex'), '#!/usr/bin/env seasible-node\n')
    await script(join(local, 'seasible-node'), '#!/bin/sh\necho "codex-cli 9.9.9"\n')
    vi.stubEnv('HOME', dir)
    vi.stubEnv('PATH', `${bin}:/usr/bin:/bin:/usr/sbin:/sbin`)
    expect(await checkCli('codex')).toMatchObject({ ok: true })
  })
})
