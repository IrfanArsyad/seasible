import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'

const getPath = vi.hoisted(() => vi.fn())
vi.mock('electron', () => ({ app: { getPath } }))

import { userFolder } from './paths'

it('folder Downloads yang hilang diganti folder home', () => {
  getPath.mockReturnValueOnce(tmpdir())
  expect(userFolder('downloads')).toBe(tmpdir())
  getPath.mockReturnValueOnce(join(tmpdir(), 'tidak-ada-seasible'))
  expect(userFolder('downloads')).toBe(homedir())
  getPath.mockImplementationOnce(() => {
    throw new Error("Failed to get 'downloads' path")
  })
  expect(userFolder('downloads')).toBe(homedir())
})
