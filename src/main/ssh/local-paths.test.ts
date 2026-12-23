import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { expandLocalPath } from './local-paths'

describe('expandLocalPath', () => {
  it('membuka ~ menjadi folder home', () => {
    expect(expandLocalPath('~')).toBe(homedir())
    expect(expandLocalPath(' ~/.ssh/id_ed25519 ')).toBe(join(homedir(), '.ssh', 'id_ed25519'))
    expect(expandLocalPath('~\\.ssh\\kunci')).toBe(join(homedir(), '.ssh\\kunci'))
  })

  it.skipIf(process.platform === 'win32')('key dari setelan Windows dicari di .ssh sini', () => {
    expect(expandLocalPath('C:\\Users\\nama\\.ssh\\kerja\\id_rsa')).toBe(
      join(homedir(), '.ssh', 'kerja', 'id_rsa')
    )
    expect(expandLocalPath('D:\\kunci\\id_rsa')).toBe(resolve('D:\\kunci\\id_rsa'))
  })

  it.runIf(process.platform === 'win32')('path Windows dipakai apa adanya', () => {
    expect(expandLocalPath('C:\\Users\\nama\\.ssh\\id_rsa')).toBe('C:\\Users\\nama\\.ssh\\id_rsa')
  })
})
