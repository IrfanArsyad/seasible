import { t } from '../../app/locale'
import { tk } from '@shared/i18n'
import type { RecipeOption } from '@shared/types'
import { allowFromError } from '@shared/validation'
import {
  mysqlNetworkTasks,
  PG_PORT,
  pgDetectPort,
  pgNetworkTasks,
  redisNetworkTasks,
  type NetworkSettings
} from '../../database/network'
import {
  accessInfo,
  aptInstall,
  HOST_ADDRESS,
  PATTERNS,
  portOption,
  serviceRunning,
  type AnsibleTask,
  type Recipe,
  type RecipeValues
} from '../recipe'

/** Opsi port dan akses jaringan untuk database. */
function networkOptions(defaultPort: number): RecipeOption[] {
  return [
    portOption(defaultPort),
    {
      key: 'access',
      label: tk('Bisa diakses'),
      type: 'select',
      default: 'local',
      choices: [
        { value: 'local', label: tk('Hanya dari server ini (aman)') },
        { value: 'network', label: tk('Dari jaringan') }
      ],
      hint: tk('Dari komputer Anda tetap bisa lewat tunnel SSH di halaman Database.')
    },
    {
      key: 'allowFrom',
      label: tk('Izinkan dari (bila dari jaringan)'),
      type: 'text',
      default: '',
      placeholder: tk('10.0.0.0/24 atau any'),
      hint: tk('IP atau CIDR server aplikasi. Isi any untuk semua alamat (tidak disarankan).'),
      pattern: '^(any|[0-9A-Fa-f.:/]*)$',
      patternMessage: tk('Isi IP, CIDR, atau any.')
    }
  ]
}

/** Pengaturan jaringan dari opsi; `null` bila tetap bawaan (port standar, hanya lokal). */
function networkSettings(
  v: RecipeValues,
  defaultPort: number,
  label: string
): NetworkSettings | null {
  const port = v.port('port', defaultPort, `${label}: port`)
  const access = v.text('access') === 'network' ? 'network' : 'local'
  if (access === 'local' && port === defaultPort) return null
  const allowFrom = v.text('allowFrom') || (access === 'network' ? '' : 'any')
  if (access === 'network') {
    if (!allowFrom) {
      throw new Error(
        t('{label}: isi "Izinkan dari" dengan IP/CIDR server aplikasi, atau any.', { label })
      )
    }
    const error = allowFromError(allowFrom)
    if (error) throw new Error(`${label}: ${error}`)
  }
  return { port, access, allowFrom }
}

/** Alamat yang dipakai aplikasi untuk konek, sesuai akses yang dipilih. */
function hostFor(settings: NetworkSettings | null): string {
  return settings?.access === 'network' ? HOST_ADDRESS : '127.0.0.1'
}

function accessNote(settings: NetworkSettings | null): string {
  if (settings?.access !== 'network')
    return 'Hanya bisa diakses dari server itu sendiri (localhost).'
  return settings.allowFrom === 'any'
    ? 'Terbuka ke jaringan untuk semua alamat: pastikan password kuat.'
    : `Terbuka ke jaringan hanya untuk ${settings.allowFrom}.`
}

export const postgresqlRecipe: Recipe = {
  meta: {
    id: 'postgresql',
    label: 'PostgreSQL',
    description: tk('Database PostgreSQL, dengan opsi membuat user dan database.'),
    category: 'database',
    options: [
      {
        key: 'dbUser',
        label: tk('User database'),
        type: 'text',
        default: '',
        placeholder: 'appuser',
        ...PATTERNS.identifier
      },
      {
        key: 'dbPassword',
        label: tk('Password user'),
        type: 'text',
        default: '',
        hint: tk('Disimpan di playbook sementara saat run. Dukungan Ansible Vault menyusul.')
      },
      {
        key: 'dbName',
        label: tk('Nama database'),
        type: 'text',
        default: '',
        placeholder: 'appdb',
        ...PATTERNS.identifier
      },
      ...networkOptions(5432)
    ]
  },
  tasks(v) {
    const network = networkSettings(v, 5432, 'PostgreSQL')
    const port = network?.port ?? 5432
    const dbUser = v.text('dbUser')
    const dbName = v.text('dbName')
    const password = v.text('dbPassword')
    const asPostgres = { become: true, become_user: 'postgres' }

    const tasks: AnsibleTask[] = [
      aptInstall('Pasang PostgreSQL', [
        'postgresql',
        'postgresql-contrib',
        'python3-psycopg2',
        'acl'
      ]),
      serviceRunning('Pastikan PostgreSQL berjalan', 'postgresql'),
      ...(network ? pgNetworkTasks(network) : pgDetectPort())
    ]
    const pgLogin = { login_port: PG_PORT }

    if (dbUser) {
      if (!password)
        throw new Error(t('PostgreSQL: password wajib diisi bila user database diisi.'))
      tasks.push({
        name: `Buat user database ${dbUser}`,
        ...asPostgres,
        'community.postgresql.postgresql_user': { ...pgLogin, name: dbUser, password },
        no_log: true
      })
    }

    if (dbName) {
      tasks.push({
        name: `Buat database ${dbName}`,
        ...asPostgres,
        'community.postgresql.postgresql_db': {
          ...pgLogin,
          name: dbName,
          owner: dbUser || 'postgres'
        }
      })
    }
    tasks.push(
      accessInfo(
        dbUser
          ? {
              title: 'PostgreSQL',
              url: `postgresql://${dbUser}@${hostFor(network)}:${port}/${dbName || 'postgres'}`,
              username: dbUser,
              note: `Password sesuai yang diisi di langkah ini. ${accessNote(network)}`
            }
          : {
              title: 'PostgreSQL',
              url: `postgresql://${hostFor(network)}:${port}`,
              username: 'postgres',
              note: `Masuk dari server dengan: sudo -u postgres psql${port === 5432 ? '' : ` -p ${port}`}. ${accessNote(network)}`
            }
      )
    )
    return tasks
  }
}

export const mariadbRecipe: Recipe = {
  meta: {
    id: 'mariadb',
    label: 'MariaDB',
    description: tk('Database MariaDB, pengganti MySQL yang kompatibel.'),
    category: 'database',
    options: networkOptions(3306)
  },
  tasks(v) {
    const network = networkSettings(v, 3306, 'MariaDB')
    const remote =
      network?.access === 'network'
        ? ' Untuk login dari jaringan, buat user dengan host % atau IP server aplikasi.'
        : ''
    return [
      aptInstall('Pasang MariaDB', ['mariadb-server', 'python3-pymysql']),
      serviceRunning('Pastikan MariaDB berjalan', 'mariadb'),
      ...(network ? mysqlNetworkTasks(network) : []),
      accessInfo({
        title: 'MariaDB',
        url: `mysql://${hostFor(network)}:${network?.port ?? 3306}`,
        username: 'root',
        note: `User root masuk tanpa password lewat socket: sudo mariadb. Buat user aplikasi dari halaman Database. ${accessNote(network)}${remote}`
      })
    ]
  }
}

export const redisRecipe: Recipe = {
  meta: {
    id: 'redis',
    label: 'Redis',
    description: tk('Penyimpanan key-value di memori, untuk cache dan antrean.'),
    category: 'database',
    options: [
      ...networkOptions(6379),
      {
        key: 'password',
        label: tk('Password Redis'),
        type: 'text',
        default: '',
        hint: tk('Wajib bila bisa diakses dari jaringan. Kosong = tanpa password.'),
        pattern: '^[A-Za-z0-9._~!@#%^*+=-]*$',
        patternMessage: tk('Gunakan huruf, angka, dan . _ ~ ! @ # % ^ * + = -')
      }
    ]
  },
  tasks(v) {
    const password = v.text('password')
    const network = networkSettings(v, 6379, 'Redis')
    if (network?.access === 'network' && password.length < 12) {
      throw new Error(t('Redis: bila dibuka ke jaringan, isi password minimal 12 karakter.'))
    }
    const settings =
      network ?? (password ? { port: 6379, access: 'local', allowFrom: 'any' } : null)
    const port = settings?.port ?? 6379
    return [
      aptInstall('Pasang Redis', 'redis-server'),
      serviceRunning('Pastikan Redis berjalan', 'redis-server'),
      ...(settings ? redisNetworkTasks(settings as NetworkSettings, password) : []),
      accessInfo({
        title: 'Redis',
        url: `redis://${hostFor(network)}:${port}`,
        password: password || undefined,
        note: `${accessNote(network)} ${password ? 'Pakai password di atas (AUTH).' : 'Tanpa password.'}`
      })
    ]
  }
}
