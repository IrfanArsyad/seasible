import { describe, expect, it } from 'vitest'
import { removeRule, routesOf, type IngressRule } from './ingress'

const ingress: IngressRule[] = [
  { hostname: 'app.contoh.id', path: '/api/*', service: 'http://localhost:8080' },
  { hostname: 'app.contoh.id', service: 'http://localhost:3000' },
  {
    hostname: 'web.contoh.id',
    service: 'https://localhost:8443',
    originRequest: { noTLSVerify: true }
  },
  { service: 'http_status:404' }
]

describe('ingress', () => {
  it('rute dengan hostname sama dibedakan lewat path', () => {
    expect(routesOf(ingress)).toEqual([
      {
        hostname: 'app.contoh.id',
        path: '/api/*',
        service: 'http://localhost:8080',
        noTlsVerify: false
      },
      { hostname: 'app.contoh.id', service: 'http://localhost:3000', noTlsVerify: false },
      { hostname: 'web.contoh.id', service: 'https://localhost:8443', noTlsVerify: true }
    ])
  })

  it('hapus satu aturan path tanpa menyentuh aturan lain untuk hostname itu', () => {
    const left = removeRule(ingress, 'app.contoh.id', '/api/*')
    expect(left.map((r) => `${r.hostname ?? '*'}${r.path ?? ''}`)).toEqual([
      'app.contoh.id',
      'web.contoh.id',
      '*'
    ])
    const noPath = removeRule(ingress, 'app.contoh.id', null)
    expect(noPath.map((r) => `${r.hostname ?? '*'}${r.path ?? ''}`)).toEqual([
      'app.contoh.id/api/*',
      'web.contoh.id',
      '*'
    ])
  })

  it('tanpa path semua aturan hostname dihapus, catch-all tetap terakhir', () => {
    expect(removeRule(ingress, 'app.contoh.id').map((r) => r.hostname ?? '*')).toEqual([
      'web.contoh.id',
      '*'
    ])
  })
})
