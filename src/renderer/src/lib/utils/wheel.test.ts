import { describe, expect, it } from 'vitest'
import { wheelZoom } from './wheel'

const run = (deltas: number[], deltaMode = 0): number[] => {
  const step = wheelZoom()
  return deltas.map((deltaY) => step({ deltaY, deltaMode }))
}

describe('zoom dengan roda mouse dan trackpad', () => {
  it('satu takik roda mouse tepat satu langkah', () => {
    expect(run([-100, -100, 100])).toEqual([1, 1, -1])
    expect(run([-120, 120])).toEqual([1, -1])
    expect(run([-3, 3], 1)).toEqual([1, -1])
  })

  it('cubitan trackpad dikumpulkan dulu', () => {
    expect(run([-10, -10, -10, -10])).toEqual([0, 0, 1, 0])
  })

  it('berganti arah membuang sisa arah sebelumnya', () => {
    expect(run([-20, 20, 15])).toEqual([0, 0, -1])
  })
})
