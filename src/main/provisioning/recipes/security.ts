import { t } from '../../app/locale'
import { tk } from '@shared/i18n'
import { aptInstall, serviceRunning, type AnsibleTask, type Recipe } from '../recipe'

interface FirewallRule {
  port: string
  proto?: 'tcp' | 'udp'
  from?: string
}

const RULE = /^(\d{1,5}(?::\d{1,5})?)(?:\/(tcp|udp))?(?:\s+from\s+([0-9A-Fa-f.:/]+))?$/

/** Format aturan: `80/tcp`, `443`, `6000:6010/udp`, atau `5432/tcp from 10.0.0.0/8`. */
function parseRules(lines: string[]): FirewallRule[] {
  return lines.map((line) => {
    const match = RULE.exec(line.trim())
    if (!match) {
      throw new Error(
        t('Firewall: aturan "{line}" tidak valid. Contoh: 80/tcp atau 5432/tcp from 10.0.0.0/8', {
          line
        })
      )
    }
    return { port: match[1], proto: match[2] as FirewallRule['proto'], from: match[3] }
  })
}

const SSH_PORT = '{{ ansible_port | default(22) }}'

export const firewallRecipe: Recipe = {
  meta: {
    id: 'firewall',
    label: 'Firewall (UFW)',
    description: tk(
      'Tolak semua koneksi masuk kecuali port yang diizinkan. Port SSH selalu dibuka otomatis.'
    ),
    category: 'security',
    options: [
      {
        key: 'rules',
        label: tk('Port yang diizinkan'),
        type: 'text',
        default: '80/tcp, 443/tcp',
        hint: tk('Pisahkan dengan koma. Contoh: 80/tcp, 443/tcp, 5432/tcp from 10.0.0.0/8')
      },
      {
        key: 'limitSsh',
        label: tk('Batasi percobaan login SSH'),
        type: 'boolean',
        default: false,
        hint: tk(
          'Memblokir sementara IP yang membuka lebih dari 6 koneksi SSH dalam 30 detik, termasuk Seasible sendiri saat monitoring dan menjalankan perintah, sehingga bisa muncul "waktu habis". Untuk menangkal brute force, lebih baik pakai Fail2ban.'
        )
      }
    ]
  },
  tasks(v) {
    const rules = parseRules(v.list('rules'))

    // SSH dibuka lebih dulu sebelum firewall diaktifkan, supaya koneksi Ansible tidak terputus.
    const tasks: AnsibleTask[] = [
      aptInstall('Pasang UFW', 'ufw'),
      {
        name: 'Izinkan SSH',
        'community.general.ufw': {
          rule: v.bool('limitSsh') ? 'limit' : 'allow',
          port: SSH_PORT,
          proto: 'tcp'
        }
      },
      ...rules.map((rule) => ({
        name: `Izinkan ${rule.port}${rule.proto ? `/${rule.proto}` : ''}${rule.from ? ` dari ${rule.from}` : ''}`,
        'community.general.ufw': {
          rule: 'allow',
          port: rule.port,
          ...(rule.proto ? { proto: rule.proto } : {}),
          ...(rule.from ? { from_ip: rule.from } : {})
        }
      })),
      {
        name: 'Tolak koneksi masuk secara default',
        'community.general.ufw': { default: 'deny', direction: 'incoming' }
      },
      {
        name: 'Izinkan koneksi keluar secara default',
        'community.general.ufw': { default: 'allow', direction: 'outgoing' }
      },
      { name: 'Aktifkan firewall', 'community.general.ufw': { state: 'enabled' } }
    ]
    return tasks
  }
}

export const fail2banRecipe: Recipe = {
  meta: {
    id: 'fail2ban',
    label: 'Fail2ban',
    description: tk('Blokir otomatis IP yang gagal login SSH berulang kali.'),
    category: 'security',
    options: [
      {
        key: 'maxretry',
        label: tk('Maksimal percobaan gagal'),
        type: 'select',
        default: '5',
        choices: [
          { value: '3', label: tk('3 kali') },
          { value: '5', label: tk('5 kali') },
          { value: '10', label: tk('10 kali') }
        ]
      },
      {
        key: 'bantime',
        label: tk('Lama blokir'),
        type: 'select',
        default: '1h',
        choices: [
          { value: '10m', label: tk('10 menit') },
          { value: '1h', label: tk('1 jam') },
          { value: '1d', label: tk('1 hari') }
        ]
      }
    ]
  },
  tasks(v) {
    const jail = [
      '[sshd]',
      'enabled = true',
      `port = ${SSH_PORT}`,
      `maxretry = ${v.text('maxretry')}`,
      `bantime = ${v.text('bantime')}`,
      ''
    ].join('\n')

    return [
      aptInstall('Pasang Fail2ban', 'fail2ban'),
      {
        name: 'Tulis konfigurasi jail SSH',
        'ansible.builtin.copy': { dest: '/etc/fail2ban/jail.local', content: jail, mode: '0644' },
        register: 'seasible_fail2ban_config'
      },
      {
        name: 'Muat ulang Fail2ban',
        'ansible.builtin.service': { name: 'fail2ban', state: 'restarted' },
        when: 'seasible_fail2ban_config.changed'
      },
      serviceRunning('Pastikan Fail2ban berjalan', 'fail2ban')
    ]
  }
}
