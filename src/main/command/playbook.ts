import { renderPlaybook } from '../provisioning/composer'

/** Batas panjang perintah, supaya playbook dan log tetap wajar. */
export const MAX_COMMAND_LENGTH = 20_000

/** Nama task diproses template oleh Ansible, jadi kurung kurawal dibuang dan dipotong. */
function taskLabel(command: string): string {
  const firstLine = command.split('\n').find((line) => line.trim()) ?? command
  const clean = firstLine.replace(/[{}%#]/g, '').trim()
  return clean.length > 80 ? `${clean.slice(0, 77)}...` : clean
}

/**
 * Playbook untuk menjalankan perintah bash bebas di setiap host target.
 *
 * Perintah dikirim sebagai base64 lalu dijalankan `bash -c`, sehingga `{{ }}`, tanda kutip,
 * dan `$` tidak diubah oleh template Ansible maupun shell. stdin ditutup supaya perintah
 * interaktif (nano, htop, read) langsung berhenti, bukan menggantung.
 * Output dicetak per host; exit code bukan 0 membuat host tersebut ditandai gagal.
 */
export function buildCommandPlaybook(command: string, become: boolean): string {
  const encoded = Buffer.from(command, 'utf8').toString('base64')
  const label = taskLabel(command)

  return renderPlaybook([
    {
      name: `Perintah: ${label}`,
      hosts: 'all',
      become,
      gather_facts: false,
      tasks: [
        {
          name: `Jalankan: ${label}`,
          'ansible.builtin.shell': `bash -c "$(printf '%s' '${encoded}' | base64 -d)" </dev/null`,
          args: { executable: '/bin/bash' },
          register: 'seasible_cmd',
          failed_when: false
        },
        {
          name: 'Output',
          'ansible.builtin.debug': { var: 'seasible_cmd.stdout_lines' },
          when: "seasible_cmd.stdout | default('') | length > 0"
        },
        {
          name: 'Output error (stderr)',
          'ansible.builtin.debug': { var: 'seasible_cmd.stderr_lines' },
          when: "seasible_cmd.stderr | default('') | length > 0"
        },
        {
          name: 'Periksa exit code',
          // Tanpa `rc` berarti perintah tidak sempat jalan, misalnya sudo meminta password.
          'ansible.builtin.fail': {
            msg: "Perintah gagal (exit code {{ seasible_cmd.rc | default('-') }}). {{ seasible_cmd.msg | default('') if seasible_cmd.rc is not defined else 'Lihat output di atas.' }}"
          },
          when: 'seasible_cmd.rc | default(1) != 0'
        }
      ]
    }
  ])
}
