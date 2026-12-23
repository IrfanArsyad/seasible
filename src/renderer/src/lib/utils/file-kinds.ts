import type { RemoteFile } from '@shared/types'
import type { IconName } from '../components/ui'

/** Ekstensi file biner yang tidak dibuka di editor teks. */
const BINARY =
  /\.(png|jpe?g|gif|webp|bmp|ico|tiff?|avif|heic|mp[34]|m4a|mkv|mov|avi|webm|wav|flac|ogg|pdf|docx?|xlsx?|pptx?|zip|tar|t?gz|tgz|bz2|xz|zst|7z|rar|iso|img|qcow2|vmdk|deb|rpm|apk|jar|war|class|so|o|a|dll|exe|bin|dat|db|sqlite3?|mdb|ibd|frm|woff2?|ttf|otf|eot|pyc|wasm)$/i

const ARCHIVE = /\.(zip|tar|t?gz|tgz|bz2|xz|zst|7z|rar|deb|rpm|jar|war|iso)$/i
const IMAGE = /\.(png|jpe?g|gif|webp|bmp|ico|svg|avif|heic|tiff?)$/i
const SECRET =
  /(\.(pem|key|crt|cer|p12|pfx|env)|^\.env.*|id_(rsa|ed25519|ecdsa)(\.pub)?|authorized_keys)$/i
const DATA = /\.(sql|sqlite3?|db|dump|csv)$/i
const CODE =
  /\.(js|mjs|cjs|ts|tsx|jsx|vue|svelte|py|php|rb|go|rs|java|kt|c|h|cpp|cs|sh|bash|zsh|ps1|ya?ml|json|toml|ini|conf|cfg|xml|html?|css|scss|lua|pl|service|timer|socket|nginx|tf|hcl|dockerfile)$|^(Dockerfile|Makefile|Caddyfile|Procfile|\.htaccess)$/i
const LOG = /(\.log|\.log\.\d+|\.out|\.err)$/i

export const isDirLike = (file: RemoteFile): boolean =>
  file.type === 'dir' || (file.type === 'link' && file.target === 'dir')

/** File yang bisa disunting di editor teks (ukuran dibatasi juga oleh server). */
export const isEditable = (file: RemoteFile): boolean =>
  !isDirLike(file) &&
  file.type !== 'other' &&
  !(file.type === 'link' && file.target === 'broken') &&
  file.size <= 1024 * 1024 &&
  !BINARY.test(file.name)

/** Ikon dan warnanya untuk satu entri. */
export function fileVisual(file: RemoteFile): { icon: IconName; color: string } {
  if (isDirLike(file)) return { icon: 'folder', color: 'text-sky-400' }
  if (file.type === 'link')
    return { icon: 'link', color: file.target === 'broken' ? 'text-rose-400' : 'text-cyan-400' }
  if (file.type === 'other') return { icon: 'zap', color: 'text-zinc-500' }
  const name = file.name
  if (SECRET.test(name)) return { icon: 'key', color: 'text-rose-400' }
  if (ARCHIVE.test(name)) return { icon: 'package', color: 'text-amber-400' }
  if (IMAGE.test(name)) return { icon: 'image', color: 'text-fuchsia-400' }
  if (DATA.test(name)) return { icon: 'database', color: 'text-emerald-400' }
  if (LOG.test(name)) return { icon: 'listChecks', color: 'text-lime-400' }
  if (CODE.test(name)) return { icon: 'code', color: 'text-indigo-400' }
  return { icon: 'file', color: 'text-zinc-400' }
}

/** Mode oktal → rwxr-xr-x. */
export function permissionString(mode: string, type: RemoteFile['type']): string {
  const digits = mode.slice(-3).padStart(3, '0')
  const bits = [...digits]
    .map((d) => {
      const n = Number(d)
      return `${n & 4 ? 'r' : '-'}${n & 2 ? 'w' : '-'}${n & 1 ? 'x' : '-'}`
    })
    .join('')
  const prefix = type === 'dir' ? 'd' : type === 'link' ? 'l' : '-'
  return prefix + bits
}
