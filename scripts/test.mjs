// Jalankan Vitest dengan huruf drive kapital. Di Windows, path "c:\..." (misalnya dari terminal
// VS Code atau Git Bash) membuat Vitest memuat modulnya dua kali lalu gagal menemukan runner,
// jadi folder kerja dan path vitest sama-sama dinormalkan.
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..').replace(/^[a-z]:/, (d) =>
  d.toUpperCase()
)
const args = process.argv.slice(2)
const result = spawnSync(
  process.execPath,
  [join(root, 'node_modules', 'vitest', 'vitest.mjs'), ...(args.length ? args : ['run'])],
  { cwd: root, stdio: 'inherit' }
)
process.exit(result.status ?? 1)
