import type {
  DbConnection,
  DbContainer,
  DbEngine,
  DbEngineState,
  DbOperation,
  DbPrivilege
} from '@shared/types'
import type { JobFile } from '../ansible/executor'
import { tk } from '@shared/i18n'
import { t } from '../app/locale'
import { renderPlaybook } from '../provisioning/composer'
import type { AnsibleTask } from '../provisioning/recipe'

/**
 * Database yang berjalan di container Docker. Tidak memakai modul community.postgresql/mysql
 * (driver Python di host tidak bisa menjangkau socket di dalam container); perintah SQL
 * dikirim lewat `docker exec -i` memakai klien psql/mysql bawaan image itu sendiri.
 */

export const CONTAINER_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/

export function containerName(value: unknown): string {
  const name = String(value ?? '').trim()
  if (!CONTAINER_NAME.test(name)) throw new Error(t('Nama container tidak valid.'))
  return name
}

/**
 * Login superuser di dalam container, dibaca dari environment image resmi (postgres, mysql,
 * mariadb) maupun Bitnami, termasuk varian *_FILE (Docker secrets). Password tidak pernah
 * keluar dari container.
 */
export const PG_EXEC = [
  'P=; U=',
  'if [ -n "$POSTGRES_PASSWORD_FILE" ] && [ -r "$POSTGRES_PASSWORD_FILE" ]; then P=$(cat "$POSTGRES_PASSWORD_FILE"); fi',
  'if [ -n "$POSTGRESQL_POSTGRES_PASSWORD" ]; then U=postgres; P=$POSTGRESQL_POSTGRES_PASSWORD',
  'elif [ -n "$POSTGRESQL_PASSWORD" ]; then U=${POSTGRESQL_USERNAME:-postgres}; P=$POSTGRESQL_PASSWORD',
  'else U=${POSTGRES_USER:-postgres}; P=${POSTGRES_PASSWORD:-$P}; fi',
  'PGPASSWORD="$P"; export PGPASSWORD',
  'exec psql -v ON_ERROR_STOP=1 -XAtq -U "$U" -d postgres'
].join('\n')

export const MYSQL_EXEC = [
  'P=${MARIADB_ROOT_PASSWORD:-$MYSQL_ROOT_PASSWORD}',
  'F=${MARIADB_ROOT_PASSWORD_FILE:-$MYSQL_ROOT_PASSWORD_FILE}',
  'if [ -z "$P" ] && [ -n "$F" ] && [ -r "$F" ]; then P=$(cat "$F"); fi',
  'C=$(command -v mariadb || command -v mysql)',
  'MYSQL_PWD="$P" exec "$C" -uroot -N -B -r'
].join('\n')

export const EXEC_SHELL: Record<DbEngine, string> = { postgresql: PG_EXEC, mysql: MYSQL_EXEC }

export const DOCKER_SCRIPT = 'files/seasible_db_docker.py'

/**
 * Skrip Python (dijalankan modul `script` di host) yang mencari container database yang
 * sedang berjalan, lalu membaca user dan database di dalamnya. Output: satu array JSON.
 * Variabel lingkungan container tidak pernah dicetak karena berisi password.
 */
export function dockerInspectScript(pgSql: string, mysqlSql: string): JobFile {
  const content = `#!/usr/bin/env python3
# Dibuat oleh Seasible: membaca database di container Docker. Hanya membaca.
import json, re, shutil, subprocess

PG_SQL = ${JSON.stringify(pgSql)}
MYSQL_SQL = ${JSON.stringify(mysqlSql)}
SHELL = {"postgresql": ${JSON.stringify(PG_EXEC)}, "mysql": ${JSON.stringify(MYSQL_EXEC)}}
IGNORE = re.compile(r"exporter|pgadmin|phpmyadmin|adminer|pgbouncer|pgcat|odyssey|backup|dump|proxysql|router|metabase|grafana", re.I)
PG_IMAGE = re.compile(r"postgres|postgis|timescale|pgvector|supabase/postgres|paradedb|citus", re.I)
MYSQL_IMAGE = re.compile(r"mysql|mariadb|percona", re.I)


def run(cmd, data=None, timeout=60):
    try:
        p = subprocess.run(cmd, input=data, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                           universal_newlines=True, timeout=timeout)
        return p.returncode, p.stdout, p.stderr
    except subprocess.TimeoutExpired:
        return 124, "", "Waktu habis membaca database di container."
    except OSError as e:
        return 127, "", str(e)


def engine_of(c):
    config = c.get("Config") or {}
    image = config.get("Image") or ""
    repo = image.split("@")[0]
    tail = repo.rsplit("/", 1)[-1]
    if ":" in tail:
        repo = repo[: repo.rfind(":")]
    if IGNORE.search(repo):
        return None
    if PG_IMAGE.search(repo):
        return "postgresql"
    if MYSQL_IMAGE.search(repo):
        return "mysql"
    first = ((config.get("Cmd") or [""]) + [""])[0]
    if first in ("postgres",):
        return "postgresql"
    if first in ("mysqld", "mariadbd"):
        return "mysql"
    return None


def main():
    if not shutil.which("docker"):
        print("[]")
        return
    rc, out, _ = run(["docker", "ps", "-q", "--no-trunc"])
    ids = out.split()
    if rc != 0 or not ids:
        print("[]")
        return
    rc, out, _ = run(["docker", "inspect"] + ids)
    try:
        containers = json.loads(out) if rc == 0 else []
    except ValueError:
        containers = []
    found = []
    for c in containers:
        engine = engine_of(c)
        if not engine:
            continue
        ports = []
        for key, binds in ((c.get("NetworkSettings") or {}).get("Ports") or {}).items():
            port, _, proto = key.partition("/")
            if proto != "tcp" or not port.isdigit():
                continue
            for b in binds or []:
                ports.append({"container": int(port), "ip": b.get("HostIp") or "0.0.0.0",
                              "host": int(b.get("HostPort") or 0)})
            if not binds:
                ports.append({"container": int(port), "ip": "", "host": 0})
        sql = PG_SQL if engine == "postgresql" else MYSQL_SQL
        cid = c.get("Id", "")
        rc, out, err = run(["docker", "exec", "-i", cid, "sh", "-c", SHELL[engine]], sql)
        if rc != 0 and engine == "postgresql":
            rc2, out2, err2 = run(["docker", "exec", "-i", "-u", "postgres", cid, "sh", "-c", SHELL[engine]], sql)
            if rc2 == 0:
                rc, out, err = rc2, out2, err2
        found.append({
            "id": cid[:12],
            "name": (c.get("Name") or "").lstrip("/"),
            "image": (c.get("Config") or {}).get("Image") or "",
            "network": (c.get("HostConfig") or {}).get("NetworkMode") or "",
            "engine": engine,
            "ports": ports,
            "rc": rc,
            "stdout": out.strip(),
            "stderr": err.strip()[-600:],
        })
    print(json.dumps(found))


main()
`
  return { path: DOCKER_SCRIPT, content }
}

/* ---------- Hasil inspect ---------- */

export interface RawDockerPort {
  container: number
  ip: string
  host: number
}

export interface RawDockerInstance {
  id: string
  name: string
  image: string
  network: string
  engine: DbEngine
  ports: RawDockerPort[]
  rc: number
  stdout: string
  stderr: string
}

const LOOPBACK = /^(127\.|::1$|localhost$)/

/** Port yang dipublikasikan untuk port database di dalam container. */
export function containerConnection(
  engine: DbEngine,
  instance: RawDockerInstance,
  inner: number,
  hostListen: string[]
): DbConnection {
  const fallback = engine === 'postgresql' ? 5432 : 3306
  const containerPort = Number.isInteger(inner) && inner > 0 ? inner : fallback
  if (instance.network === 'host') {
    return {
      port: containerPort,
      listen: hostListen,
      localOnly: hostListen.length > 0 && hostListen.every((a) => LOOPBACK.test(a)),
      firewall: 'docker',
      containerPort,
      published: true
    }
  }
  const binds = instance.ports.filter((p) => p.container === containerPort && p.host > 0)
  if (binds.length === 0) {
    // Hanya terjangkau dari container lain di network yang sama, tidak dari host maupun internet.
    return {
      port: containerPort,
      listen: [],
      localOnly: true,
      firewall: 'docker',
      containerPort,
      published: false
    }
  }
  const listen = [...new Set(binds.map((b) => b.ip || '0.0.0.0'))]
  return {
    port: binds[0].host,
    listen,
    localOnly: listen.every((a) => LOOPBACK.test(a)),
    firewall: 'docker',
    containerPort,
    published: true
  }
}

export function containerOf(instance: RawDockerInstance): DbContainer {
  return {
    id: instance.id,
    name: instance.name,
    image: instance.image,
    ...(instance.network ? { network: instance.network } : {})
  }
}

/** Pesan galat yang bisa ditindaklanjuti untuk login superuser di container. */
export function containerError(engine: DbEngine, stderr: string): string {
  if (/access denied/i.test(stderr))
    return t(
      'Login root ditolak. Password root tidak ada di environment container (MYSQL_ROOT_PASSWORD / MARIADB_ROOT_PASSWORD), misalnya karena memakai RANDOM_ROOT_PASSWORD atau sudah diganti setelah container dibuat.'
    )
  if (/password authentication failed|no password supplied/i.test(stderr))
    return t(
      'Login superuser ditolak. Password di environment container (POSTGRES_PASSWORD) tidak cocok, biasanya karena password sudah diganti setelah volume dibuat.'
    )
  if (/permission denied for (table|relation) pg_authid|must be superuser/i.test(stderr))
    return t(
      'User di environment container (POSTGRES_USER) bukan superuser, jadi daftar user tidak bisa dibaca.'
    )
  if (/executable file not found|: not found/i.test(stderr))
    return t('Klien {client} tidak ada di image container ini.', {
      client: engine === 'postgresql' ? 'psql' : 'mysql/mariadb'
    })
  return stderr.trim() || t('Gagal membaca database di container.')
}

/* ---------- Operasi ---------- */

const SQL_VAR = 'seasible_db_sql'
const PASSWORD_VAR = 'seasible_db_password'
const VARS_FILE = 'vars/database.yml'
/** Pengganti password kosong: `replace('')` akan menyisipkan sensor di antara setiap karakter. */
const NO_PASSWORD = '@@seasible-no-password@@'

const pgIdent = (name: string): string => `"${name.replace(/"/g, '""')}"`
const pgLiteral = (text: string): string => `'${text.replace(/'/g, "''")}'`
const myIdent = (name: string): string => `\`${name.replace(/`/g, '``')}\``
const myLiteral = (text: string): string => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`
const myAccount = (user: string, host?: string): string =>
  `${myLiteral(user)}@${myLiteral(host ?? '%')}`

function pgRequireUser(user: string): string {
  return `DO $$BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = ${pgLiteral(user)}) THEN RAISE EXCEPTION 'User ${user} tidak ditemukan.'; END IF; END$$;`
}

function pgCreateDatabase(name: string, owner?: string): string {
  const statement = `CREATE DATABASE ${pgIdent(name)}${owner ? ` OWNER ${pgIdent(owner)}` : ''} ENCODING 'UTF8' TEMPLATE template0`
  return `SELECT ${pgLiteral(statement)} WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = ${pgLiteral(name)})\n\\gexec`
}

function pgGrant(user: string, database: string, privilege: DbPrivilege): string[] {
  const readonly = privilege === 'readonly'
  const role = pgIdent(user)
  return [
    pgRequireUser(user),
    `GRANT ${readonly ? 'CONNECT' : 'ALL'} ON DATABASE ${pgIdent(database)} TO ${role};`,
    `\\connect ${pgIdent(database)}`,
    `GRANT ${readonly ? 'USAGE' : 'ALL'} ON SCHEMA public TO ${role};`,
    `GRANT ${readonly ? 'SELECT' : 'ALL'} ON ALL TABLES IN SCHEMA public TO ${role};`,
    ...(readonly ? [] : [`GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO ${role};`])
  ]
}

export function postgresSql(op: DbOperation): string[] {
  switch (op.kind) {
    case 'createUser': {
      const flags = ['LOGIN', op.createDb ? 'CREATEDB' : '', op.superuser ? 'SUPERUSER' : '']
      return [
        `DO $$BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = ${pgLiteral(op.name)}) THEN CREATE ROLE ${pgIdent(op.name)}; END IF; END$$;`,
        `ALTER ROLE ${pgIdent(op.name)} ${flags.filter(Boolean).join(' ')} PASSWORD ${pgLiteral(op.password)};`,
        ...(op.database ? [pgCreateDatabase(op.database, op.name)] : [])
      ]
    }
    case 'createDatabase':
      return [...(op.owner ? [pgRequireUser(op.owner)] : []), pgCreateDatabase(op.name, op.owner)]
    case 'grant':
      return pgGrant(op.user, op.database, op.privilege)
    case 'setPassword':
      return [
        pgRequireUser(op.user),
        `ALTER ROLE ${pgIdent(op.user)} PASSWORD ${pgLiteral(op.password)};`
      ]
    case 'dropUser':
      return [`DROP ROLE IF EXISTS ${pgIdent(op.user)};`]
    case 'dropDatabase':
      return [`DROP DATABASE IF EXISTS ${pgIdent(op.name)};`]
    case 'configure':
      throw new Error(t(CONFIGURE_ERROR))
  }
}

export function mysqlSql(op: DbOperation): string[] {
  switch (op.kind) {
    case 'createUser': {
      const account = myAccount(op.name, op.host)
      return [
        `CREATE USER IF NOT EXISTS ${account} IDENTIFIED BY ${myLiteral(op.password)};`,
        `ALTER USER ${account} IDENTIFIED BY ${myLiteral(op.password)};`,
        ...(op.database
          ? [
              `CREATE DATABASE IF NOT EXISTS ${myIdent(op.database)} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
              `GRANT ALL PRIVILEGES ON ${myIdent(op.database)}.* TO ${account};`
            ]
          : [])
      ]
    }
    case 'createDatabase':
      return [
        `CREATE DATABASE IF NOT EXISTS ${myIdent(op.name)} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
      ]
    case 'grant':
      return [
        `GRANT ${op.privilege === 'readonly' ? 'SELECT' : 'ALL PRIVILEGES'} ON ${myIdent(op.database)}.* TO ${myAccount(op.user, op.host)};`
      ]
    case 'setPassword':
      return [`ALTER USER ${myAccount(op.user, op.host)} IDENTIFIED BY ${myLiteral(op.password)};`]
    case 'dropUser':
      return [`DROP USER IF EXISTS ${myAccount(op.user, op.host)};`]
    case 'dropDatabase':
      return [`DROP DATABASE IF EXISTS ${myIdent(op.name)};`]
    case 'configure':
      throw new Error(t(CONFIGURE_ERROR))
  }
}

const CONFIGURE_ERROR = tk(
  'Port dan akses database di container diatur oleh Docker (opsi ports di docker compose atau -p di docker run), bukan dari sini.'
)

const LABEL: Record<DbOperation['kind'], string> = {
  createUser: 'Buat user',
  createDatabase: 'Buat database',
  grant: 'Beri hak akses',
  setPassword: 'Ganti password',
  dropUser: 'Hapus user',
  dropDatabase: 'Hapus database',
  configure: 'Ubah port & akses'
}

/**
 * Playbook satu operasi di container. SQL (yang bisa berisi password) ditulis di file vars
 * terpisah bertanda !unsafe dan tidak pernah dicetak ke log; galatnya dicetak dengan password
 * disamarkan.
 */
export function buildContainerOperationPlaybook(
  engine: DbEngine,
  container: string,
  op: DbOperation
): { content: string; files: JobFile[] } {
  const sql = (engine === 'postgresql' ? postgresSql(op) : mysqlSql(op)).join('\n')
  const password = 'password' in op ? op.password : ''
  const vars = [
    '# Dibuat oleh Seasible. Dihapus otomatis setelah run.',
    `${SQL_VAR}: !unsafe ${JSON.stringify(sql)}`,
    `${PASSWORD_VAR}: !unsafe ${JSON.stringify(password || NO_PASSWORD)}`
  ].join('\n')

  const register = 'seasible_db_exec'
  const tasks: AnsibleTask[] = [
    {
      name: `Database | ${LABEL[op.kind]} di container ${container}`,
      'ansible.builtin.command': {
        argv: ['docker', 'exec', '-i', container, 'sh', '-c', EXEC_SHELL[engine]],
        stdin: `{{ ${SQL_VAR} }}`
      },
      register,
      no_log: true,
      failed_when: false,
      changed_when: `${register}.rc == 0`
    },
    {
      name: 'Database | Hasil',
      'ansible.builtin.fail': {
        msg: `{{ ((${register}.stderr | default('')) or (${register}.stdout | default('')) or 'Perintah gagal.') | replace(${PASSWORD_VAR}, '********') }}`
      },
      when: `${register}.rc != 0`
    }
  ]

  const play = {
    name: `Database | ${engine === 'postgresql' ? 'PostgreSQL' : 'MySQL/MariaDB'} (container ${container}): ${LABEL[op.kind]}`,
    hosts: 'all',
    become: true,
    gather_facts: false,
    vars_files: [VARS_FILE],
    tasks
  }
  return { content: renderPlaybook([play]), files: [{ path: VARS_FILE, content: vars + '\n' }] }
}

/** Instance kosong untuk container yang gagal dibaca. */
export function emptyContainerState(instance: RawDockerInstance): DbEngineState {
  return { installed: true, users: [], databases: [], container: containerOf(instance) }
}
