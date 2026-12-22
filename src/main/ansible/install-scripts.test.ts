import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { INSTALL_ANSIBLE_SCRIPT, INSTALL_SSHPASS_SCRIPT } from './executor'

/** `sh -n` memeriksa sintaks tanpa menjalankan apa pun. Dilewati bila tidak ada shell POSIX. */
function syntaxError(script: string): string | null {
  const result = spawnSync('sh', ['-n'], { input: script, encoding: 'utf8' })
  if (result.error) return null
  return result.status === 0 ? null : result.stderr
}

describe('skrip pemasangan', () => {
  it('sintaks shell valid', () => {
    expect(syntaxError(INSTALL_ANSIBLE_SCRIPT)).toBeNull()
    expect(syntaxError(INSTALL_SSHPASS_SCRIPT)).toBeNull()
  })

  it('sshpass memakai cara menjadi root yang sama dengan pemasangan Ansible', () => {
    expect(INSTALL_SSHPASS_SCRIPT).toContain('IFS= read -r SEASIBLE_PW || true')
    expect(INSTALL_SSHPASS_SCRIPT).toContain('asroot() { sudo -n "$@"; }')
    expect(INSTALL_SSHPASS_SCRIPT).toContain('exit 12')
    // Tidak memasang ulang bila sudah ada, dan memastikan hasilnya di akhir.
    expect(INSTALL_SSHPASS_SCRIPT.split('\n')[1]).toMatch(/command -v sshpass.*exit 0/)
    expect(INSTALL_SSHPASS_SCRIPT.trim().split('\n').pop()).toMatch(/command -v sshpass/)
  })

  it('sshpass terpasang di sistem tanpa sshpass lewat package manager yang ada', () => {
    // Simulasi: root, apt-get palsu yang mencatat argumen dan "memasang" sshpass.
    const script = [
      'set -e',
      // Mesin yang sudah punya sshpass tidak bisa mensimulasikan pemasangan.
      'if command -v sshpass >/dev/null 2>&1; then echo SKIP; exit 0; fi',
      'dir=$(mktemp -d)',
      'trap \'rm -rf "$dir"\' EXIT',
      'cat > "$dir/apt-get" <<\'EOF\'',
      '#!/bin/sh',
      'echo "apt-get $*" >> "$LOG"',
      'case "$*" in *install*) printf "#!/bin/sh\\n" > "$BIN/sshpass"; chmod +x "$BIN/sshpass";; esac',
      'EOF',
      'printf \'#!/bin/sh\\necho 0\\n\' > "$dir/id"',
      'chmod +x "$dir/apt-get" "$dir/id"',
      'export BIN="$dir" LOG="$dir/log" PATH="$dir:$PATH"',
      'printf "\\n" | sh -c "$SCRIPT"',
      'cat "$LOG"'
    ].join('\n')
    const result = spawnSync('sh', ['-c', script], {
      encoding: 'utf8',
      env: { ...process.env, SCRIPT: INSTALL_SSHPASS_SCRIPT }
    })
    if (result.error || result.stdout.trim() === 'SKIP') return
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('install -y -q sshpass')
  })
})
