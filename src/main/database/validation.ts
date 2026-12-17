import type {
  DbAccess,
  DbEngine,
  DbOperation,
  DbOperationRequest,
  DbPrivilege
} from '@shared/types'
import {
  DB_MYSQL_HOST,
  DB_NAME,
  DB_USER_NAME,
  DEFAULT_MYSQL_HOST,
  allowFromError,
  portError,
  PROTECTED_DATABASES,
  PROTECTED_DB_USERS
} from '@shared/validation'

import { containerName } from './docker'

// eslint-disable-next-line no-control-regex -- sengaja menolak karakter kontrol
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/

const USER_NAME = DB_USER_NAME
const DATABASE_NAME = DB_NAME
const MYSQL_HOST = DB_MYSQL_HOST
const PROTECTED_USERS = PROTECTED_DB_USERS

export { DEFAULT_MYSQL_HOST, PROTECTED_DATABASES, PROTECTED_USERS }

const ENGINES: DbEngine[] = ['postgresql', 'mysql']
const PRIVILEGES: DbPrivilege[] = ['all', 'readonly']

export function userName(value: unknown, label = 'Nama user'): string {
  const name = String(value ?? '').trim()
  if (!USER_NAME.test(name)) {
    throw new Error(
      `${label} tidak valid. Gunakan huruf kecil, angka, atau _, diawali huruf atau _, maksimal 32 karakter.`
    )
  }
  return name
}

export function databaseName(value: unknown, label = 'Nama database'): string {
  const name = String(value ?? '').trim()
  if (!DATABASE_NAME.test(name)) {
    throw new Error(
      `${label} tidak valid. Gunakan huruf kecil, angka, atau _, diawali huruf atau _, maksimal 63 karakter.`
    )
  }
  return name
}

/** User yang akan diubah atau dihapus: harus valid dan bukan user sistem. */
export function editableUser(value: unknown): string {
  const name = userName(value)
  if (PROTECTED_USERS.has(name))
    throw new Error(`User sistem "${name}" tidak boleh diubah dari sini.`)
  return name
}

export function editableDatabase(value: unknown): string {
  const name = databaseName(value)
  if (PROTECTED_DATABASES.has(name)) {
    throw new Error(`Database sistem "${name}" tidak boleh diubah atau dihapus dari sini.`)
  }
  return name
}

export function mysqlHost(value: unknown): string {
  const host = String(value ?? '').trim() || DEFAULT_MYSQL_HOST
  if (!MYSQL_HOST.test(host)) {
    throw new Error('Host MySQL tidak valid. Contoh: localhost, %, atau 10.0.0.%.')
  }
  return host
}

export function password(value: unknown): string {
  const text = typeof value === 'string' ? value : ''
  if (/[\r\n]/.test(text)) throw new Error('Password tidak boleh berisi baris baru.')
  if (text.length < 8) throw new Error('Password minimal 8 karakter.')
  if (text.length > 128) throw new Error('Password maksimal 128 karakter.')
  return text
}

export function engine(value: unknown): DbEngine {
  if (!ENGINES.includes(value as DbEngine)) throw new Error('Pilih engine database yang valid.')
  return value as DbEngine
}

export function limit(value: unknown): string {
  const text = String(value ?? '').trim()
  if (CONTROL_CHARS.test(text)) throw new Error('Target tidak boleh berisi baris baru.')
  if (text.length > 200) throw new Error('Target terlalu panjang.')
  return text
}

export function port(value: unknown, label = 'Port'): number {
  const error = portError(value)
  if (error) throw new Error(`${label}: ${error}`)
  return Number(value)
}

export function allowFrom(value: unknown): string {
  const text = String(value ?? '').trim() || 'any'
  const error = allowFromError(text)
  if (error) throw new Error(error)
  return text
}

function access(value: unknown): DbAccess {
  if (value !== 'local' && value !== 'network') throw new Error('Pilih akses yang valid.')
  return value
}

function privilege(value: unknown): DbPrivilege {
  if (!PRIVILEGES.includes(value as DbPrivilege)) throw new Error('Pilih hak akses yang valid.')
  return value as DbPrivilege
}

/** Validasi operasi dan kembalikan salinan bersih. Nilai MySQL `host` hanya dipakai engine mysql. */
export function cleanOperation(dbEngine: DbEngine, op: DbOperation): DbOperation {
  const isMysql = dbEngine === 'mysql'
  const host = (value: unknown): string | undefined => (isMysql ? mysqlHost(value) : undefined)

  switch (op?.kind) {
    case 'createUser': {
      const name = userName(op.name)
      if (PROTECTED_USERS.has(name)) throw new Error(`Nama "${name}" dipakai user sistem.`)
      const database = String(op.database ?? '').trim()
      return {
        kind: 'createUser',
        name,
        password: password(op.password),
        host: host(op.host),
        superuser: !isMysql && op.superuser === true,
        createDb: !isMysql && op.createDb === true,
        database: database ? editableDatabase(database) : undefined
      }
    }
    case 'createDatabase': {
      const owner = String(op.owner ?? '').trim()
      return {
        kind: 'createDatabase',
        name: editableDatabase(op.name),
        owner: !isMysql && owner ? userName(owner, 'Pemilik database') : undefined
      }
    }
    case 'grant':
      return {
        kind: 'grant',
        user: editableUser(op.user),
        host: host(op.host),
        database: editableDatabase(op.database),
        privilege: privilege(op.privilege)
      }
    case 'setPassword':
      return {
        kind: 'setPassword',
        user: editableUser(op.user),
        host: host(op.host),
        password: password(op.password)
      }
    case 'dropUser':
      return { kind: 'dropUser', user: editableUser(op.user), host: host(op.host) }
    case 'dropDatabase':
      return { kind: 'dropDatabase', name: editableDatabase(op.name) }
    case 'configure': {
      const previous = Number(op.previousPort)
      return {
        kind: 'configure',
        port: port(op.port),
        access: access(op.access),
        allowFrom: allowFrom(op.allowFrom),
        previousPort:
          Number.isInteger(previous) && previous > 0 && previous <= 65535 ? previous : undefined
      }
    }
    default:
      throw new Error('Operasi database tidak dikenal.')
  }
}

export function cleanRequest(request: DbOperationRequest): DbOperationRequest {
  const dbEngine = engine(request?.engine)
  const target = limit(request.limit)
  const container = String(request.container ?? '').trim()
  if (container) {
    if (!target || /[,:&!*]/.test(target))
      throw new Error('Operasi di container hanya untuk satu host. Pilih host-nya dulu.')
    if (request.operation?.kind === 'configure')
      throw new Error(
        'Port dan akses database di container diatur oleh Docker (ports di docker compose atau -p di docker run).'
      )
  }
  return {
    engine: dbEngine,
    limit: target,
    operation: cleanOperation(dbEngine, request.operation),
    ...(container ? { container: containerName(container) } : {})
  }
}
