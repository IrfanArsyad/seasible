import { describe, expect, it } from 'vitest'
import { forbiddenPath, redactSecrets } from './diagnostics'

describe('redactSecrets', () => {
  it('menyensor nilai rahasia tetapi bukan nilai umum', () => {
    expect(redactSecrets('api_key: abc12345')).toBe('api_key: ***')
    expect(redactSecrets('PasswordAuthentication: no')).toBe('PasswordAuthentication: no')
    expect(redactSecrets('password=***')).toBe('password=***')
  })

  it('menyensor private key utuh', () => {
    const out = redactSecrets(
      '-----BEGIN OPENSSH PRIVATE KEY-----\nabc\n-----END OPENSSH PRIVATE KEY-----'
    )
    expect(out).not.toContain('abc')
  })
})

describe('forbiddenPath', () => {
  it.each([
    ['/etc/shadow', true],
    ['/root/.ssh/id_ed25519', true],
    ['/etc/letsencrypt/live/x/privkey.pem', true],
    ['/etc/nginx/nginx.conf', false],
    ['/root/.ssh/id_ed25519.pub', false]
  ])('%s → dilarang: %s', (path, blocked) => {
    expect(forbiddenPath(path) !== null).toBe(blocked)
  })
})
