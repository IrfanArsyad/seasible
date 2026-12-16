import { readdirSync, readFileSync } from 'node:fs'
import { homedir, userInfo } from 'node:os'
import { basename, dirname, isAbsolute, join } from 'node:path'
import type { SshConfigHost } from '@shared/types'
import { expandLocalPath, localSshDir } from './local-paths'

interface Block {
  patterns: string[]
  /** Blok `Match` tidak dievaluasi, jadi tidak pernah berlaku. */
  isMatch: boolean
  options: Map<string, string>
}

const MAX_INCLUDE_DEPTH = 8

function globToRegExp(pattern: string): RegExp {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.')
  return new RegExp(`^${escaped}$`, 'i')
}

/** Aturan OpenSSH: cocok bila ada pola positif yang cocok dan tidak ada pola `!` yang cocok. */
function matches(alias: string, patterns: string[]): boolean {
  let matched = false
  for (const pattern of patterns) {
    if (pattern.startsWith('!')) {
      if (globToRegExp(pattern.slice(1)).test(alias)) return false
    } else if (globToRegExp(pattern).test(alias)) {
      matched = true
    }
  }
  return matched
}

function unquote(value: string): string {
  return value.length >= 2 && value.startsWith('"') && value.endsWith('"')
    ? value.slice(1, -1)
    : value
}

/** Muat isi file dari direktif `Include`. Path relatif dihitung dari ~/.ssh, wildcard di nama file didukung. */
function loadIncludes(value: string): string[] {
  const contents: string[] = []
  for (const raw of value.split(/\s+/).filter(Boolean)) {
    const token = unquote(raw)
    const path = token.startsWith('~')
      ? expandLocalPath(token)
      : isAbsolute(token)
        ? token
        : join(localSshDir(), token)
    const name = basename(path)

    const files = /[*?]/.test(name)
      ? (() => {
          try {
            const regex = globToRegExp(name)
            return readdirSync(dirname(path))
              .filter((f) => regex.test(f))
              .sort()
              .map((f) => join(dirname(path), f))
          } catch {
            return []
          }
        })()
      : [path]

    for (const file of files) {
      try {
        contents.push(readFileSync(file, 'utf8'))
      } catch {
        // File include yang tidak ada diabaikan, sama seperti perilaku OpenSSH.
      }
    }
  }
  return contents
}

function parseBlocks(text: string, blocks: Block[], depth: number): void {
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue

    const match = /^(\S+?)(?:\s*=\s*|\s+)(.+)$/.exec(line)
    if (!match) continue
    const key = match[1].toLowerCase()
    const value = match[2].trim()

    if (key === 'host') {
      blocks.push({ patterns: value.split(/\s+/).map(unquote), isMatch: false, options: new Map() })
    } else if (key === 'match') {
      blocks.push({ patterns: [], isMatch: true, options: new Map() })
    } else if (key === 'include') {
      if (depth < MAX_INCLUDE_DEPTH) {
        for (const content of loadIncludes(value)) parseBlocks(content, blocks, depth + 1)
      }
    } else {
      const current = blocks[blocks.length - 1]
      // Nilai pertama yang ditemukan yang dipakai, sesuai aturan OpenSSH.
      if (!current.options.has(key)) current.options.set(key, unquote(value))
    }
  }
}

function expandTokens(path: string, host: { hostName: string; user: string }): string {
  const replaced = path.replace(/%([%dhru])/g, (_, token: string) => {
    switch (token) {
      case 'd':
        return homedir()
      case 'h':
        return host.hostName
      case 'r':
        return host.user
      case 'u':
        return userInfo().username
      default:
        return '%'
    }
  })
  return expandLocalPath(replaced)
}

/** Ubah teks ~/.ssh/config menjadi daftar host konkret (tanpa wildcard). */
export function parseSshConfig(text: string): SshConfigHost[] {
  // Opsi sebelum blok Host pertama berlaku untuk semua host.
  const blocks: Block[] = [{ patterns: ['*'], isMatch: false, options: new Map() }]
  parseBlocks(text, blocks, 0)

  const aliases = new Set<string>()
  for (const block of blocks) {
    if (block.isMatch) continue
    for (const pattern of block.patterns) {
      if (!/[*?!]/.test(pattern)) aliases.add(pattern)
    }
  }

  return [...aliases].map((alias) => {
    const option = (key: string): string => {
      for (const block of blocks) {
        if (block.isMatch || !matches(alias, block.patterns)) continue
        const value = block.options.get(key)
        if (value !== undefined) return value
      }
      return ''
    }

    const hostName = option('hostname') || alias
    const user = option('user')
    const identity = option('identityfile')

    return {
      alias,
      hostName,
      user,
      port: Number(option('port')) || 22,
      identityFile: identity ? expandTokens(identity, { hostName, user }) : '',
      proxyJump: option('proxyjump')
    }
  })
}

export function readSshConfig(): SshConfigHost[] {
  try {
    return parseSshConfig(readFileSync(join(localSshDir(), 'config'), 'utf8'))
  } catch {
    return []
  }
}
