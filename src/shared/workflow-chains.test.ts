import { describe, expect, it } from 'vitest'
import type { WorkflowEdge } from './types'
import { executionOrder, isLinear, withoutNodes } from './workflow-chains'

const node = (
  id: string,
  x: number,
  y = 0
): { id: string; position: { x: number; y: number } } => ({ id, position: { x, y } })
const edges = (...pairs: string[]): WorkflowEdge[] =>
  pairs.map((pair) => {
    const [source, target] = pair.split('>')
    return { id: pair, source, target }
  })
const links = (list: { source: string; target: string }[]): string[] =>
  list.map((e) => `${e.source}>${e.target}`)

describe('executionOrder', () => {
  it('mengikuti sambungan, bukan posisi di canvas', () => {
    const nodes = [node('s', 0), node('a', 500), node('b', 100)]
    const order = executionOrder('s', nodes, edges('s>a', 'a>b'))
    expect(order?.map((n) => n.id)).toEqual(['a', 'b'])
  })

  it('cabang sejajar diurutkan dari posisinya, langkah gabungan paling akhir', () => {
    const nodes = [node('s', 0), node('bawah', 100, 90), node('atas', 100, 0), node('akhir', 200)]
    const order = executionOrder(
      's',
      nodes,
      edges('s>bawah', 's>atas', 'bawah>akhir', 'atas>akhir')
    )
    expect(order?.map((n) => n.id)).toEqual(['atas', 'bawah', 'akhir'])
  })

  it('null bila sambungannya melingkar', () => {
    const nodes = [node('s', 0), node('a', 1), node('b', 2)]
    expect(executionOrder('s', nodes, edges('s>a', 'a>b', 'b>a'))).toBeNull()
  })
})

describe('isLinear', () => {
  it('membedakan alur lurus, bercabang, dan yang berbagi langkah', () => {
    expect(isLinear('s', edges('s>a', 'a>b'))).toBe(true)
    expect(isLinear('s', edges('s>a', 's>b'))).toBe(false)
    expect(isLinear('s', edges('s>a', 'x>a'))).toBe(false)
    expect(isLinear('s', [])).toBe(true)
  })
})

describe('withoutNodes', () => {
  it('menyambung kembali langkah sebelum dan sesudahnya', () => {
    expect(links(withoutNodes(edges('s>a', 'a>b', 'b>c'), new Set(['b'])))).toEqual(['s>a', 'a>c'])
    expect(links(withoutNodes(edges('s>a', 'a>b', 'b>c'), new Set(['a', 'b'])))).toEqual(['s>c'])
  })

  it('tidak membuat sambungan ganda atau menggantung', () => {
    expect(links(withoutNodes(edges('s>a', 'a>b', 's>b'), new Set(['a'])))).toEqual(['s>b'])
    expect(links(withoutNodes(edges('s>a', 'a>b'), new Set(['b'])))).toEqual(['s>a'])
    expect(links(withoutNodes(edges('s>a', 'a>b'), new Set(['s'])))).toEqual(['a>b'])
  })
})
