import { t } from '../../app/locale'
import { tk } from '@shared/i18n'
import { aptInstall, PATTERNS, type AnsibleTask, type Recipe } from '../recipe'

/** Langkah umum untuk canvas Workflow. Tidak tampil di halaman Paket & Firewall. */

export const commandRecipe: Recipe = {
  meta: {
    id: 'command',
    label: 'Command',
    description: tk('Jalankan perintah shell di server.'),
    category: 'actions',
    options: [
      {
        key: 'command',
        label: tk('Perintah'),
        type: 'textarea',
        default: '',
        placeholder: 'uptime && df -h'
      },
      {
        key: 'chdir',
        label: tk('Folder kerja'),
        type: 'text',
        default: '',
        placeholder: '/var/www/app'
      },
      {
        key: 'user',
        label: tk('Jalankan sebagai user'),
        type: 'text',
        default: '',
        placeholder: 'root',
        ...PATTERNS.unixUser
      }
    ]
  },
  tasks(v) {
    const command = v.text('command')
    if (!command) throw new Error(t('Command: perintah wajib diisi.'))
    const user = v.text('user')
    return [
      {
        name: command.split('\n')[0].slice(0, 60),
        ...(user ? { become: true, become_user: user } : {}),
        'ansible.builtin.shell': {
          cmd: command,
          executable: '/bin/bash',
          ...(v.text('chdir') ? { chdir: v.text('chdir') } : {})
        }
      }
    ]
  }
}

export const serviceRecipe: Recipe = {
  meta: {
    id: 'service',
    label: 'Service',
    description: tk('Start, stop, restart, atau reload service systemd.'),
    category: 'actions',
    options: [
      {
        key: 'name',
        label: tk('Nama service'),
        type: 'text',
        default: '',
        placeholder: 'nginx',
        pattern: '^[A-Za-z0-9@._-]+$',
        patternMessage: tk('Contoh: nginx atau php8.3-fpm')
      },
      {
        key: 'state',
        label: tk('Aksi'),
        type: 'select',
        default: 'restarted',
        choices: [
          { value: 'started', label: 'Start' },
          { value: 'restarted', label: 'Restart' },
          { value: 'reloaded', label: 'Reload' },
          { value: 'stopped', label: 'Stop' }
        ]
      },
      { key: 'enabled', label: tk('Aktif saat boot'), type: 'boolean', default: true }
    ]
  },
  tasks(v) {
    return [
      {
        name: `${v.text('state')} ${v.text('name')}`,
        'ansible.builtin.service': {
          name: v.text('name'),
          state: v.text('state'),
          enabled: v.bool('enabled')
        }
      }
    ]
  }
}

export const packagesRecipe: Recipe = {
  meta: {
    id: 'packages',
    label: tk('Paket apt'),
    description: tk('Pasang, hapus, atau perbarui paket apt.'),
    category: 'actions',
    options: [
      {
        key: 'names',
        label: tk('Paket'),
        type: 'text',
        default: '',
        placeholder: 'htop, jq',
        ...PATTERNS.packageList
      },
      {
        key: 'state',
        label: tk('Aksi'),
        type: 'select',
        default: 'present',
        choices: [
          { value: 'present', label: tk('Pasang') },
          { value: 'latest', label: tk('Pasang versi terbaru') },
          { value: 'absent', label: tk('Hapus') }
        ]
      }
    ]
  },
  tasks(v) {
    const names = v.list('names')
    if (names.length === 0) throw new Error(t('Paket apt: nama paket wajib diisi.'))
    const state = v.text('state')
    if (state === 'present') return [aptInstall(`Pasang ${names.join(', ')}`, names)]
    return [
      {
        name: `${state === 'absent' ? 'Hapus' : 'Perbarui'} ${names.join(', ')}`,
        'ansible.builtin.apt': { name: names, state, update_cache: true, cache_valid_time: 3600 }
      }
    ]
  }
}

export const fileRecipe: Recipe = {
  meta: {
    id: 'file',
    label: tk('Tulis file'),
    description: tk('Tulis isi file di server, misalnya konfigurasi.'),
    category: 'actions',
    options: [
      {
        key: 'path',
        label: 'Path',
        type: 'text',
        default: '',
        placeholder: '/etc/nginx/conf.d/app.conf',
        pattern: '^/\\S+$',
        patternMessage: tk('Harus path absolut tanpa spasi.')
      },
      { key: 'content', label: tk('Isi file'), type: 'textarea', default: '' },
      {
        key: 'mode',
        label: tk('Izin'),
        type: 'text',
        default: '0644',
        pattern: '^0?[0-7]{3,4}$',
        patternMessage: tk('Contoh: 0644')
      },
      {
        key: 'owner',
        label: tk('Pemilik'),
        type: 'text',
        default: '',
        placeholder: 'root',
        ...PATTERNS.unixUser
      }
    ]
  },
  tasks(v) {
    const owner = v.text('owner')
    return [
      {
        name: `Tulis ${v.text('path')}`,
        'ansible.builtin.copy': {
          dest: v.text('path'),
          content: v.text('content') ? `${v.text('content')}\n` : '',
          mode: v.text('mode'),
          ...(owner ? { owner, group: owner } : {})
        }
      }
    ]
  }
}

export const gitRecipe: Recipe = {
  meta: {
    id: 'git',
    label: 'Git clone/pull',
    description: tk('Ambil atau perbarui kode dari repository Git.'),
    category: 'actions',
    options: [
      {
        key: 'repo',
        label: 'Repository',
        type: 'text',
        default: '',
        placeholder: 'https://github.com/org/app.git'
      },
      {
        key: 'dest',
        label: tk('Folder tujuan'),
        type: 'text',
        default: '',
        placeholder: '/var/www/app',
        pattern: '^/\\S+$',
        patternMessage: tk('Harus path absolut tanpa spasi.')
      },
      {
        key: 'version',
        label: tk('Branch atau tag'),
        type: 'text',
        default: 'main',
        ...PATTERNS.version
      },
      {
        key: 'user',
        label: tk('Pemilik folder'),
        type: 'text',
        default: '',
        placeholder: 'www-data',
        ...PATTERNS.unixUser
      }
    ]
  },
  tasks(v) {
    if (!v.text('repo')) throw new Error(t('Git: repository wajib diisi.'))
    const user = v.text('user')
    const tasks: AnsibleTask[] = [aptInstall('Pasang git', 'git')]
    tasks.push({
      name: `Ambil ${v.text('repo')} (${v.text('version')})`,
      ...(user ? { become: true, become_user: user } : {}),
      'ansible.builtin.git': {
        repo: v.text('repo'),
        dest: v.text('dest'),
        version: v.text('version'),
        force: false
      }
    })
    return tasks
  }
}

export const rebootRecipe: Recipe = {
  meta: {
    id: 'reboot',
    label: 'Reboot',
    description: tk('Restart server lalu tunggu sampai bisa dijangkau lagi.'),
    category: 'actions',
    options: [
      {
        key: 'onlyIfRequired',
        label: tk('Hanya bila diperlukan'),
        type: 'boolean',
        default: true,
        hint: tk('Reboot hanya bila ada /var/run/reboot-required, misalnya setelah update kernel.')
      }
    ]
  },
  tasks(v) {
    if (!v.bool('onlyIfRequired')) {
      return [{ name: 'Reboot server', 'ansible.builtin.reboot': { reboot_timeout: 600 } }]
    }
    return [
      {
        name: 'Cek apakah reboot diperlukan',
        'ansible.builtin.stat': { path: '/var/run/reboot-required' },
        register: 'seasible_reboot_required'
      },
      {
        name: 'Reboot server',
        'ansible.builtin.reboot': { reboot_timeout: 600 },
        when: 'seasible_reboot_required.stat.exists'
      }
    ]
  }
}
