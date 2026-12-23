import { tk } from '@shared/i18n'
import {
  DEFAULT_REMOTE_USER,
  PATTERNS,
  serviceRunning,
  type AnsibleTask,
  type Recipe
} from '../recipe'

export const dockerRecipe: Recipe = {
  meta: {
    id: 'docker',
    label: 'Docker',
    description: tk('Docker Engine dan Docker Compose dari skrip resmi get.docker.com.'),
    category: 'tools',
    options: [
      {
        key: 'addUser',
        label: tk('Izinkan user menjalankan docker tanpa sudo'),
        type: 'boolean',
        default: true
      },
      {
        key: 'user',
        label: 'User',
        type: 'text',
        default: '',
        placeholder: tk('Kosongkan untuk user SSH'),
        ...PATTERNS.unixUser
      }
    ]
  },
  tasks(v) {
    const tasks: AnsibleTask[] = [
      {
        name: 'Pasang Docker',
        'ansible.builtin.shell': {
          cmd: 'curl -fsSL https://get.docker.com | sh',
          creates: '/usr/bin/docker'
        }
      },
      serviceRunning('Pastikan Docker berjalan', 'docker')
    ]

    if (v.bool('addUser')) {
      tasks.push({
        name: 'Tambahkan user ke group docker',
        'ansible.builtin.user': {
          name: v.text('user') || DEFAULT_REMOTE_USER,
          groups: 'docker',
          append: true
        }
      })
    }
    return tasks
  }
}
