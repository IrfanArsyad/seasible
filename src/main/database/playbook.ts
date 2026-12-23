import type { DbEngine, DbOperation } from '@shared/types'
import type { JobFile } from '../ansible/executor'
import { t } from '../app/locale'
import { renderPlaybook } from '../provisioning/composer'
import type { AnsibleTask } from '../provisioning/recipe'
import { DOCKER_SCRIPT, dockerInspectScript } from './docker'
import { mysqlNetworkTasks, PG_PORT, pgDetectPort, pgNetworkTasks } from './network'

/** Penanda baris debug yang dibaca `parseInspectLog`. */
export const INSPECT_MARKER = 'SEASIBLE_DB:'

export const VARS_FILE = 'vars/database.yml'
const PASSWORD_VAR = 'seasible_db_password'
const PASSWORD_REF = `{{ ${PASSWORD_VAR} }}`
const MYSQL_SOCKET = '/run/mysqld/mysqld.sock'

export interface BuiltPlaybook {
  content: string
  files: JobFile[]
}

/* ---------- Inspect ---------- */

const PG_INSPECT_SQL = [
  'SELECT json_build_object(',
  "'users', COALESCE((SELECT json_agg(json_build_object('name', rolname, 'superuser', rolsuper,",
  "'canLogin', rolcanlogin, 'createDb', rolcreatedb, 'hasPassword', rolpassword IS NOT NULL)",
  "ORDER BY rolname) FROM pg_authid WHERE rolname !~ '^pg_'), '[]'::json),",
  "'databases', COALESCE((SELECT json_agg(json_build_object('name', datname,",
  "'owner', pg_get_userbyid(datdba)) ORDER BY datname)",
  "FROM pg_database WHERE NOT datistemplate), '[]'::json),",
  "'port', current_setting('port'), 'version', current_setting('server_version'),",
  "'rules', COALESCE((SELECT json_agg(concat_ws(' ', type, array_to_string(database, ','),",
  "array_to_string(user_name, ','), address, netmask, auth_method) ORDER BY line_number)",
  "FROM pg_hba_file_rules WHERE error IS NULL), '[]'::json))"
].join(' ')

const MYSQL_INSPECT_SQL = [
  'SELECT JSON_OBJECT(',
  "'users', IFNULL((SELECT JSON_ARRAYAGG(JSON_OBJECT('name', User, 'host', Host, 'plugin', plugin,",
  "'hasPassword', authentication_string NOT IN ('', 'invalid'))) FROM mysql.user",
  "WHERE User NOT IN ('', 'mysql.sys', 'mariadb.sys', 'mysql.session', 'mysql.infoschema')), JSON_ARRAY()),",
  "'databases', IFNULL((SELECT JSON_ARRAYAGG(JSON_OBJECT('name', SCHEMA_NAME))",
  'FROM information_schema.SCHEMATA',
  "WHERE SCHEMA_NAME NOT IN ('information_schema', 'performance_schema', 'mysql', 'sys')), JSON_ARRAY()),",
  "'port', @@port, 'version', @@version)"
].join(' ')

const engineSummary = (has: string, query: string): string =>
  [
    `'installed': ${has}.rc | default(1) == 0`,
    `'rc': ${query}.rc | default(-1)`,
    `'stdout': ${query}.stdout | default('')`,
    `'stderr': ${query}.stderr | default('')`,
    `'msg': ${query}.msg | default('')`
  ].join(', ')

const quietCheck = { failed_when: false, changed_when: false }

/** Playbook yang membaca user dan database PostgreSQL serta MySQL/MariaDB di setiap host. */
export function buildInspectPlaybook(): BuiltPlaybook {
  const tasks: AnsibleTask[] = [
    {
      name: 'Database | Cek PostgreSQL',
      'ansible.builtin.shell': 'command -v psql',
      register: 'seasible_has_pg',
      ...quietCheck
    },
    ...pgDetectPort().map((task) => ({ ...task, when: 'seasible_has_pg.rc == 0' })),
    {
      name: 'Database | Baca user dan database PostgreSQL',
      'ansible.builtin.command': {
        argv: ['psql', '-XAtq', '-d', 'postgres', '-c', PG_INSPECT_SQL]
      },
      become_user: 'postgres',
      environment: { PGPORT: PG_PORT },
      when: 'seasible_has_pg.rc == 0',
      register: 'seasible_pg',
      ...quietCheck
    },
    {
      name: 'Database | Cek MySQL/MariaDB',
      'ansible.builtin.shell': 'command -v mysql',
      register: 'seasible_has_mysql',
      ...quietCheck
    },
    {
      name: 'Database | Baca user dan database MySQL/MariaDB',
      'ansible.builtin.command': {
        argv: ['mysql', '--protocol=socket', '-N', '-B', '-r', '-e', MYSQL_INSPECT_SQL]
      },
      when: 'seasible_has_mysql.rc == 0',
      register: 'seasible_mysql',
      ...quietCheck
    },
    {
      name: 'Database | Baca database di container Docker',
      'ansible.builtin.script': { cmd: DOCKER_SCRIPT, executable: 'python3' },
      register: 'seasible_db_docker',
      ...quietCheck
    },
    {
      name: 'Database | Baca port yang didengarkan',
      'ansible.builtin.shell': 'ss -ltnpH 2>/dev/null || true',
      register: 'seasible_db_listen',
      ...quietCheck
    },
    {
      name: 'Database | Baca firewall',
      'ansible.builtin.shell':
        'if command -v ufw >/dev/null 2>&1; then ufw status 2>/dev/null; else echo SEASIBLE_NO_UFW; fi',
      register: 'seasible_db_ufw',
      ...quietCheck
    },
    {
      name: 'Database | Ringkasan',
      'ansible.builtin.debug': {
        msg:
          `${INSPECT_MARKER}{{ { ` +
          `'postgresql': { ${engineSummary('seasible_has_pg', 'seasible_pg')} }, ` +
          `'mysql': { ${engineSummary('seasible_has_mysql', 'seasible_mysql')} }, ` +
          `'listen': seasible_db_listen.stdout | default(''), ` +
          `'docker': seasible_db_docker.stdout | default('[]'), ` +
          `'ufw': seasible_db_ufw.stdout | default('') ` +
          `} | to_json | b64encode }}`
      }
    }
  ]

  return {
    content: renderPlaybook([
      { name: 'Database | Baca isi server', hosts: 'all', become: true, gather_facts: false, tasks }
    ]),
    files: [dockerInspectScript(PG_INSPECT_SQL, MYSQL_INSPECT_SQL)]
  }
}

/* ---------- Operasi ---------- */

/** YAML single-quoted dengan tag !unsafe agar Ansible tidak pernah merender isinya sebagai Jinja. */
export function passwordVarsFile(password: string): JobFile {
  const escaped = password.replace(/'/g, "''")
  return {
    path: VARS_FILE,
    content: `# Dibuat oleh Seasible. Dihapus otomatis setelah run.\n${PASSWORD_VAR}: !unsafe '${escaped}'\n`
  }
}

const asPostgres = { become_user: 'postgres' }
/** Port dibaca dari socket (`pgDetectPort`), supaya PostgreSQL di port custom tetap terjangkau. */
const pgLogin = { login_port: PG_PORT }
const mysqlLogin = { login_unix_socket: MYSQL_SOCKET }
const secret = { no_log: true }
const mysqlAccount = (user: string, host?: string): string => `'${user}'@'${host ?? 'localhost'}'`

function ensureDriver(engine: DbEngine): AnsibleTask {
  const pkg = engine === 'postgresql' ? 'python3-psycopg2' : 'python3-pymysql'
  return {
    name: `Database | Pastikan ${pkg} terpasang`,
    'ansible.builtin.apt': {
      name: pkg,
      state: 'present',
      update_cache: true,
      cache_valid_time: 3600
    }
  }
}

/** Gagal dengan pesan jelas bila user belum ada, supaya modul tidak diam-diam membuat user baru. */
function requireUser(engine: DbEngine, user: string, host?: string): AnsibleTask[] {
  const register = 'seasible_user_check'
  const message = t('User {user} tidak ditemukan.', {
    user: engine === 'mysql' ? mysqlAccount(user, host) : user
  })
  if (engine === 'postgresql') {
    return [
      {
        name: `Database | Cek user ${user}`,
        'community.postgresql.postgresql_query': {
          ...pgLogin,
          db: 'postgres',
          query: 'SELECT 1 FROM pg_roles WHERE rolname = %s',
          positional_args: [user]
        },
        ...asPostgres,
        register,
        changed_when: false
      },
      {
        name: `Database | Pastikan user ${user} ada`,
        'ansible.builtin.fail': { msg: message },
        when: `${register}.rowcount == 0`
      }
    ]
  }
  return [
    {
      name: `Database | Cek user ${mysqlAccount(user, host)}`,
      'community.mysql.mysql_query': {
        ...mysqlLogin,
        query: 'SELECT 1 FROM mysql.user WHERE User = %s AND Host = %s',
        positional_args: [user, host ?? 'localhost']
      },
      register,
      changed_when: false
    },
    {
      name: `Database | Pastikan user ${mysqlAccount(user, host)} ada`,
      'ansible.builtin.fail': { msg: message },
      when: `${register}.rowcount[0] == 0`
    }
  ]
}

function pgCreateDatabase(name: string, owner?: string): AnsibleTask {
  return {
    name: `Database | Buat database ${name}`,
    'community.postgresql.postgresql_db': {
      ...pgLogin,
      name,
      ...(owner ? { owner } : {}),
      encoding: 'UTF-8',
      template: 'template0'
    },
    ...asPostgres
  }
}

function mysqlCreateDatabase(name: string): AnsibleTask {
  return {
    name: `Database | Buat database ${name}`,
    'community.mysql.mysql_db': {
      ...mysqlLogin,
      name,
      encoding: 'utf8mb4',
      collation: 'utf8mb4_unicode_ci'
    }
  }
}

function pgGrant(user: string, database: string, readonly: boolean): AnsibleTask[] {
  const base = { db: database, roles: user }
  const label = readonly ? 'baca saja' : 'penuh'
  const tasks: AnsibleTask[] = [
    {
      name: `Database | Hak ${label} ${user} pada database ${database}`,
      'community.postgresql.postgresql_privs': {
        ...pgLogin,
        ...base,
        type: 'database',
        privs: readonly ? 'CONNECT' : 'ALL'
      },
      ...asPostgres
    },
    {
      name: `Database | Hak ${label} ${user} pada schema public`,
      'community.postgresql.postgresql_privs': {
        ...pgLogin,
        ...base,
        type: 'schema',
        objs: 'public',
        privs: readonly ? 'USAGE' : 'ALL'
      },
      ...asPostgres
    },
    {
      name: `Database | Hak ${label} ${user} pada tabel di schema public`,
      'community.postgresql.postgresql_privs': {
        ...pgLogin,
        ...base,
        type: 'table',
        objs: 'ALL_IN_SCHEMA',
        schema: 'public',
        privs: readonly ? 'SELECT' : 'ALL'
      },
      ...asPostgres
    }
  ]
  if (!readonly) {
    tasks.push({
      name: `Database | Hak penuh ${user} pada sequence di schema public`,
      'community.postgresql.postgresql_privs': {
        ...pgLogin,
        ...base,
        type: 'sequence',
        objs: 'ALL_IN_SCHEMA',
        schema: 'public',
        privs: 'ALL'
      },
      ...asPostgres
    })
  }
  return tasks
}

function mysqlGrant(
  user: string,
  host: string | undefined,
  database: string,
  readonly: boolean
): AnsibleTask {
  return {
    name: `Database | Hak ${readonly ? 'baca saja' : 'penuh'} ${mysqlAccount(user, host)} pada ${database}`,
    'community.mysql.mysql_user': {
      ...mysqlLogin,
      name: user,
      host: host ?? 'localhost',
      priv: `${database}.*:${readonly ? 'SELECT' : 'ALL'}`,
      append_privs: true,
      state: 'present'
    }
  }
}

function postgresTasks(op: DbOperation): AnsibleTask[] {
  switch (op.kind) {
    case 'createUser': {
      const flags = [
        'LOGIN',
        ...(op.createDb ? ['CREATEDB'] : []),
        ...(op.superuser ? ['SUPERUSER'] : [])
      ]
      return [
        {
          name: `Database | Buat user ${op.name}`,
          'community.postgresql.postgresql_user': {
            ...pgLogin,
            name: op.name,
            password: PASSWORD_REF,
            role_attr_flags: flags.join(',')
          },
          ...asPostgres,
          ...secret
        },
        ...(op.database ? [pgCreateDatabase(op.database, op.name)] : [])
      ]
    }
    case 'createDatabase':
      return [pgCreateDatabase(op.name, op.owner)]
    case 'grant':
      return [
        ...requireUser('postgresql', op.user),
        ...pgGrant(op.user, op.database, op.privilege === 'readonly')
      ]
    case 'setPassword':
      return [
        ...requireUser('postgresql', op.user),
        {
          name: `Database | Ganti password ${op.user}`,
          'community.postgresql.postgresql_user': {
            ...pgLogin,
            name: op.user,
            password: PASSWORD_REF
          },
          ...asPostgres,
          ...secret
        }
      ]
    case 'dropUser':
      return [
        {
          name: `Database | Hapus user ${op.user}`,
          'community.postgresql.postgresql_user': {
            ...pgLogin,
            name: op.user,
            state: 'absent'
          },
          ...asPostgres
        }
      ]
    case 'dropDatabase':
      return [
        {
          name: `Database | Hapus database ${op.name}`,
          'community.postgresql.postgresql_db': {
            ...pgLogin,
            name: op.name,
            state: 'absent'
          },
          ...asPostgres
        }
      ]
    case 'configure':
      return pgNetworkTasks(op)
  }
}

function mysqlTasks(op: DbOperation): AnsibleTask[] {
  switch (op.kind) {
    case 'createUser':
      return [
        {
          name: `Database | Buat user ${mysqlAccount(op.name, op.host)}`,
          'community.mysql.mysql_user': {
            ...mysqlLogin,
            name: op.name,
            host: op.host ?? 'localhost',
            password: PASSWORD_REF,
            state: 'present'
          },
          ...secret
        },
        ...(op.database
          ? [mysqlCreateDatabase(op.database), mysqlGrant(op.name, op.host, op.database, false)]
          : [])
      ]
    case 'createDatabase':
      return [mysqlCreateDatabase(op.name)]
    case 'grant':
      return [
        ...requireUser('mysql', op.user, op.host),
        mysqlGrant(op.user, op.host, op.database, op.privilege === 'readonly')
      ]
    case 'setPassword':
      return [
        ...requireUser('mysql', op.user, op.host),
        {
          name: `Database | Ganti password ${mysqlAccount(op.user, op.host)}`,
          'community.mysql.mysql_user': {
            ...mysqlLogin,
            name: op.user,
            host: op.host ?? 'localhost',
            password: PASSWORD_REF,
            update_password: 'always',
            state: 'present'
          },
          ...secret
        }
      ]
    case 'dropUser':
      return [
        {
          name: `Database | Hapus user ${mysqlAccount(op.user, op.host)}`,
          'community.mysql.mysql_user': {
            ...mysqlLogin,
            name: op.user,
            host: op.host ?? 'localhost',
            state: 'absent'
          }
        }
      ]
    case 'dropDatabase':
      return [
        {
          name: `Database | Hapus database ${op.name}`,
          'community.mysql.mysql_db': { ...mysqlLogin, name: op.name, state: 'absent' }
        }
      ]
    case 'configure':
      return mysqlNetworkTasks(op)
  }
}

const ENGINE_LABEL: Record<DbEngine, string> = { postgresql: 'PostgreSQL', mysql: 'MySQL/MariaDB' }

const OPERATION_LABEL: Record<DbOperation['kind'], string> = {
  createUser: 'Buat user',
  createDatabase: 'Buat database',
  grant: 'Beri hak akses',
  setPassword: 'Ganti password',
  dropUser: 'Hapus user',
  dropDatabase: 'Hapus database',
  configure: 'Ubah port & akses'
}

/**
 * Playbook untuk satu operasi yang sudah divalidasi (lihat `cleanOperation`).
 * Password tidak pernah ditulis di playbook, melainkan di file vars terpisah.
 */
export function buildOperationPlaybook(engine: DbEngine, op: DbOperation): BuiltPlaybook {
  const files = 'password' in op ? [passwordVarsFile(op.password)] : []
  const tasks =
    op.kind === 'configure'
      ? engine === 'postgresql'
        ? postgresTasks(op)
        : mysqlTasks(op)
      : [
          ensureDriver(engine),
          ...(engine === 'postgresql' ? [...pgDetectPort(), ...postgresTasks(op)] : mysqlTasks(op))
        ]

  const play = {
    name: `Database | ${ENGINE_LABEL[engine]}: ${OPERATION_LABEL[op.kind]}`,
    hosts: 'all',
    become: true,
    gather_facts: false,
    ...(files.length ? { vars_files: [VARS_FILE] } : {}),
    tasks
  }

  return { content: renderPlaybook([play]), files }
}
