import { t } from '../../app/locale'
import { tk } from '@shared/i18n'
import {
  accessInfo,
  aptInstall,
  ensureDocker,
  HOST_ADDRESS,
  panelOption,
  portOption,
  serviceRunning,
  type Recipe
} from '../recipe'
import {
  bindPrefix,
  dockerContainer,
  ensureSecret,
  panelInfo,
  secretPath,
  secretValue,
  waitForPort
} from './shared'

/** Database dan antrean tambahan: MongoDB, RabbitMQ, Memcached. */

const accessOption = {
  key: 'access',
  label: tk('Bisa diakses'),
  type: 'select' as const,
  default: 'local',
  choices: [
    { value: 'local', label: tk('Hanya dari server ini (aman)') },
    { value: 'network', label: tk('Dari jaringan (dilindungi password)') }
  ],
  hint: tk('Port Docker tidak dibatasi UFW: "Dari jaringan" berarti terbuka ke internet.')
}

export const mongodbRecipe: Recipe = {
  meta: {
    id: 'mongodb',
    label: 'MongoDB',
    description: tk('Database dokumen (NoSQL) MongoDB 8 dengan user admin dan password acak.'),
    category: 'database',
    options: [accessOption, portOption(27017)]
  },
  tasks(v) {
    const network = v.text('access') === 'network'
    const port = v.port('port', 27017)
    const host = network ? HOST_ADDRESS : '127.0.0.1'
    const password = secretValue('mongodb-root')
    return [
      {
        name: 'Cek dukungan CPU untuk MongoDB',
        'ansible.builtin.shell': [
          'if [ "$(uname -m)" = x86_64 ] && ! grep -qw avx /proc/cpuinfo; then',
          `  echo "CPU server ini tidak punya instruksi AVX yang wajib untuk MongoDB 5 ke atas. Minta penyedia VPS mengaktifkan CPU model host-passthrough, atau pakai PostgreSQL." >&2`,
          '  exit 1',
          'fi'
        ].join('\n'),
        changed_when: false
      },
      ...ensureDocker(),
      ensureSecret('mongodb-root'),
      dockerContainer(
        'mongodb',
        `-p ${bindPrefix(network)}${port}:27017 -v mongodb-data:/data/db -e MONGO_INITDB_ROOT_USERNAME=admin -e MONGO_INITDB_ROOT_PASSWORD="$(cat ${secretPath('mongodb-root')})" mongo:8`
      ),
      waitForPort('MongoDB', port),
      accessInfo({
        title: 'MongoDB',
        url: `mongodb://admin:${password}@${host}:${port}/?authSource=admin`,
        username: 'admin',
        password,
        note: network
          ? 'Terbuka ke internet. Buat user khusus per aplikasi dan jangan pakai admin di aplikasi.'
          : `Hanya dari server ini. Dari komputer Anda: menu Terminal, forward port ${port}.`
      })
    ]
  }
}

export const rabbitmqRecipe: Recipe = {
  meta: {
    id: 'rabbitmq',
    label: 'RabbitMQ',
    description: tk(
      'Message broker untuk antrean job dan event antar aplikasi, dengan panel admin.'
    ),
    category: 'database',
    options: [accessOption, panelOption(15672), portOption(15672, tk('Port panel'))]
  },
  tasks(v) {
    const network = v.text('access') === 'network'
    const publicPanel = v.text('panel') === 'public'
    const port = v.port('port', 15672, 'Port panel')
    if (port === 5672) throw new Error(t('RabbitMQ: port 5672 dipakai koneksi aplikasi (AMQP).'))
    const password = secretValue('rabbitmq-admin')
    return [
      ...ensureDocker(),
      ensureSecret('rabbitmq-admin'),
      // Hostname tetap: RabbitMQ menyimpan data per nama node.
      dockerContainer(
        'rabbitmq',
        `--hostname seasible-rabbitmq -p ${bindPrefix(network)}5672:5672 -p ${bindPrefix(publicPanel)}${port}:15672 -v rabbitmq:/var/lib/rabbitmq -e RABBITMQ_DEFAULT_USER=admin -e RABBITMQ_DEFAULT_PASS="$(cat ${secretPath('rabbitmq-admin')})" rabbitmq:4-management`
      ),
      waitForPort('RabbitMQ', port),
      panelInfo('RabbitMQ', port, publicPanel, { username: 'admin', password }),
      accessInfo({
        title: 'RabbitMQ (aplikasi)',
        url: `amqp://admin:${password}@${network ? HOST_ADDRESS : '127.0.0.1'}:5672/`,
        note: 'Alamat koneksi untuk aplikasi (Laravel, Node, Python, dll).'
      })
    ]
  }
}

export const memcachedRecipe: Recipe = {
  meta: {
    id: 'memcached',
    label: 'Memcached',
    description: tk('Cache memori sederhana dan cepat untuk aplikasi PHP, Python, dan lainnya.'),
    category: 'database',
    options: [
      {
        key: 'memory',
        label: tk('Batas memori'),
        type: 'select',
        default: '64',
        choices: ['64', '128', '256', '512', '1024'].map((value) => ({
          value,
          label: `${value} MB`
        }))
      }
    ]
  },
  tasks(v) {
    const memory = ['64', '128', '256', '512', '1024'].includes(v.text('memory'))
      ? v.text('memory')
      : '64'
    return [
      aptInstall('Pasang Memcached', 'memcached'),
      {
        name: `Atur batas memori ${memory} MB`,
        'ansible.builtin.lineinfile': {
          path: '/etc/memcached.conf',
          regexp: '^-m\\s',
          line: `-m ${memory}`
        },
        register: 'seasible_memcached_conf'
      },
      {
        name: 'Pastikan Memcached hanya di localhost',
        'ansible.builtin.lineinfile': {
          path: '/etc/memcached.conf',
          regexp: '^-l\\s',
          line: '-l 127.0.0.1'
        },
        register: 'seasible_memcached_listen'
      },
      {
        name: 'Muat ulang Memcached',
        'ansible.builtin.service': { name: 'memcached', state: 'restarted' },
        when: 'seasible_memcached_conf.changed or seasible_memcached_listen.changed'
      },
      serviceRunning('Pastikan Memcached berjalan', 'memcached'),
      accessInfo({
        title: 'Memcached',
        url: '127.0.0.1:11211',
        note: 'Hanya dari server ini. Memcached tidak punya password, jadi jangan dibuka ke internet.'
      })
    ]
  }
}
