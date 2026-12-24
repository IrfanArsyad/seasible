import { t } from '../../app/locale'
import { tk } from '@shared/i18n'
import {
  aptInstall,
  DEFAULT_REMOTE_USER,
  PATTERNS,
  serviceRunning,
  type AnsibleTask,
  type Recipe
} from '../recipe'

/** Alat pendukung aplikasi: Composer, Supervisor (worker antrean), dan audit keamanan Lynis. */

export const composerRecipe: Recipe = {
  meta: {
    id: 'composer',
    label: 'Composer',
    description: tk(
      'Package manager PHP (Laravel, Symfony, WordPress). Butuh PHP, pasang resep PHP lebih dulu.'
    ),
    category: 'runtime',
    options: []
  },
  tasks() {
    return [
      aptInstall('Pasang unzip untuk Composer', ['unzip', 'curl']),
      {
        name: 'Pasang Composer (installer resmi, checksum diperiksa)',
        'ansible.builtin.shell': {
          cmd: [
            'set -e',
            'command -v php >/dev/null 2>&1 || { echo "PHP belum terpasang. Pasang resep PHP dulu." >&2; exit 1; }',
            'TMP=$(mktemp -d)',
            'trap \'rm -rf "$TMP"\' EXIT',
            'EXPECTED=$(curl -fsSL https://composer.github.io/installer.sig)',
            'curl -fsSL https://getcomposer.org/installer -o "$TMP/composer-setup.php"',
            "ACTUAL=$(php -r \"echo hash_file('sha384', '$TMP/composer-setup.php');\")",
            '[ "$EXPECTED" = "$ACTUAL" ] || { echo "Checksum installer Composer tidak cocok, pemasangan dibatalkan." >&2; exit 1; }',
            'php "$TMP/composer-setup.php" --quiet --install-dir=/usr/local/bin --filename=composer'
          ].join('\n'),
          executable: '/bin/bash',
          creates: '/usr/local/bin/composer'
        }
      },
      {
        name: 'Versi Composer',
        'ansible.builtin.command': 'composer --version',
        environment: { COMPOSER_ALLOW_SUPERUSER: '1' },
        register: 'seasible_composer_version',
        changed_when: false,
        when: 'not ansible_check_mode'
      },
      {
        name: 'Composer terpasang',
        'ansible.builtin.debug': { msg: '{{ seasible_composer_version.stdout | default("") }}' },
        when: 'not ansible_check_mode'
      }
    ]
  }
}

const PROGRAM_NAME = /^[A-Za-z0-9_-]+$/

export const supervisorRecipe: Recipe = {
  meta: {
    id: 'supervisor',
    label: 'Supervisor',
    description: tk(
      'Jaga proses tetap hidup, misalnya worker antrean Laravel (queue:work) atau bot. Restart otomatis bila mati.'
    ),
    category: 'runtime',
    options: [
      {
        key: 'name',
        label: tk('Nama program'),
        type: 'text',
        default: '',
        placeholder: 'laravel-worker',
        hint: tk('Kosongkan untuk memasang Supervisor saja.'),
        pattern: '^[A-Za-z0-9_-]*$',
        patternMessage: tk('Gunakan huruf, angka, garis bawah, atau tanda hubung.')
      },
      {
        key: 'command',
        label: tk('Perintah'),
        type: 'text',
        default: '',
        placeholder: 'php /var/www/app/artisan queue:work --sleep=3 --tries=3'
      },
      {
        key: 'directory',
        label: tk('Folder kerja'),
        type: 'text',
        default: '',
        placeholder: '/var/www/app',
        pattern: '^(/[A-Za-z0-9._/-]*)?$',
        patternMessage: tk('Isi path absolut, misalnya /var/www/app.')
      },
      {
        key: 'user',
        label: tk('Jalankan sebagai user'),
        type: 'text',
        default: '',
        placeholder: tk('Kosongkan untuk user SSH'),
        ...PATTERNS.unixUser
      },
      {
        key: 'numprocs',
        label: tk('Jumlah proses'),
        type: 'select',
        default: '1',
        choices: ['1', '2', '3', '4', '8'].map((value) => ({ value, label: value }))
      }
    ]
  },
  tasks(v) {
    const tasks: AnsibleTask[] = [
      aptInstall('Pasang Supervisor', 'supervisor'),
      serviceRunning('Pastikan Supervisor berjalan', 'supervisor')
    ]
    const name = v.text('name')
    if (!name) return tasks
    if (!PROGRAM_NAME.test(name)) throw new Error(t('Supervisor: nama program tidak valid.'))
    const command = v.text('command')
    if (!command) throw new Error(t('Supervisor: perintah wajib diisi bila nama program diisi.'))
    if (/[\r\n]|\{\{|\{%/.test(command))
      throw new Error(t('Supervisor: perintah harus satu baris dan tidak boleh berisi {{ atau {%.'))
    const numprocs = ['1', '2', '3', '4', '8'].includes(v.text('numprocs'))
      ? v.text('numprocs')
      : '1'
    const directory = v.text('directory')
    // Supervisor memakai % untuk variabel, jadi % di perintah ditulis %%.
    const conf = [
      `[program:${name}]`,
      `command=${command.replace(/%/g, '%%')}`,
      ...(directory ? [`directory=${directory}`] : []),
      `user=${v.text('user') || DEFAULT_REMOTE_USER}`,
      `numprocs=${numprocs}`,
      'process_name=%(program_name)s_%(process_num)02d',
      'autostart=true',
      'autorestart=true',
      'stopasgroup=true',
      'killasgroup=true',
      'redirect_stderr=true',
      `stdout_logfile=/var/log/supervisor/${name}.log`,
      'stopwaitsecs=3600',
      ''
    ].join('\n')
    tasks.push(
      {
        name: `Tulis konfigurasi program ${name}`,
        'ansible.builtin.copy': {
          dest: `/etc/supervisor/conf.d/seasible-${name}.conf`,
          content: conf,
          mode: '0644'
        },
        register: 'seasible_supervisor_conf'
      },
      {
        name: `Muat program ${name}`,
        'ansible.builtin.shell': 'supervisorctl reread && supervisorctl update',
        when: 'seasible_supervisor_conf.changed'
      },
      {
        name: `Status program ${name}`,
        'ansible.builtin.shell': `sleep 3; supervisorctl status '${name}:*' || true`,
        register: 'seasible_supervisor_status',
        changed_when: false,
        when: 'not ansible_check_mode'
      },
      {
        name: `Hasil program ${name}`,
        'ansible.builtin.debug': {
          msg:
            "{{ seasible_supervisor_status.stdout_lines | default([]) + ['Log: /var/log/supervisor/" +
            name +
            ".log'] }}"
        },
        when: 'not ansible_check_mode'
      }
    )
    return tasks
  }
}

export const lynisRecipe: Recipe = {
  meta: {
    id: 'lynis',
    label: tk('Audit keamanan (Lynis)'),
    description: tk(
      'Periksa keamanan server dan beri skor (hardening index) beserta peringatan yang perlu dibereskan. Tidak mengubah apa pun.'
    ),
    category: 'security',
    options: []
  },
  tasks() {
    const lines = 'seasible_lynis.stdout_lines | default([])'
    return [
      aptInstall('Pasang Lynis', 'lynis'),
      {
        name: 'Jalankan audit Lynis',
        'ansible.builtin.shell': [
          'lynis audit system --quick --no-colors --quiet >/dev/null 2>&1 || true',
          "grep -E '^(hardening_index|warning\\[\\]|suggestion\\[\\])=' /var/log/lynis-report.dat || true"
        ].join('\n'),
        register: 'seasible_lynis',
        changed_when: false
      },
      {
        name: 'Hasil audit Lynis',
        'ansible.builtin.debug': {
          msg: [
            'Skor keamanan (hardening index): {{ ' +
              lines +
              " | select('match', '^hardening_index=') | first | default('hardening_index=?') | replace('hardening_index=', '') }} dari 100",
            'Peringatan: {{ ' +
              lines +
              " | select('match', '^warning') | map('regex_replace', '^warning\\[\\]=([^|]*)\\|([^|]*)\\|.*$', '\\1: \\2') | list }}",
            'Saran perbaikan: {{ ' +
              lines +
              " | select('match', '^suggestion') | list | length }} butir. Laporan lengkap: /var/log/lynis-report.dat dan /var/log/lynis.log di server."
          ]
        }
      }
    ]
  }
}
