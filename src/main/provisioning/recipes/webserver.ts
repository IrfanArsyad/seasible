import { t } from '../../app/locale'
import { tk } from '@shared/i18n'
import { aptInstall, serviceRunning, type AnsibleTask, type Recipe } from '../recipe'

export const nginxRecipe: Recipe = {
  meta: {
    id: 'nginx',
    label: 'Nginx',
    description: tk('Web server dan reverse proxy.'),
    category: 'webserver',
    options: [
      {
        key: 'removeDefault',
        label: tk('Hapus situs default'),
        type: 'boolean',
        default: false,
        hint: tk('Menghapus halaman "Welcome to nginx".')
      }
    ]
  },
  tasks(v) {
    const tasks: AnsibleTask[] = [aptInstall('Pasang Nginx', 'nginx')]
    if (v.bool('removeDefault')) {
      tasks.push({
        name: 'Hapus situs default',
        'ansible.builtin.file': { path: '/etc/nginx/sites-enabled/default', state: 'absent' },
        register: 'seasible_nginx_default'
      })
      tasks.push({
        name: 'Muat ulang Nginx',
        'ansible.builtin.service': { name: 'nginx', state: 'reloaded' },
        when: 'seasible_nginx_default.changed'
      })
    }
    tasks.push(serviceRunning('Pastikan Nginx berjalan', 'nginx'))
    return tasks
  }
}

export const certbotRecipe: Recipe = {
  meta: {
    id: 'certbot',
    label: "Certbot (Let's Encrypt)",
    description: tk('Sertifikat SSL gratis untuk Nginx. Domain harus sudah mengarah ke server.'),
    category: 'webserver',
    options: [
      {
        key: 'domains',
        label: 'Domain',
        type: 'text',
        default: '',
        placeholder: tk('contoh.com, www.contoh.com'),
        hint: tk('Kosongkan untuk memasang Certbot saja tanpa membuat sertifikat.'),
        pattern: '^[A-Za-z0-9.,\\s-]*$',
        patternMessage: tk('Pisahkan domain dengan koma.')
      },
      {
        key: 'email',
        label: tk('Email notifikasi'),
        type: 'text',
        default: '',
        placeholder: tk('admin@contoh.com'),
        pattern: '^([^\\s@]+@[^\\s@]+\\.[^\\s@]+)?$',
        patternMessage: tk('Format email tidak valid.')
      }
    ]
  },
  tasks(v) {
    const tasks: AnsibleTask[] = [
      aptInstall('Pasang Certbot', ['certbot', 'python3-certbot-nginx'])
    ]
    const domains = v.list('domains')
    if (domains.length === 0) return tasks

    const email = v.text('email')
    if (!email) throw new Error(t('Certbot: email wajib diisi bila domain diisi.'))

    tasks.push({
      name: `Buat sertifikat untuk ${domains.join(', ')}`,
      'ansible.builtin.command': {
        argv: [
          'certbot',
          '--nginx',
          '--non-interactive',
          '--agree-tos',
          '--redirect',
          '-m',
          email,
          ...domains.flatMap((domain) => ['-d', domain])
        ],
        creates: `/etc/letsencrypt/live/${domains[0]}/fullchain.pem`
      }
    })
    return tasks
  }
}
