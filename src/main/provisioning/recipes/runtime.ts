import { tk } from '@shared/i18n'
import {
  aptInstall,
  DEFAULT_REMOTE_USER,
  PATTERNS,
  serviceRunning,
  type AnsibleTask,
  type Recipe
} from '../recipe'

export const nodejsRecipe: Recipe = {
  meta: {
    id: 'nodejs',
    label: 'Node.js',
    description: tk('Node.js sistem dari repository resmi NodeSource.'),
    category: 'runtime',
    options: [
      {
        key: 'version',
        label: tk('Versi'),
        type: 'select',
        default: '24',
        choices: [
          { value: '26', label: 'Node.js 26' },
          { value: '24', label: 'Node.js 24 (LTS)' },
          { value: '22', label: 'Node.js 22' }
        ]
      },
      {
        key: 'globals',
        label: tk('Paket npm global'),
        type: 'text',
        default: '',
        placeholder: 'pm2, yarn',
        pattern: '^[A-Za-z0-9@/._,\\s-]*$',
        patternMessage: tk('Pisahkan nama paket dengan koma.')
      }
    ]
  },
  tasks(v) {
    const version = v.text('version')
    const keyring = '/etc/apt/keyrings/nodesource.asc'
    const tasks: AnsibleTask[] = [
      aptInstall('Pasang prasyarat', ['ca-certificates', 'curl', 'gnupg']),
      {
        name: 'Siapkan folder keyring',
        'ansible.builtin.file': { path: '/etc/apt/keyrings', state: 'directory', mode: '0755' }
      },
      {
        name: 'Unduh kunci NodeSource',
        'ansible.builtin.get_url': {
          url: 'https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key',
          dest: keyring,
          mode: '0644'
        }
      },
      {
        name: `Tambah repository Node.js ${version}`,
        'ansible.builtin.apt_repository': {
          repo: `deb [signed-by=${keyring}] https://deb.nodesource.com/node_${version}.x nodistro main`,
          filename: 'nodesource',
          state: 'present'
        }
      },
      aptInstall('Pasang Node.js', 'nodejs')
    ]

    const globals = v.list('globals')
    if (globals.length > 0) {
      tasks.push({
        name: 'Pasang paket npm global',
        'community.general.npm': { name: '{{ item }}', global: true },
        loop: globals
      })
    }
    return tasks
  }
}

export const nvmRecipe: Recipe = {
  meta: {
    id: 'nvm',
    label: 'NVM',
    description: tk('Node Version Manager per user, untuk memakai beberapa versi Node.js.'),
    category: 'runtime',
    options: [
      {
        key: 'user',
        label: 'User',
        type: 'text',
        default: '',
        placeholder: tk('Kosongkan untuk user SSH'),
        ...PATTERNS.unixUser
      },
      {
        key: 'nvmVersion',
        label: tk('Versi NVM'),
        type: 'text',
        default: 'v0.40.3',
        ...PATTERNS.version
      },
      {
        key: 'node',
        label: tk('Versi Node.js'),
        type: 'text',
        default: 'lts/*',
        hint: tk('Contoh: lts/*, 24, 22.11.0. Kosongkan bila hanya memasang NVM.'),
        pattern: '^[A-Za-z0-9._*/-]*$',
        patternMessage: tk('Contoh: lts/* atau 24')
      }
    ]
  },
  tasks(v) {
    const user = v.text('user') || DEFAULT_REMOTE_USER
    const node = v.text('node')
    const asUser = { become: true, become_user: user }

    const tasks: AnsibleTask[] = [
      aptInstall('Pasang curl', 'curl'),
      {
        name: `Pasang NVM ${v.text('nvmVersion')}`,
        ...asUser,
        'ansible.builtin.shell': {
          cmd: `curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/${v.text('nvmVersion')}/install.sh | bash`,
          creates: '~/.nvm/nvm.sh',
          executable: '/bin/bash'
        }
      }
    ]

    if (node) {
      tasks.push({
        name: `Pasang Node.js ${node} lewat NVM`,
        ...asUser,
        'ansible.builtin.shell': {
          cmd: `. ~/.nvm/nvm.sh && nvm install '${node}' && nvm alias default '${node}'`,
          executable: '/bin/bash'
        },
        register: 'seasible_nvm_install',
        changed_when:
          "'already installed' not in (seasible_nvm_install.stdout + seasible_nvm_install.stderr)"
      })
    }
    return tasks
  }
}

export const phpRecipe: Recipe = {
  needsFacts: true,
  meta: {
    id: 'php',
    label: 'PHP',
    description: tk('PHP beserta ekstensi umum, dengan opsi Composer.'),
    category: 'runtime',
    options: [
      {
        key: 'version',
        label: tk('Versi'),
        type: 'select',
        default: '8.3',
        choices: ['8.4', '8.3', '8.2'].map((value) => ({ value, label: `PHP ${value}` }))
      },
      {
        key: 'source',
        label: tk('Sumber paket'),
        type: 'select',
        default: 'ondrej',
        choices: [
          { value: 'ondrej', label: tk('PPA ondrej/php (Ubuntu, bisa pilih versi)') },
          { value: 'distro', label: tk('Bawaan distro (versi mengikuti OS)') }
        ]
      },
      {
        key: 'extensions',
        label: tk('Ekstensi'),
        type: 'text',
        default: 'cli, fpm, mysql, pgsql, mbstring, xml, curl, zip, gd, intl, bcmath',
        ...PATTERNS.packageList
      },
      { key: 'composer', label: tk('Pasang Composer'), type: 'boolean', default: true }
    ]
  },
  tasks(v) {
    const version = v.text('version')
    const fromPpa = v.text('source') === 'ondrej'
    const extensions = v.list('extensions')
    const prefix = fromPpa ? `php${version}` : 'php'
    const tasks: AnsibleTask[] = []

    if (fromPpa) {
      tasks.push(aptInstall('Pasang prasyarat PPA', 'software-properties-common'))
      tasks.push({
        name: 'Tambah PPA ondrej/php',
        'ansible.builtin.apt_repository': { repo: 'ppa:ondrej/php', state: 'present' },
        when: "ansible_distribution == 'Ubuntu'"
      })
    }

    tasks.push(
      aptInstall(`Pasang ${prefix} dan ekstensi`, [
        prefix,
        ...extensions.map((ext) => `${prefix}-${ext}`)
      ])
    )

    if (fromPpa && extensions.includes('fpm')) {
      tasks.push(serviceRunning('Pastikan PHP-FPM berjalan', `php${version}-fpm`))
    }

    if (v.bool('composer')) {
      tasks.push({
        name: 'Pasang Composer',
        'ansible.builtin.shell': {
          cmd: 'curl -fsSL https://getcomposer.org/installer | php -- --install-dir=/usr/local/bin --filename=composer',
          creates: '/usr/local/bin/composer'
        }
      })
    }
    return tasks
  }
}

export const pythonRecipe: Recipe = {
  meta: {
    id: 'python',
    label: 'Python 3',
    description: tk('Python 3 dengan pip dan venv.'),
    category: 'runtime',
    options: []
  },
  tasks() {
    return [
      aptInstall('Pasang Python 3, pip, dan venv', ['python3', 'python3-pip', 'python3-venv'])
    ]
  }
}
