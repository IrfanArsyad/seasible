import { t } from '../app/locale'
import { runRoot, sq } from '../clone/remote'
import { clipOutput } from './output'
import { DENIED, field, findHost, open, type ServerToolContext } from './server-shared'

/**
 * Query SQL langsung ke MySQL/MariaDB atau PostgreSQL di server. Login diselesaikan di server
 * itu sendiri (socket root, debian.cnf, environment container, atau .env aplikasi), jadi password
 * database tidak pernah terlihat oleh AI. Query baca berjalan di transaksi read-only tanpa izin;
 * query yang mengubah data dan impor dump menunggu persetujuan.
 */
export const SQL_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'sql_query',
      description:
        'Jalankan SQL di MySQL/MariaDB atau PostgreSQL di server, atau impor file dump (.sql / .sql.gz) yang sudah ada di server. Login otomatis tanpa perlu password: root lewat socket (atau /etc/mysql/debian.cnf, user postgres), environment container Docker (isi container), atau kredensial DB_* dari file .env aplikasi (isi env_file). Password tidak pernah ditampilkan. SELECT/SHOW/DESCRIBE/EXPLAIN langsung jalan di transaksi read-only; perubahan data, DDL, dan impor butuh persetujuan pengguna. Pakai LIMIT untuk tabel besar.',
      parameters: {
        type: 'object',
        properties: {
          host: { type: 'string', description: 'Nama host di inventory.' },
          engine: {
            type: 'string',
            enum: ['mysql', 'postgresql'],
            description: 'MySQL/MariaDB atau PostgreSQL.'
          },
          database: {
            type: 'string',
            description: 'Nama database. Kosong: tanpa database (atau DB_DATABASE dari env_file).'
          },
          query: {
            type: 'string',
            description:
              'SQL yang dijalankan, boleh beberapa pernyataan dipisah titik koma. Kosongkan bila memakai import_file.'
          },
          import_file: {
            type: 'string',
            description:
              'Opsional: path absolut dump di server (.sql, .sql.gz, .gz) untuk diimpor ke database. Butuh persetujuan.'
          },
          container: {
            type: 'string',
            description:
              'Opsional: nama container Docker tempat database berjalan (lihat docker ps).'
          },
          env_file: {
            type: 'string',
            description:
              'Opsional: path .env aplikasi (mis. Laravel) untuk login dengan DB_HOST/DB_PORT/DB_USERNAME/DB_PASSWORD/DB_DATABASE.'
          }
        },
        required: ['host', 'engine']
      }
    }
  }
] as const

type Engine = 'mysql' | 'postgresql'

/** Batas hasil query yang dikirim dari server. */
const MAX_OUTPUT = 200_000
const NAME = /^[\w$.-]{1,64}$/
const CONTAINER = /^[\w][\w.-]{0,127}$/
const READ_STATEMENT = /^(select|show|describe|desc|explain|with|values|table|use)\b/i
const DANGER =
  /\b(drop\s+(database|schema|table)|truncate\b|delete\s+from\s+[\w`".]+\s*(;|$)|update\s+[\w`".]+\s+set\b(?![\s\S]*\bwhere\b)|alter\s+user|grant\s+all)/i

/** Pisah pernyataan secara kasar (titik koma di luar tanda kutip). */
export function splitStatements(sql: string): string[] {
  const out: string[] = []
  let current = ''
  let quote: string | null = null
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i]
    if (quote) {
      if (ch === '\\' && quote !== '`') {
        current += ch + (sql[i + 1] ?? '')
        i++
        continue
      }
      if (ch === quote) quote = null
    } else if (ch === "'" || ch === '"' || ch === '`') quote = ch
    else if (ch === ';') {
      if (current.trim()) out.push(current.trim())
      current = ''
      continue
    }
    current += ch
  }
  if (current.trim()) out.push(current.trim())
  return out
}

/** Buang komentar baris di awal supaya jenis pernyataan terbaca. */
const leading = (statement: string): string =>
  statement.replace(/^(\s*(--[^\n]*\n|#[^\n]*\n|\/\*[\s\S]*?\*\/))*\s*/, '')

export function isReadOnlySql(sql: string): boolean {
  const statements = splitStatements(sql)
  return statements.length > 0 && statements.every((s) => READ_STATEMENT.test(leading(s)))
}

export function sqlDanger(sql: string): string {
  const match = DANGER.exec(sql)
  return match ? t('SQL berisiko: {sql}', { sql: match[0].trim().replace(/\s+/g, ' ') }) : ''
}

/** Bungkus query baca di transaksi read-only supaya dijamin tidak mengubah data. */
export function readOnlyWrap(engine: Engine, sql: string): string {
  const body = splitStatements(sql).join(';\n')
  return engine === 'mysql'
    ? `SET SESSION TRANSACTION READ ONLY;\nSTART TRANSACTION READ ONLY;\n${body};\nROLLBACK;\n`
    : `BEGIN READ ONLY;\n${body};\nROLLBACK;\n`
}

/** Fungsi shell `v KEY` yang membaca nilai dari file .env tanpa menampilkannya. */
const ENV_READER = [
  'v() { sed -n "s/^[[:space:]]*\\(export[[:space:]]\\+\\)\\?$1[[:space:]]*=[[:space:]]*//p" "$ENVF" | tail -n 1 | sed -e \'s/[[:space:]]*$//\' -e \'s/^"\\(.*\\)"$/\\1/\' -e "s/^\'\\(.*\\)\'$/\\1/"; }'
].join('\n')

/**
 * Skrip yang membaca SQL dari stdin (atau file dump) lalu mengirimnya ke klien database.
 * Variabel: DB, CT (container), ENVF (file .env), IMPORT (file dump).
 */
export function clientScript(engine: Engine): string {
  const feed = [
    'feed() {',
    '  if [ -z "$IMPORT" ]; then cat; return; fi',
    '  [ -r "$IMPORT" ] || { echo "@@noimport" >&2; return 3; }',
    '  case "$IMPORT" in *.gz) gzip -dc "$IMPORT" || echo "@@gzerr" >&2 ;; *) cat "$IMPORT" ;; esac',
    '}'
  ].join('\n')

  return wrap(engine === 'mysql' ? mysqlScript(feed) : postgresScript(feed))
}

/** Hasil dibatasi 200 KB di server; kode keluar klien dikirim lewat stderr (@@rc). */
function wrap(body: string): string {
  return [
    'run_sql() {',
    body,
    '}',
    `{ run_sql; echo "@@rc $?" >&2; } | head -c ${MAX_OUTPUT}`
  ].join('\n')
}

function mysqlScript(feed: string): string {
  const inContainer = [
    'P=${MARIADB_ROOT_PASSWORD:-$MYSQL_ROOT_PASSWORD}',
    'F=${MARIADB_ROOT_PASSWORD_FILE:-$MYSQL_ROOT_PASSWORD_FILE}',
    'if [ -z "$P" ] && [ -n "$F" ] && [ -r "$F" ]; then P=$(cat "$F"); fi',
    'C=$(command -v mariadb || command -v mysql) || { echo "@@noclient" >&2; exit 3; }',
    'MYSQL_PWD="$P" exec "$C" -uroot --batch --raw ${SQLDB:+-D "$SQLDB"}'
  ].join('\n')
  return [
    feed,
    'if [ -n "$CT" ]; then',
    '  echo "@@login container" >&2',
    `  feed | docker exec -i -e SQLDB="$DB" "$CT" sh -c ${sq(inContainer)}`,
    '  return $?',
    'fi',
    'C=$(command -v mariadb || command -v mysql) || { echo "@@noclient" >&2; return 3; }',
    'if [ -n "$ENVF" ]; then',
    '  [ -r "$ENVF" ] || { echo "@@noenv" >&2; return 3; }',
    ENV_READER,
    '  H=$(v DB_HOST); PT=$(v DB_PORT); U=$(v DB_USERNAME); DBPW=$(v DB_PASSWORD)',
    '  [ -z "$DB" ] && DB=$(v DB_DATABASE)',
    '  [ -n "$U" ] || { echo "@@noenvuser" >&2; return 3; }',
    '  echo "@@login env $U" >&2',
    '  feed | MYSQL_PWD="$DBPW" "$C" -h "${H:-127.0.0.1}" -P "${PT:-3306}" -u "$U" --batch --raw ${DB:+-D "$DB"}',
    'elif "$C" --protocol=socket -uroot -e "SELECT 1" >/dev/null 2>&1; then',
    '  echo "@@login socket" >&2',
    '  feed | "$C" --protocol=socket -uroot --batch --raw ${DB:+-D "$DB"}',
    'elif [ -r /etc/mysql/debian.cnf ]; then',
    '  echo "@@login debian.cnf" >&2',
    '  feed | "$C" --defaults-file=/etc/mysql/debian.cnf --batch --raw ${DB:+-D "$DB"}',
    'else',
    '  echo "@@nologin" >&2; return 3',
    'fi'
  ].join('\n')
}

function postgresScript(feed: string): string {
  const pgFlags = '-X -v ON_ERROR_STOP=1 -A -F "$(printf \'\\t\')" -P footer=off'
  const inContainer = [
    'P=; U=',
    'if [ -n "$POSTGRES_PASSWORD_FILE" ] && [ -r "$POSTGRES_PASSWORD_FILE" ]; then P=$(cat "$POSTGRES_PASSWORD_FILE"); fi',
    'if [ -n "$POSTGRESQL_POSTGRES_PASSWORD" ]; then U=postgres; P=$POSTGRESQL_POSTGRES_PASSWORD',
    'elif [ -n "$POSTGRESQL_PASSWORD" ]; then U=${POSTGRESQL_USERNAME:-postgres}; P=$POSTGRESQL_PASSWORD',
    'else U=${POSTGRES_USER:-postgres}; P=${POSTGRES_PASSWORD:-$P}; fi',
    `PGPASSWORD="$P" exec psql ${pgFlags} -U "$U" -d "\${SQLDB:-postgres}"`
  ].join('\n')
  return [
    feed,
    'if [ -n "$CT" ]; then',
    '  echo "@@login container" >&2',
    `  feed | docker exec -i -e SQLDB="$DB" "$CT" sh -c ${sq(inContainer)}`,
    '  return $?',
    'fi',
    'command -v psql >/dev/null 2>&1 || { echo "@@noclient" >&2; return 3; }',
    'if [ -n "$ENVF" ]; then',
    '  [ -r "$ENVF" ] || { echo "@@noenv" >&2; return 3; }',
    ENV_READER,
    '  H=$(v DB_HOST); PT=$(v DB_PORT); U=$(v DB_USERNAME); DBPW=$(v DB_PASSWORD)',
    '  [ -z "$DB" ] && DB=$(v DB_DATABASE)',
    '  [ -n "$U" ] || { echo "@@noenvuser" >&2; return 3; }',
    '  echo "@@login env $U" >&2',
    `  feed | PGPASSWORD="$DBPW" psql ${pgFlags} -h "\${H:-127.0.0.1}" -p "\${PT:-5432}" -U "$U" -d "\${DB:-postgres}"`,
    'else',
    '  echo "@@login postgres" >&2',
    `  feed | runuser -u postgres -- psql ${pgFlags} -d "\${DB:-postgres}"`,
    'fi'
  ].join('\n')
}

const LOGIN_LABEL: Record<string, string> = {
  socket: 'root lewat socket',
  'debian.cnf': '/etc/mysql/debian.cnf',
  container: 'root di container',
  postgres: 'user postgres',
  env: 'kredensial dari .env'
}

function explainFailure(stderr: string, engine: Engine): string | null {
  if (stderr.includes('@@noclient'))
    return `Klien ${engine === 'mysql' ? 'mysql/mariadb' : 'psql'} tidak ada. Bila database di Docker, isi container.`
  if (stderr.includes('@@nologin'))
    return 'Tidak bisa login sebagai root lewat socket dan /etc/mysql/debian.cnf tidak ada. Isi env_file (.env aplikasi) atau container.'
  if (stderr.includes('@@noenvuser')) return 'File .env tidak berisi DB_USERNAME.'
  if (stderr.includes('@@noenv')) return 'File .env tidak bisa dibaca.'
  if (stderr.includes('@@noimport')) return 'File dump tidak ada atau tidak bisa dibaca.'
  if (stderr.includes('@@gzerr')) return 'File .gz rusak atau tidak lengkap (gzip gagal).'
  return null
}

export async function runSqlTool(
  args: Record<string, unknown>,
  ctx: ServerToolContext
): Promise<string> {
  const engine: Engine = args.engine === 'postgresql' ? 'postgresql' : 'mysql'
  const database = String(args.database ?? '').trim()
  if (database && !NAME.test(database)) return `Nama database "${database}" tidak valid.`
  const container = String(args.container ?? '').trim()
  if (container && !CONTAINER.test(container)) return `Nama container "${container}" tidak valid.`
  const envFile = String(args.env_file ?? '').trim()
  if (envFile && (!envFile.startsWith('/') || /[\0\n\r]/.test(envFile)))
    return 'env_file harus path absolut, misalnya /var/www/app/.env.'
  const importFile = String(args.import_file ?? '').trim()
  if (importFile && (!importFile.startsWith('/') || /[\0\n\r]/.test(importFile)))
    return 'import_file harus path absolut, misalnya /srv/backups/mysql/db.sql.gz.'
  const query = String(args.query ?? '').trim()
  if (!query && !importFile) return 'Isi query atau import_file.'
  if (query && importFile) return 'Pilih salah satu: query atau import_file.'

  const host = await findHost(ctx.inventory, args.host)
  const readOnly = Boolean(query) && isReadOnlySql(query)
  const where = `${host.name}${container ? ` · ${container}` : ''}${database ? ` · ${database}` : ''}`
  const summary = importFile
    ? t('Mengimpor {file} → {target}', { file: importFile, target: `${engine} ${where}` })
    : `${readOnly ? t('Baca SQL') : 'SQL'} ${query.split('\n')[0].slice(0, 80)} · ${where}`

  if (!readOnly) {
    const reason = importFile
      ? t('mengimpor dump ke database {name}; tabel bernama sama di dalam dump bisa ditimpa', {
          name: database || t('(dari file)')
        })
      : sqlDanger(query)
    const shown = importFile
      ? [
          field(t('impor'), importFile),
          field(t('ke'), `${engine}${database ? ` database ${database}` : ''}`)
        ].join('\n')
      : query.split('\n').slice(0, 60).join('\n')
    const allowed = await ctx.approve({
      title: importFile ? t('Impor database di') : t('Jalankan SQL yang mengubah data di'),
      command: [
        shown,
        container ? `container ${container}` : '',
        envFile ? t('login dengan kredensial dari {file}', { file: envFile }) : ''
      ]
        .filter(Boolean)
        .join('\n'),
      target: where,
      asRoot: true,
      reason
    })
    if (!allowed) {
      ctx.progress(summary, 'denied')
      return DENIED
    }
  }

  ctx.progress(summary, 'running')
  const side = await open(ctx, host)
  const started = Date.now()
  const timer = importFile
    ? setInterval(() => {
        const minutes = Math.round((Date.now() - started) / 60_000)
        ctx.progress(`${summary} · ${t('berjalan {n} menit', { n: minutes })}`, 'running')
      }, 30_000)
    : null
  try {
    const script = [
      `DB=${sq(database)}`,
      `CT=${sq(container)}`,
      `ENVF=${sq(envFile)}`,
      `IMPORT=${sq(importFile)}`,
      clientScript(engine)
    ].join('\n')
    const result = await runRoot(side.client, script, side.password, {
      input: importFile ? '' : readOnly ? readOnlyWrap(engine, query) : `${query}\n`,
      timeoutMs: importFile ? 6 * 60 * 60_000 : 5 * 60_000,
      signal: ctx.signal,
      fullStdout: true
    })
    const rc = Number(/@@rc (\d+)/.exec(result.stderr)?.[1] ?? result.code)
    const truncated = result.stdout.length >= MAX_OUTPUT - 1
    const login = /@@login (\S+)/.exec(result.stderr)?.[1] ?? ''
    const errors = result.stderr
      .split('\n')
      .filter((l) => l.trim() && !l.startsWith('@@'))
      .join('\n')
    const failure = explainFailure(result.stderr, engine)
    const ok = (rc === 0 || (truncated && rc === 141)) && !failure
    ctx.progress(summary, ok ? 'done' : 'error')
    return JSON.stringify({
      ok,
      login: LOGIN_LABEL[login] ?? (login || undefined),
      read_only: readOnly || undefined,
      duration: `${Math.round((Date.now() - started) / 1000)} detik`,
      error: failure ?? (ok ? undefined : clipOutput(errors || `kode keluar ${rc}`)),
      truncated: truncated || undefined,
      warnings: ok && errors ? clipOutput(errors) : undefined,
      output: result.stdout
        ? clipOutput(result.stdout)
        : importFile
          ? undefined
          : '(tidak ada baris)',
      note: readOnly
        ? undefined
        : importFile && ok
          ? 'Impor selesai. Verifikasi dengan SELECT COUNT(*) / information_schema.'
          : undefined
    })
  } catch (error) {
    ctx.progress(summary, 'error')
    throw error
  } finally {
    if (timer) clearInterval(timer)
    side.client.end()
  }
}
