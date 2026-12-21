import { describe, expect, it } from 'vitest'
import { isNoRelease, updateErrorMessage } from './update-error'

describe('updateErrorMessage', () => {
  it('rilis belum ada (404) dijelaskan tanpa dump HTTP', () => {
    const raw = new Error(
      'Unable to find latest version on GitHub (https://github.com/x/y/releases/latest), please ensure a production release exists: HttpError: 404 \n"method: GET url: ..."\nheaders: {...}'
    )
    expect(updateErrorMessage(raw)).toBe(
      'Belum ada rilis yang bisa diunduh di halaman rilis Seasible. Coba lagi nanti.'
    )
  })

  it('repo atau rilis yang belum ada dianggap tidak ada versi baru', () => {
    expect(isNoRelease(new Error('HttpError: 404 Not Found'))).toBe(true)
    expect(isNoRelease(new Error('Unable to find latest version on GitHub'))).toBe(true)
    expect(isNoRelease(new Error('net::ERR_INTERNET_DISCONNECTED'))).toBe(false)
  })

  it('jaringan putus dan rate limit diberi pesan jelas', () => {
    expect(updateErrorMessage(new Error('net::ERR_INTERNET_DISCONNECTED'))).toMatch(/internet/)
    expect(updateErrorMessage(new Error('getaddrinfo ENOTFOUND github.com'))).toMatch(/internet/)
    expect(updateErrorMessage(new Error('HttpError: 403 rate limit exceeded'))).toMatch(/membatasi/)
  })

  it('error lain dipotong ke baris pertama', () => {
    expect(updateErrorMessage(new Error('sha512 checksum mismatch\ndetail panjang'))).toBe(
      'sha512 checksum mismatch'
    )
  })
})
