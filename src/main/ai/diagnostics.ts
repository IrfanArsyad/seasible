import { lookup } from 'node:dns/promises'
import { connect, type PeerCertificate } from 'node:tls'

/**
 * Alat diagnosa yang berjalan dari komputer pengguna (bukan dari server): cek DNS, HTTP, dan
 * sertifikat TLS sebuah alamat, seperti yang dilihat pengunjung dari internet.
 */

interface TlsInfo {
  subject?: string
  issuer?: string
  valid_from?: string
  valid_to?: string
  days_left?: number
  names?: string[]
  error?: string
}

function tlsInfo(host: string, port: number): Promise<TlsInfo> {
  return new Promise((resolve) => {
    const socket = connect({
      host,
      port,
      servername: host,
      rejectUnauthorized: false,
      timeout: 8_000
    })
    const done = (info: TlsInfo): void => {
      socket.destroy()
      resolve(info)
    }
    socket.once('secureConnect', () => {
      const cert: PeerCertificate = socket.getPeerCertificate()
      if (!cert || !cert.valid_to) return done({ error: 'Server tidak mengirim sertifikat.' })
      const left = Math.floor((new Date(cert.valid_to).getTime() - Date.now()) / 86_400_000)
      done({
        subject: String(cert.subject?.CN ?? ''),
        issuer: [cert.issuer?.O, cert.issuer?.CN].flat().filter(Boolean).join(' / '),
        valid_from: cert.valid_from,
        valid_to: cert.valid_to,
        days_left: left,
        names: cert.subjectaltname
          ?.split(',')
          .map((n) => n.trim().replace(/^DNS:/, ''))
          .slice(0, 10),
        ...(socket.authorized
          ? {}
          : { error: `Tidak dipercaya: ${String(socket.authorizationError)}` })
      })
    })
    socket.once('timeout', () => done({ error: 'Timeout saat TLS handshake.' }))
    socket.once('error', (error) => done({ error: error.message }))
  })
}

/** Cek satu URL: DNS, status HTTP (tanpa mengikuti redirect), waktu respons, dan sertifikat. */
export async function checkUrl(raw: string): Promise<Record<string, unknown>> {
  const text = raw.trim()
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    return { error: 'URL tidak valid.' }
  }
  if (!/^https?:$/.test(url.protocol)) return { error: 'Hanya http dan https.' }
  const result: Record<string, unknown> = { url: url.toString() }

  try {
    const addresses = await lookup(url.hostname, { all: true })
    result.dns = addresses.map((a) => a.address)
  } catch (error) {
    result.dns_error = (error as NodeJS.ErrnoException).code ?? String(error)
    return result
  }

  const started = Date.now()
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
      headers: { 'user-agent': 'Seasible-check/1.0' }
    })
    result.status = res.status
    result.time_ms = Date.now() - started
    const pick = [
      'server',
      'location',
      'content-type',
      'cf-ray',
      'x-powered-by',
      'strict-transport-security'
    ]
    result.headers = Object.fromEntries(
      pick.flatMap((h) => (res.headers.get(h) ? [[h, res.headers.get(h)]] : []))
    )
    const body = await res.text().catch(() => '')
    const title = /<title[^>]*>([^<]{0,200})/i.exec(body)?.[1]?.trim()
    if (title) result.title = title
    if (res.status >= 400) result.body_start = body.replace(/\s+/g, ' ').slice(0, 300)
  } catch (error) {
    const cause = (error as { cause?: { code?: string; message?: string } }).cause
    result.http_error = cause?.code ?? cause?.message ?? (error as Error).message
    result.time_ms = Date.now() - started
  }

  if (url.protocol === 'https:') result.tls = await tlsInfo(url.hostname, Number(url.port) || 443)
  return result
}

const SECRET_KEY =
  /\b([A-Za-z0-9_.-]*(?:pass(?:word|wd)?|secret|token|api[_-]?key|private[_-]?key|access[_-]?key|credentials?|auth[_-]?key)[A-Za-z0-9_.-]*)(["']?\s*[=:]\s*["']?)([^\s"',;]{3,})/gi

/** Sensor nilai rahasia (password, token, private key) sebelum output dikirim ke model AI. */
export function redactSecrets(text: string): string {
  return text
    .replace(
      /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g,
      '-----BEGIN PRIVATE KEY----- *** (disensor) -----END PRIVATE KEY-----'
    )
    .replace(SECRET_KEY, (_all, key: string, sep: string, value: string) =>
      /^(\*+|true|false|yes|no|null|none|required|scram-sha-256|md5|peer|trust)$/i.test(value)
        ? `${key}${sep}${value}`
        : `${key}${sep}***`
    )
}

/** Path yang tidak boleh dibaca asisten: isinya rahasia murni. */
export function forbiddenPath(path: string): string | null {
  if (/^\/etc\/(g?shadow|sudoers\.d\/.*~)$/.test(path) || /^\/etc\/g?shadow-?$/.test(path))
    return 'berisi hash password user'
  if (/(^|\/)(id_(rsa|dsa|ecdsa|ed25519)(_sk)?|ssh_host_[a-z0-9]+_key)$/.test(path))
    return 'private key SSH'
  if (/\/(private|ssl\/private)\/[^/]+$|privkey\d*\.pem$|\.key$/.test(path))
    return 'private key TLS'
  return null
}
