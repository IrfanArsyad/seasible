import type { DbAccess } from '@shared/types'
import type { AnsibleTask } from '../provisioning/recipe'

/**
 * Task Ansible untuk mengatur port dan akses jaringan database (PostgreSQL, MySQL/MariaDB) dan
 * Redis. Dipakai halaman Database (operasi `configure`) dan resep Paket. Semua nilai yang masuk
 * ke shell sudah divalidasi (port angka, sumber berupa IP/CIDR).
 */

export interface NetworkSettings {
  port: number
  access: DbAccess
  /** IP atau CIDR yang boleh konek saat akses jaringan. `any` = semua alamat. */
  allowFrom: string
  /** Port sebelumnya; aturan firewall untuk port lama dihapus bila berbeda. */
  previousPort?: number
}

/** Fakta Ansible berisi port PostgreSQL yang sedang dipakai, dibaca dari nama socket. */
export const PG_PORT = '{{ seasible_pg_port | default(5432) }}'

/** Baca port PostgreSQL dari socket (`.s.PGSQL.<port>`), supaya port non-standar tetap terbaca. */
export function pgDetectPort(): AnsibleTask[] {
  return [
    {
      name: 'Database | Cari port PostgreSQL',
      'ansible.builtin.shell':
        "ls /var/run/postgresql/.s.PGSQL.* /tmp/.s.PGSQL.* 2>/dev/null | grep -v '\\.lock$' | head -n 1 | sed 's/.*PGSQL\\.//'",
      register: 'seasible_pg_socket',
      changed_when: false,
      failed_when: false,
      check_mode: false
    },
    {
      name: 'Database | Simpan port PostgreSQL',
      'ansible.builtin.set_fact': {
        seasible_pg_port: "{{ (seasible_pg_socket.stdout | default('') | trim) or '5432' }}"
      }
    }
  ]
}

/** Gagal bila port dipakai proses lain (bukan proses database itu sendiri). */
function portFree(port: number, own: string, label: string): AnsibleTask {
  return {
    name: `${label} | Pastikan port ${port} tidak dipakai aplikasi lain`,
    'ansible.builtin.shell': [
      `USED=$(ss -ltnpH "( sport = :${port} )" 2>/dev/null | grep -vE '"(${own})"' || true)`,
      'if [ -n "$USED" ]; then',
      `  echo "Port ${port} sudah dipakai proses lain:" >&2`,
      '  echo "$USED" >&2',
      '  exit 1',
      'fi'
    ].join('\n'),
    changed_when: false
  }
}

/**
 * Hapus aturan ALLOW UFW untuk satu port kecuali yang sumbernya `$2` (kosong = hapus semua).
 * Nomor aturan dihapus dari yang terbesar supaya nomor sisanya tidak bergeser.
 */
const UFW_CLOSE = [
  'seasible_close() {',
  '  for n in $(ufw status numbered | awk -v p="$1" -v keep="$2" \'',
  '    match($0, /^\\[ *[0-9]+\\]/) {',
  '      n = substr($0, 2, RLENGTH - 2) + 0; rest = substr($0, RLENGTH + 1); split(rest, f, " ")',
  '      if ((f[1] == p "/tcp" || f[1] == p) && rest ~ /ALLOW/) {',
  '        src = rest; sub(/.*ALLOW( IN)? +/, "", src); sub(/ +\\(v6\\) *$/, "", src); sub(/ +$/, "", src)',
  '        if (src != keep) print n',
  '      }',
  "    }' | sort -rn); do",
  '    ufw --force delete "$n" >/dev/null && echo "ufw: aturan lama port $1 dihapus"',
  '  done',
  '}'
]

/** Buka port di UFW (bila aktif) untuk sumber tertentu, dan tutup aturan yang tidak dipakai lagi. */
export function firewallTasks(label: string, settings: NetworkSettings): AnsibleTask[] {
  const { port, allowFrom, previousPort } = settings
  const network = settings.access === 'network'
  const lines = [
    'if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then',
    ...UFW_CLOSE
  ]
  // Port SSH tidak pernah ditutup otomatis, supaya server tidak terkunci.
  if (previousPort && previousPort !== port && previousPort !== 22) {
    lines.push(`  seasible_close ${previousPort} ""`)
  }
  if (port !== 22) {
    lines.push(
      `  seasible_close ${port} "${network ? (allowFrom === 'any' ? 'Anywhere' : allowFrom) : ''}"`
    )
  }
  if (network) {
    const rule =
      allowFrom === 'any'
        ? `allow ${port}/tcp`
        : `allow from ${allowFrom} to any port ${port} proto tcp`
    lines.push(`  ufw ${rule} | grep -q "Rule added" && echo "ufw: ${rule}"`)
  }
  lines.push('  true', 'fi')
  return [
    {
      name: `${label} | Atur firewall untuk port ${port}`,
      'ansible.builtin.shell': lines.join('\n'),
      register: 'seasible_db_ufw_change',
      changed_when: "'ufw:' in seasible_db_ufw_change.stdout"
    }
  ]
}

function waitPort(label: string, port: number, unit: string): AnsibleTask {
  return {
    name: `${label} | Tunggu port ${port} siap`,
    block: [
      {
        name: `${label} | Cek port ${port}`,
        'ansible.builtin.wait_for': { host: '127.0.0.1', port, timeout: 60 }
      }
    ],
    rescue: [
      {
        name: `${label} | Baca log service`,
        'ansible.builtin.shell': `journalctl -u '${unit}' -n 25 --no-pager 2>/dev/null || true`,
        register: 'seasible_db_journal',
        changed_when: false
      },
      {
        name: `${label} | Gagal menyala di port ${port}`,
        'ansible.builtin.fail': {
          msg: `${label} tidak menyala di port ${port}. Log terakhir: {{ seasible_db_journal.stdout | default('') }}`
        }
      }
    ]
  }
}

/** PostgreSQL: port dan listen_addresses di postgresql.conf, akses jaringan di pg_hba.conf. */
export function pgNetworkTasks(settings: NetworkSettings): AnsibleTask[] {
  const { port, access, allowFrom } = settings
  const asPostgres = { become: true, become_user: 'postgres' }
  const sources = allowFrom === 'any' ? ['0.0.0.0/0', '::/0'] : [allowFrom]
  const method =
    "{{ 'scram-sha-256' if (seasible_pg_info.stdout.split('|')[2] | int) >= 140000 else 'md5' }}"
  return [
    ...pgDetectPort(),
    portFree(port, 'postgres', 'PostgreSQL'),
    {
      name: 'PostgreSQL | Baca lokasi konfigurasi',
      'ansible.builtin.command': {
        argv: [
          'psql',
          '-XAtq',
          '-d',
          'postgres',
          '-c',
          "SELECT current_setting('config_file') || '|' || current_setting('hba_file') || '|' || current_setting('server_version_num')"
        ]
      },
      environment: { PGPORT: PG_PORT },
      ...asPostgres,
      register: 'seasible_pg_info',
      changed_when: false,
      check_mode: false
    },
    {
      // ALTER SYSTEM menimpa postgresql.conf; hapus supaya pengaturan di bawah yang berlaku.
      name: 'PostgreSQL | Hapus override ALTER SYSTEM untuk port dan alamat',
      'ansible.builtin.command': {
        argv: [
          'psql',
          '-XAtq',
          '-d',
          'postgres',
          '-c',
          'ALTER SYSTEM RESET port',
          '-c',
          'ALTER SYSTEM RESET listen_addresses'
        ]
      },
      environment: { PGPORT: PG_PORT },
      ...asPostgres,
      changed_when: false
    },
    {
      name: `PostgreSQL | Atur port ${port}`,
      'ansible.builtin.lineinfile': {
        path: "{{ seasible_pg_info.stdout.split('|')[0] }}",
        regexp: '^\\s*#?\\s*port\\s*=',
        line: `port = ${port}`
      },
      register: 'seasible_pg_port_line'
    },
    {
      name: `PostgreSQL | Atur alamat listen (${access === 'network' ? 'semua alamat' : 'hanya server ini'})`,
      'ansible.builtin.lineinfile': {
        path: "{{ seasible_pg_info.stdout.split('|')[0] }}",
        regexp: '^\\s*#?\\s*listen_addresses\\s*=',
        line: `listen_addresses = '${access === 'network' ? '*' : 'localhost'}'`
      },
      register: 'seasible_pg_listen_line'
    },
    {
      name: `PostgreSQL | ${access === 'network' ? 'Izinkan' : 'Cabut'} login lewat jaringan di pg_hba`,
      'ansible.builtin.blockinfile': {
        path: "{{ seasible_pg_info.stdout.split('|')[1] }}",
        marker: '# {mark} SEASIBLE AKSES JARINGAN',
        block: sources.map((source) => `host all all ${source} ${method}`).join('\n'),
        state: access === 'network' ? 'present' : 'absent'
      },
      register: 'seasible_pg_hba'
    },
    {
      name: 'PostgreSQL | Restart supaya pengaturan berlaku',
      'ansible.builtin.service': { name: 'postgresql', state: 'restarted' },
      // Juga bila port aktif belum sama, misalnya karena override lama di postgresql.auto.conf.
      when: `seasible_pg_port_line.changed or seasible_pg_listen_line.changed or seasible_pg_hba.changed or (seasible_pg_port | string) != '${port}'`
    },
    waitPort('PostgreSQL', port, 'postgresql*'),
    {
      name: 'PostgreSQL | Simpan port baru',
      'ansible.builtin.set_fact': { seasible_pg_port: String(port) }
    },
    ...firewallTasks('PostgreSQL', settings)
  ]
}

/** MySQL/MariaDB: file konfigurasi tambahan 99-seasible.cnf yang dibaca paling akhir. */
export function mysqlNetworkTasks(settings: NetworkSettings): AnsibleTask[] {
  const { port, access } = settings
  return [
    portFree(port, 'mysqld|mariadbd', 'MySQL/MariaDB'),
    {
      name: 'MySQL/MariaDB | Cari folder konfigurasi',
      'ansible.builtin.shell':
        'for d in /etc/mysql/mariadb.conf.d /etc/mysql/mysql.conf.d /etc/my.cnf.d /etc/mysql/conf.d; do [ -d "$d" ] && { echo "$d"; exit 0; }; done; echo "Folder konfigurasi MySQL/MariaDB tidak ditemukan." >&2; exit 1',
      register: 'seasible_mysql_dir',
      changed_when: false,
      check_mode: false
    },
    {
      name: `MySQL/MariaDB | Atur port ${port} dan alamat listen`,
      'ansible.builtin.copy': {
        dest: '{{ seasible_mysql_dir.stdout | trim }}/99-seasible.cnf',
        content: `# Dibuat oleh Seasible: port dan alamat listen.\n[mysqld]\nport = ${port}\nbind-address = ${access === 'network' ? '0.0.0.0' : '127.0.0.1'}\n`,
        mode: '0644'
      },
      register: 'seasible_mysql_cnf'
    },
    {
      name: 'MySQL/MariaDB | Restart supaya pengaturan berlaku',
      'ansible.builtin.shell':
        'if systemctl cat mariadb.service >/dev/null 2>&1; then systemctl restart mariadb; elif systemctl cat mysql.service >/dev/null 2>&1; then systemctl restart mysql; else systemctl restart mysqld; fi',
      when: 'seasible_mysql_cnf.changed'
    },
    waitPort('MySQL/MariaDB', port, 'mariadb*'),
    ...firewallTasks('MySQL/MariaDB', settings)
  ]
}

/** Redis: port, bind, dan password (wajib bila dibuka ke jaringan) di redis.conf. */
export function redisNetworkTasks(settings: NetworkSettings, password: string): AnsibleTask[] {
  const { port, access } = settings
  const conf = '/etc/redis/redis.conf'
  const tasks: AnsibleTask[] = [
    portFree(port, 'redis-server', 'Redis'),
    {
      name: `Redis | Atur port ${port}`,
      'ansible.builtin.lineinfile': {
        path: conf,
        regexp: '^port\\s',
        line: `port ${port}`
      },
      register: 'seasible_redis_port'
    },
    {
      name: `Redis | Atur alamat listen (${access === 'network' ? 'semua alamat' : 'hanya server ini'})`,
      'ansible.builtin.lineinfile': {
        path: conf,
        regexp: '^bind\\s',
        // Hanya IPv4: aman di semua versi Redis, juga server tanpa IPv6.
        line: access === 'network' ? 'bind 0.0.0.0' : 'bind 127.0.0.1'
      },
      register: 'seasible_redis_bind'
    },
    {
      name: 'Redis | Atur password',
      'ansible.builtin.lineinfile': {
        path: conf,
        regexp: '^requirepass\\s',
        ...(password ? { line: `requirepass ${password}` } : { state: 'absent' })
      },
      register: 'seasible_redis_pass',
      no_log: true
    },
    {
      name: 'Redis | Restart supaya pengaturan berlaku',
      'ansible.builtin.service': { name: 'redis-server', state: 'restarted' },
      when: 'seasible_redis_port.changed or seasible_redis_bind.changed or seasible_redis_pass.changed'
    },
    waitPort('Redis', port, 'redis-server'),
    ...firewallTasks('Redis', settings)
  ]
  return tasks
}
