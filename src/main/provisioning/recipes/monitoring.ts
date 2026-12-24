import { t } from '../../app/locale'
import { tk } from '@shared/i18n'
import { allowFromError } from '@shared/validation'
import {
  accessInfo,
  aptInstall,
  ensureDocker,
  HOST_ADDRESS,
  panelOption,
  portOption,
  serviceRunning,
  type AnsibleTask,
  type Recipe
} from '../recipe'
import {
  bindPrefix,
  dockerContainer,
  dockerNetwork,
  ensureSecret,
  panelInfo,
  secretPath,
  secretValue,
  timezoneOption,
  ufwAllow,
  waitForPort
} from './shared'

/**
 * Pemantauan server: Zabbix (server + agent), Prometheus Node Exporter, dan Grafana.
 * Zabbix agent dari repo resmi Zabbix (https://repo.zabbix.com), server Zabbix memakai image
 * Docker resmi (https://hub.docker.com/r/zabbix/zabbix-server-pgsql).
 */

const IP_OR_CIDR = /^[0-9a-fA-F.:]+(\/\d{1,3})?$/
const ZABBIX_AGENT_CONF = '/etc/zabbix/zabbix_agent2.conf'

export const zabbixAgentRecipe: Recipe = {
  needsFacts: true,
  meta: {
    id: 'zabbix-agent',
    label: 'Zabbix Agent 2',
    description: tk(
      'Kirim data server ini (CPU, RAM, disk, service) ke Zabbix server. Dari repo resmi Zabbix 7.0 LTS, cocok untuk Zabbix server 7.x dan 8.0.'
    ),
    category: 'monitoring',
    options: [
      {
        key: 'server',
        label: tk('Alamat Zabbix server'),
        type: 'text',
        default: '',
        placeholder: '203.0.113.10',
        hint: tk(
          'IP atau nama host Zabbix server, pisahkan dengan koma. Bila Zabbix server (Docker) ada di mesin ini juga, isi 127.0.0.1, 172.16.0.0/12.'
        ),
        pattern: '^[A-Za-z0-9.:/,\\s-]*$',
        patternMessage: tk('Isi IP, CIDR, atau nama host, pisahkan dengan koma.')
      },
      {
        key: 'hostname',
        label: tk('Nama host di Zabbix'),
        type: 'text',
        default: '',
        placeholder: tk('Kosongkan untuk nama di inventory'),
        hint: tk('Harus sama persis dengan "Host name" saat host ditambahkan di Zabbix.'),
        pattern: '^[A-Za-z0-9._ -]*$',
        patternMessage: tk('Gunakan huruf, angka, titik, spasi, garis bawah, atau tanda hubung.')
      }
    ]
  },
  tasks(v) {
    const servers = v.list('server')
    if (servers.length === 0) throw new Error(t('Zabbix Agent: alamat Zabbix server wajib diisi.'))
    const hostname = v.text('hostname') || '{{ inventory_hostname }}'
    // Agent aktif menghubungi server ke host:port, jadi CIDR tidak dipakai di ServerActive.
    const active = servers.filter((s) => !s.includes('/'))
    const ips = servers.filter((s) => IP_OR_CIDR.test(s))

    const distro = '{{ ansible_distribution | lower }}'
    const release =
      "{{ ansible_distribution_version if ansible_distribution == 'Ubuntu' else ansible_distribution_major_version }}"
    const repo = `https://repo.zabbix.com/zabbix/7.0/${distro}/pool/main/z/zabbix-release/zabbix-release_latest_7.0%2B${distro}${release}_all.deb`

    const setting = (key: string, value: string | null): AnsibleTask => ({
      name: value === null ? `Matikan ${key}` : `Atur ${key}`,
      'ansible.builtin.lineinfile':
        value === null
          ? { path: ZABBIX_AGENT_CONF, regexp: `^${key}=`, state: 'absent' }
          : { path: ZABBIX_AGENT_CONF, regexp: `^${key}=`, line: `${key}=${value}` },
      register: `seasible_zbx_${key.toLowerCase()}`
    })

    return [
      {
        name: 'Pasang repo resmi Zabbix 7.0',
        block: [{ name: 'Pasang paket zabbix-release', 'ansible.builtin.apt': { deb: repo } }],
        // Rilis distro yang terlalu baru belum punya repo resmi: pakai paket dari repo distro.
        rescue: [
          {
            name: 'Repo resmi Zabbix belum tersedia',
            'ansible.builtin.debug': {
              msg: `Repo Zabbix 7.0 untuk ${distro} ${release} belum tersedia ({{ ansible_failed_result.msg | default('') | trim }}). Memakai zabbix-agent2 dari repo ${distro}.`
            }
          }
        ]
      },
      {
        name: 'Pasang Zabbix Agent 2',
        block: [
          {
            name: 'Pasang paket zabbix-agent2',
            'ansible.builtin.apt': { name: 'zabbix-agent2', state: 'present', update_cache: true }
          }
        ],
        rescue: [
          {
            name: 'zabbix-agent2 tidak tersedia',
            'ansible.builtin.fail': {
              msg: `Paket zabbix-agent2 tidak ditemukan untuk ${distro} ${release} ({{ ansible_failed_result.msg | default('') | trim }}). Zabbix menyediakan paket untuk Ubuntu LTS dan Debian stabil.`
            }
          }
        ]
      },
      setting('Server', servers.join(',')),
      setting('ServerActive', active.length ? active.join(',') : null),
      setting('Hostname', hostname),
      {
        name: 'Muat ulang Zabbix Agent 2',
        'ansible.builtin.service': { name: 'zabbix-agent2', state: 'restarted' },
        when: 'seasible_zbx_server.changed or seasible_zbx_serveractive.changed or seasible_zbx_hostname.changed'
      },
      serviceRunning('Pastikan Zabbix Agent 2 berjalan', 'zabbix-agent2'),
      ufwAllow(
        'Izinkan Zabbix server ke port 10050',
        ips.map((ip) => `allow from ${ip} to any port 10050 proto tcp`),
        'seasible_zbx_ufw'
      ),
      accessInfo({
        title: 'Zabbix Agent 2',
        url: `${HOST_ADDRESS}:10050`,
        note: [
          `Di Zabbix buka Data collection → Hosts → Create host. Host name: ${hostname}. Interface Agent: ${HOST_ADDRESS} port 10050. Template: "Linux by Zabbix agent".`,
          ips.length < servers.length
            ? 'Firewall hanya dibuka untuk alamat berupa IP; untuk nama host buka port 10050 secara manual.'
            : ''
        ]
          .filter(Boolean)
          .join(' ')
      })
    ]
  }
}

export const zabbixServerRecipe: Recipe = {
  meta: {
    id: 'zabbix-server',
    label: 'Zabbix Server',
    description: tk(
      'Server monitoring lengkap: dashboard, grafik, alert (email, Telegram). Berjalan di Docker bersama PostgreSQL dan panel web.'
    ),
    category: 'monitoring',
    options: [
      {
        key: 'version',
        label: tk('Versi'),
        type: 'select',
        default: '7.0',
        choices: [
          { value: '7.0', label: tk('7.0 LTS (stabil)') },
          { value: '8.0', label: tk('8.0 LTS (terbaru)') }
        ],
        hint: tk('Naik versi aman (database di-upgrade otomatis). Turun versi tidak didukung.')
      },
      panelOption(8085),
      portOption(8085, tk('Port panel')),
      timezoneOption()
    ]
  },
  tasks(v) {
    const version = v.text('version') === '8.0' ? '8.0' : '7.0'
    const publicPanel = v.text('panel') === 'public'
    const port = v.port('port', 8085, 'Port panel')
    const timezone = v.text('timezone') || 'Asia/Jakarta'
    const db = `-e POSTGRES_USER=zabbix -e POSTGRES_PASSWORD="$(cat ${secretPath('zabbix-db')})" -e POSTGRES_DB=zabbix`
    const net = '--network seasible-zabbix'
    return [
      ...ensureDocker(),
      ensureSecret('zabbix-db'),
      dockerNetwork('seasible-zabbix'),
      dockerContainer(
        'zabbix-postgres',
        `${net} -v zabbix-db:/var/lib/postgresql/data ${db} postgres:16-alpine`
      ),
      dockerContainer(
        'zabbix-server',
        `${net} --init -p 10051:10051 -e DB_SERVER_HOST=zabbix-postgres ${db} zabbix/zabbix-server-pgsql:ubuntu-${version}-latest`
      ),
      dockerContainer(
        'zabbix-web',
        `${net} -p ${bindPrefix(publicPanel)}${port}:8080 -e DB_SERVER_HOST=zabbix-postgres ${db} -e ZBX_SERVER_HOST=zabbix-server -e PHP_TZ=${timezone} zabbix/zabbix-web-nginx-pgsql:ubuntu-${version}-latest`
      ),
      // Saat pertama jalan, Zabbix membuat skema database dulu (bisa beberapa menit).
      waitForPort('panel Zabbix', port, 300),
      panelInfo(`Zabbix ${version}`, port, publicPanel, {
        username: 'Admin',
        password: 'zabbix',
        note: 'Login bawaan Zabbix: segera ganti password di User settings. Untuk memantau server lain, pasang resep "Zabbix Agent 2" di sana dengan alamat server ini (port 10051 sudah terbuka untuk agent).'
      })
    ]
  }
}

export const nodeExporterRecipe: Recipe = {
  meta: {
    id: 'node-exporter',
    label: 'Prometheus Node Exporter',
    description: tk(
      'Metrik server (CPU, RAM, disk, jaringan) untuk Prometheus atau Grafana di port 9100.'
    ),
    category: 'monitoring',
    options: [
      {
        key: 'allowFrom',
        label: tk('Izinkan dari'),
        type: 'text',
        default: '',
        placeholder: tk('IP Prometheus, misalnya 203.0.113.5'),
        hint: tk(
          'Kosongkan bila hanya dibaca dari server ini sendiri (paling aman). Isi any untuk semua alamat.'
        ),
        pattern: '^[0-9A-Za-z.:/]*$',
        patternMessage: tk('Isi IP, CIDR, atau any.')
      }
    ]
  },
  tasks(v) {
    const allowFrom = v.text('allowFrom')
    if (allowFrom) {
      const error = allowFromError(allowFrom)
      if (error) throw new Error(`Node Exporter: ${error}`)
    }
    const listen = allowFrom ? ':9100' : '127.0.0.1:9100'
    return [
      aptInstall('Pasang Prometheus Node Exporter', 'prometheus-node-exporter'),
      {
        name: `Atur alamat Node Exporter ${listen}`,
        'ansible.builtin.lineinfile': {
          path: '/etc/default/prometheus-node-exporter',
          regexp: '^ARGS=',
          line: `ARGS="--web.listen-address=${listen}"`,
          create: true,
          mode: '0644'
        },
        register: 'seasible_node_exporter_args'
      },
      {
        name: 'Muat ulang Node Exporter',
        'ansible.builtin.service': { name: 'prometheus-node-exporter', state: 'restarted' },
        when: 'seasible_node_exporter_args.changed'
      },
      serviceRunning('Pastikan Node Exporter berjalan', 'prometheus-node-exporter'),
      ufwAllow(
        'Buka port 9100 di firewall',
        allowFrom
          ? [
              allowFrom === 'any'
                ? 'allow 9100/tcp'
                : `allow from ${allowFrom} to any port 9100 proto tcp`
            ]
          : [],
        'seasible_node_exporter_ufw'
      ),
      accessInfo({
        title: 'Node Exporter',
        url: `http://${allowFrom ? HOST_ADDRESS : '127.0.0.1'}:9100/metrics`,
        note: allowFrom
          ? 'Tambahkan alamat ini sebagai target scrape di Prometheus.'
          : 'Hanya bisa dibaca dari server ini. Isi "Izinkan dari" dengan IP Prometheus bila Prometheus ada di server lain.'
      })
    ]
  }
}

export const grafanaRecipe: Recipe = {
  meta: {
    id: 'grafana',
    label: 'Grafana',
    description: tk(
      'Dashboard grafik untuk data Prometheus, Zabbix, database, dan lainnya. Berjalan di Docker.'
    ),
    category: 'monitoring',
    options: [panelOption(3000), portOption(3000, tk('Port panel'))]
  },
  tasks(v) {
    const publicPanel = v.text('panel') === 'public'
    const port = v.port('port', 3000, 'Port panel')
    return [
      ...ensureDocker(),
      ensureSecret('grafana-admin'),
      dockerContainer(
        'grafana',
        `-p ${bindPrefix(publicPanel)}${port}:3000 --add-host=host.docker.internal:host-gateway -v grafana:/var/lib/grafana -e GF_SECURITY_ADMIN_PASSWORD="$(cat ${secretPath('grafana-admin')})" grafana/grafana:latest`
      ),
      waitForPort('Grafana', port),
      panelInfo('Grafana', port, publicPanel, {
        username: 'admin',
        password: secretValue('grafana-admin'),
        note: 'Password awal; bila diganti di Grafana, yang berlaku yang baru. Data source yang berjalan di server ini dibuka dari Grafana lewat http://host.docker.internal:PORT; layanan itu harus menerima koneksi dari jaringan Docker (172.16.0.0/12), bukan hanya 127.0.0.1.'
      })
    ]
  }
}
