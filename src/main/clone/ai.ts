import type {
  CloneAgent,
  CloneAiCommand,
  CloneDbChoice,
  CloneConflict,
  CloneDecision,
  CloneScan,
  CloneStep,
  CloneTarget
} from '@shared/types'
import { DB_ENGINE_LABEL } from '@shared/clone-db'
import { tk } from '@shared/i18n'
import { completeWithClaude, completeWithCodex } from '../ai/cli'
import { t } from '../app/locale'
import type { ScanDetails } from './scan'

/**
 * Clone yang dikerjakan AI (Claude Code atau Codex lewat CLI). AI menyusun rencana dan
 * mengawasi; penyalinan tetap dikerjakan mesin clone yang sudah teruji, jadi AI tidak menulis
 * ulang (dan tidak menggandakan) pekerjaan itu. Perintah usulan AI hanya dijalankan di server
 * baru dan selalu disaring lebih dulu.
 */

export async function askAgent(input: {
  agent: CloneAgent
  model: string
  system: string
  prompt: string
  signal: AbortSignal
  onText?: (text: string) => void
}): Promise<string> {
  const request = {
    system: input.system,
    prompt: input.prompt,
    model: input.model,
    signal: input.signal,
    onText: input.onText ?? (() => undefined)
  }
  return input.agent === 'claude' ? completeWithClaude(request) : completeWithCodex(request)
}

/* ---------- Keamanan perintah ---------- */

const DANGER: [RegExp, string][] = [
  [
    /\brm\s+(-[a-zA-Z]+\s+)*(\/|\/\*|\/(bin|boot|etc|home|lib|root|usr|var)\/?)(\s|$|;|&)/,
    tk('menghapus folder sistem')
  ],
  [/\b(mkfs(\.\w+)?|fdisk|sfdisk|parted|wipefs)\b/, tk('mengubah disk')],
  [/\bdd\b[^\n]*\bof=\/dev\//, tk('menulis langsung ke disk')],
  [
    /\b(reboot|shutdown|poweroff|halt)\b|\binit\s+[06]\b|systemctl\s+(reboot|poweroff|halt|kexec)/,
    tk('mematikan atau me-reboot server')
  ],
  [/sshd_config|\/etc\/ssh\b|authorized_keys/, tk('mengubah akses SSH')],
  [
    /systemctl\s+(stop|disable|mask|restart|kill)\s+(ssh|sshd|ssh\.socket)\b/,
    tk('mengganggu layanan SSH')
  ],
  [/\bufw\s+(--force\s+)?(reset|disable|deny\s+22)\b/, tk('mematikan firewall atau menutup SSH')],
  [/\biptables\s+(-F|--flush|-P\s+INPUT\s+DROP)|\bnft\s+flush/, tk('mengosongkan firewall')],
  [/(^|[;&|(]|\s)(passwd|chpasswd)(\s|$)|\busermod\s[^\n]*-p\s/m, tk('mengganti password')],
  [/\b(userdel|deluser)\b/, tk('menghapus user')],
  [
    /\/etc\/(fstab|netplan|network\/interfaces|hostname|hosts\b)|\bhostnamectl\b|\bnmcli\b|\bip\s+(link|addr|route)\s+(del|set|flush)/,
    tk('mengubah jaringan, hostname, atau mount')
  ],
  [/:\(\)\s*\{/, tk('fork bomb')],
  [
    /\bchmod\s+(-R\s+)?[0-7]{3,4}\s+\/(\s|$)|\bchown\s+-R\s+\S+\s+\/(\s|$)/,
    tk('mengubah izin seluruh sistem')
  ],
  [
    /\bdocker\s+(system|volume|image)\s+prune\b|\bdocker\s+rm\s+-f\s+\$\(/,
    tk('menghapus data Docker')
  ],
  [/\b(dropdb|DROP\s+DATABASE)\b/i, tk('menghapus database')]
]

/** Alasan perintah ditolak, atau null bila boleh dijalankan. */
export function dangerReason(command: string): string | null {
  for (const [pattern, reason] of DANGER) if (pattern.test(command)) return t(reason)
  return null
}

/** Perintah yang tetap ditanyakan ke pengguna walau perbaikan otomatis diizinkan. */
export function needsReview(command: string): boolean {
  return (
    /\b(curl|wget)\b[^\n|]*\|\s*(sudo\s+)?(ba|z)?sh\b/.test(command) ||
    /\brm\s+-[a-zA-Z]*r/.test(command) ||
    /\bsed\s+-i\b/.test(command) ||
    /\b(apt(-get)?|dpkg)\s+(remove|purge)\b/.test(command)
  )
}

/* ---------- JSON dari jawaban AI ---------- */

/** Ambil objek JSON dari jawaban: blok ```json terakhir, atau kurung kurawal terluar. */
export function extractJson(text: string): unknown {
  const fences = [...text.matchAll(/```(?:json)?\s*\n([\s\S]*?)```/g)].map((m) => m[1])
  const candidates = [...fences.reverse()]
  const first = text.indexOf('{')
  const last = text.lastIndexOf('}')
  if (first >= 0 && last > first) candidates.push(text.slice(first, last + 1))
  for (const raw of candidates) {
    try {
      const value = JSON.parse(raw.trim()) as unknown
      if (value && typeof value === 'object') return value
    } catch {
      // Coba kandidat berikutnya.
    }
  }
  throw new Error(t('Jawaban AI tidak berisi JSON yang valid.'))
}

/** Teks sebelum blok JSON: analisis yang ditampilkan ke pengguna. */
export function analysisText(text: string): string {
  const cut = text.search(/```/)
  return (cut >= 0 ? text.slice(0, cut) : text).trim()
}

const str = (value: unknown, max = 600): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : ''

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {}

/** Pola exclude tar yang aman: relatif ke /, tanpa `..`, tanpa karakter aneh. */
export function cleanExclude(value: unknown): string | null {
  const text = str(value, 200).replace(/^\/+/, '').replace(/\/+$/, '')
  if (!text || text.includes('..') || !/^[\w.@+*/ -]+$/.test(text)) return null
  if (/^[*/ ]*$/.test(text)) return null
  return text
}

export interface ParsedCommands {
  ok: CloneAiCommand[]
  rejected: { title: string; command: string; reason: string }[]
}

export function parseCommands(value: unknown, prefix: string, limit = 8): ParsedCommands {
  const ok: CloneAiCommand[] = []
  const rejected: ParsedCommands['rejected'] = []
  for (const raw of list(value).slice(0, limit)) {
    const r = record(raw)
    const command = str(r.command, 4000)
    const title = str(r.title, 120) || t('Perintah AI')
    if (!command) continue
    const reason = dangerReason(command)
    if (reason) rejected.push({ title, command, reason })
    else ok.push({ id: `${prefix}${ok.length + 1}`, title, why: str(r.why, 400), command })
  }
  return { ok, rejected }
}

/* ---------- Rencana ---------- */

export const PLAN_SYSTEM = `Kamu adalah engineer migrasi server senior di aplikasi Seasible. Tugasmu menyusun rencana clone server lama ke server baru supaya hasilnya lengkap, tidak ada yang redundan, dan tidak ada yang bertabrakan.

Seasible punya mesin clone yang sudah teruji. Mesin itu mengerjakan setiap item yang dipilih, berurutan:
- system: zona waktu dan swapfile.
- repos: menyalin repository APT tambahan dan kuncinya (file yang sudah ada tidak ditimpa).
- packages: apt-get install semua paket yang dipasang manual di server lama (paket yang tidak tersedia dilewati).
- snaps: snap install.
- users: membuat user yang BELUM ada di server baru (UID sama bila bisa, hash password, SSH key), dan memasang file sudoers baru (divalidasi visudo). User yang sudah ada di server baru, termasuk user login server baru, tidak diubah sama sekali; file sudoers yang sudah ada tidak ditimpa. User login server lama tidak dibuat bila server baru login dengan user lain: file, crontab, unit systemd (User=), dan PM2 miliknya dialihkan ke user login server baru. Jangan menulis perintah yang mengubah user, password, atau sudoers.
- configs: menyalin folder /etc milik layanan (nginx, php, apache2, redis, dll.) dan file konfigurasi paket yang diubah. SSH, jaringan, hostname, fstab tidak pernah disalin.
- ssl: /etc/letsencrypt.
- path:<folder>: menyalin folder aplikasi/data (tar, pemilik dipertahankan). Pola exclude berlaku di sini.
- services: unit systemd buatan sendiri, timer, crontab; lalu mengaktifkan dan menyalakan service yang aktif di server lama.
- postgresql: pg_dumpall --clean lalu dipulihkan (semua database, role, password).
- mysql: dump semua database, user, dan grant.
- docker: memasang Docker, membuat dan mengisi volume, menyalin folder project compose yang belum ikut, lalu docker compose up.
- database di container (PostgreSQL/MySQL yang berjalan di Docker) punya dua mode. PENGGUNA yang memilih; defaultnya "docker", mengikuti server lama:
  - "docker": tetap di container. Volume disalin dan container dijalankan lagi. Bila database bawaan server baru memakai port yang sama dan masih kosong, mesin mematikannya (paket dan datanya tidak dihapus). Bila database bawaan itu sudah berisi data, port bentrok dan kamu yang harus membereskannya.
  - "native": data dipindah ke database bawaan server baru (dump dari container lalu dipulihkan, termasuk user dan password). Service database itu tidak dijalankan di server baru (service lain di project yang sama dinyalakan dengan --no-deps), dan volumenya tidak disalin. Bila server baru belum punya database bawaan, mesin memasangnya.
- PM2 dipulihkan otomatis bila folder home penggunanya ikut.
- firewall: aturan UFW (port SSH server baru dibuka lebih dulu).
- Terakhir pemeriksaan: service gagal dan port yang belum terbuka di server baru.

Tugasmu:
1. Putuskan setiap item: ikut atau tidak, dengan alasan singkat. Default ikut. Lewati hanya bila jelas redundan atau merugikan, misalnya: database native kosong padahal aplikasi memakai database di container; snap bawaan saja (core, lxd); swap bila server baru sudah punya cukup; folder yang isinya hanya cache/sampah.
2. Cegah salinan ganda dan data tidak berguna lewat pola exclude (relatif ke /, boleh glob), misalnya cache, tmp, __pycache__, .npm, file log besar. JANGAN exclude upload, backup, .env, .git, atau data aplikasi. node_modules, vendor, .venv, .next boleh di-exclude HANYA bila kamu menambahkan perintah "after" untuk membangunnya ulang dan project punya lock file; bila ragu, jangan exclude.
3. Pilih volume Docker dan project compose. Isi null untuk semua. Lewati volume yang tidak dipakai container mana pun hanya bila ukurannya besar dan jelas sisa.
4. Untuk setiap database di container, beri SARAN mode (keputusan tetap di tangan pengguna, default "docker"). Sarankan "native" bila server baru sudah menjalankan database bawaan sejenis DAN aplikasinya terhubung lewat port host (localhost/IP server) yang sama, misalnya aplikasi native, PM2, atau cron. Sarankan "docker" bila container lain memakai database itu lewat nama service di jaringan Docker (lihat env DB_HOST/DATABASE_URL di fakta), bila portnya berbeda, atau bila container tidak berjalan. Sebut risiko versi bila database bawaan LEBIH LAMA dari container. Perintah "before" dan "after" TIDAK boleh bergantung pada mode ini, karena mesin sudah menangani kedua mode (termasuk mematikan database bawaan yang kosong bila portnya bentrok).
5. Cari bentrokan dengan isi server baru: port yang sudah dipakai layanan lain (misalnya apache2 di 80 padahal server lama memakai nginx), container/volume dengan nama sama, situs default nginx yang bentrok, user dengan UID sama, versi OS/PHP/PostgreSQL berbeda, arsitektur berbeda, disk kurang, aplikasi yang sama berjalan native dan di Docker.
6. Tulis perintah "before" (di server baru sebelum menyalin) untuk membereskan bentrokan, dan "after" (setelah semua tersalin) untuk penyesuaian: mengganti IP lama dengan IP baru di file yang menyebut IP (sebut filenya satu per satu), membangun ulang dependensi yang di-exclude, versi PHP-FPM yang berbeda, reload layanan. Jangan menulis perintah untuk hal yang sudah dikerjakan mesin (apt install daftar paket, menyalin folder, dump database, compose up).

Aturan perintah:
- Dijalankan sebagai root di server BARU dengan sh (POSIX, bukan bash), non-interaktif (-y, DEBIAN_FRONTEND sudah noninteractive), idempoten, dan aman diulang.
- Jangan pernah menyentuh SSH, jaringan, hostname, fstab, password, firewall SSH; jangan reboot; jangan menghapus data; jangan menjalankan apa pun di server lama.
- Jangan menulis password atau rahasia. Seasible menolak perintah berbahaya.
- Sedikit dan tepat: biasanya 0 sampai 5 perintah per bagian.

Format jawaban:
Analisis:
- 3 sampai 8 poin singkat dalam bahasa Indonesia tentang isi server lama, kondisi server baru, dan keputusan pentingmu.

Lalu SATU blok \`\`\`json berisi:
{
  "summary": "2-4 kalimat rencana",
  "items": [{"id": "<id item>", "include": true, "reason": "alasan singkat"}],
  "excludes": ["var/www/app/storage/framework/cache"],
  "docker_volumes": null,
  "compose_projects": null,
  "stop_containers": true,
  "db_containers": [{"name": "<nama container>", "mode": "docker|native", "reason": "alasan singkat"}],
  "conflicts": [{"severity": "high|medium|low", "title": "", "detail": "", "resolution": ""}],
  "before": [{"title": "", "why": "", "command": ""}],
  "after": [{"title": "", "why": "", "command": ""}]
}
Tidak ada teks setelah blok JSON.`

export function planPrompt(input: {
  scan: CloneScan
  details: ScanDetails
  target: CloneTarget | null
  sourceFacts: string
  targetFacts: string
  instructions: string
}): string {
  const { scan, details, target } = input
  const items = scan.items
    .map(
      (i) =>
        `- ${i.id}: ${i.label} — ${i.detail}${i.sizeKb ? ` (${Math.round(i.sizeKb / 1024)} MB)` : ''}${i.warning ? ` [catatan: ${i.warning}]` : ''}`
    )
    .join('\n')
  return [
    `SERVER LAMA: ${scan.host} (${scan.hostname}), ${scan.os.pretty} ${scan.os.arch}`,
    `Item yang bisa disalin:\n${items}`,
    `Project compose: ${details.composeProjects.map((p) => `${p.name} (${p.dir})`).join(', ') || '-'}`,
    `Volume Docker: ${details.volumes.join(', ') || '-'}`,
    `Database PostgreSQL: ${details.pgDatabases.join(', ') || '-'}`,
    `Database MySQL: ${details.mysqlDatabases.join(', ') || '-'}`,
    `Database di container:\n${
      scan.dbContainers
        .map((c) => {
          return `- ${c.name}: ${DB_ENGINE_LABEL[c.engine]} (${c.image}), ${c.running ? 'berjalan' : 'TIDAK berjalan'}, project ${c.project ?? '-'} service ${c.service ?? '-'}, port host ${c.ports.join(', ') || 'tidak ada'}, volume ${c.volumes.join(', ') || '-'}, bind ${c.binds.join(', ') || '-'}, container lain di project: ${c.neighbors.join(', ') || '-'}. Default: docker, pengguna yang memilih.`
        })
        .join('\n') || '-'
    }`,
    `Service aktif: ${details.enabled.slice(0, 60).join(', ') || '-'}`,
    `Perlu dicek manual menurut pemindai: ${scan.manual.join(' | ') || '-'}`,
    `Fakta server lama:\n${input.sourceFacts}`,
    target
      ? `SERVER BARU: ${target.host} (${target.hostname}), ${target.os.pretty} ${target.os.arch}, ruang kosong ${Math.round(target.freeKb / 1024)} MB, ${target.manualPackages} paket manual, port SSH ${target.sshPort}, sudah berisi data: ${target.existingData.join(', ') || 'tidak'}, database bawaan yang berjalan: ${
          (target.databases ?? [])
            .map(
              (d) =>
                `${DB_ENGINE_LABEL[d.engine]} ${d.version} port ${d.port} (${d.databases} database aplikasi)`
            )
            .join(', ') || 'tidak ada'
        }`
      : 'SERVER BARU: (pemeriksaan dasar tidak tersedia)',
    `Fakta server baru:\n${input.targetFacts}`,
    input.instructions
      ? `PERMINTAAN PENGGUNA (wajib diikuti bila aman):\n${input.instructions}`
      : '',
    'Susun rencananya sekarang sesuai format.'
  ]
    .filter(Boolean)
    .join('\n\n')
}

export interface ParsedPlan {
  summary: string
  decisions: CloneDecision[]
  excludes: string[]
  volumes: string[] | null
  projects: string[] | null
  stopContainers: boolean
  dbChoices: CloneDbChoice[]
  conflicts: CloneConflict[]
  before: CloneAiCommand[]
  after: CloneAiCommand[]
  rejected: ParsedCommands['rejected']
}

export function parsePlan(raw: string, scan: CloneScan, details: ScanDetails): ParsedPlan {
  const data = record(extractJson(raw))
  const known = new Set(scan.items.map((i) => i.id))
  const given = new Map<string, CloneDecision>()
  for (const entry of list(data.items)) {
    const r = record(entry)
    const id = str(r.id, 300)
    if (known.has(id))
      given.set(id, { itemId: id, include: r.include !== false, reason: str(r.reason, 300) })
  }
  // Item yang tidak dibahas AI tetap ikut, sesuai pilihan awal pemindai.
  const decisions = scan.items.map(
    (i) => given.get(i.id) ?? { itemId: i.id, include: i.selected, reason: '' }
  )
  const pick = (value: unknown, all: string[]): string[] | null => {
    if (!Array.isArray(value)) return null
    const chosen = value.map((v) => str(v, 200)).filter((v) => all.includes(v))
    return chosen.length === all.length ? null : chosen
  }
  const severity = (v: unknown): CloneConflict['severity'] =>
    v === 'high' || v === 'low' ? v : 'medium'
  const chosen = new Map<string, CloneDbChoice>()
  for (const entry of list(data.db_containers)) {
    const r = record(entry)
    const name = str(r.name, 200)
    const mode = r.mode === 'native' ? 'native' : r.mode === 'docker' ? 'docker' : null
    if (mode) chosen.set(name, { container: name, mode, reason: str(r.reason, 400) })
  }
  // Saran AI saja; container yang tidak berjalan tidak bisa dipindah ke database server.
  const dbChoices = scan.dbContainers
    .map((c) => chosen.get(c.name))
    .filter((d): d is CloneDbChoice => Boolean(d))
    .filter(
      (d) =>
        d.mode === 'docker' || scan.dbContainers.some((c) => c.name === d.container && c.running)
    )
  const before = parseCommands(data.before, 'b')
  const after = parseCommands(data.after, 'a')
  return {
    summary: str(data.summary, 1200),
    decisions,
    excludes: [
      ...new Set(
        list(data.excludes)
          .map(cleanExclude)
          .filter((v): v is string => Boolean(v))
      )
    ].slice(0, 60),
    volumes: pick(data.docker_volumes, details.volumes),
    projects: pick(
      data.compose_projects,
      details.composeProjects.map((p) => p.name)
    ),
    stopContainers: data.stop_containers !== false,
    dbChoices,
    conflicts: list(data.conflicts)
      .slice(0, 20)
      .map((c) => {
        const r = record(c)
        return {
          severity: severity(r.severity),
          title: str(r.title, 160),
          detail: str(r.detail, 600),
          resolution: str(r.resolution, 600)
        }
      })
      .filter((c) => c.title),
    before: before.ok,
    after: after.ok,
    rejected: [...before.rejected, ...after.rejected]
  }
}

/* ---------- Perbaikan saat berjalan ---------- */

export const FIX_SYSTEM = `Kamu mengawasi clone server di Seasible. Satu langkah selesai dengan masalah. Diagnosa penyebabnya dari log, lalu usulkan perbaikan di server BARU bila memang bisa diperbaiki.

Aturan:
- Perintah dijalankan sebagai root di server baru dengan sh (POSIX), non-interaktif, idempoten.
- Jangan menyentuh SSH, jaringan, hostname, fstab, password; jangan reboot; jangan menghapus data; jangan menjalankan apa pun di server lama.
- Bila masalahnya wajar atau tidak bisa diperbaiki dari server (misalnya paket memang tidak ada di versi OS ini dan tidak ada pengganti, systemd tidak berjalan di container), jelaskan saja tanpa perintah.
- "retry": true hanya bila mengulang langkah yang sama setelah perbaikan akan menyelesaikannya.
- Paling banyak 4 perintah, masing-masing satu tujuan.

Jawab dengan SATU blok \`\`\`json saja:
{"diagnosis": "1-3 kalimat bahasa Indonesia", "commands": [{"title": "", "why": "", "command": ""}], "retry": false}`

export function fixPrompt(input: {
  step: CloneStep
  planSummary: string
  sourceFacts: string
  targetFacts: string
}): string {
  const { step } = input
  return [
    `Langkah: ${step.label}`,
    `Status: ${step.status === 'failed' ? 'GAGAL' : 'selesai dengan peringatan'}`,
    `Keterangan: ${step.detail ?? '-'}`,
    `Log terakhir:\n${(step.log ?? '').trim().split('\n').slice(-60).join('\n') || '-'}`,
    `Rencana clone: ${input.planSummary || '-'}`,
    `Fakta server lama (ringkas):\n${input.sourceFacts.slice(0, 7000)}`,
    `Fakta server baru (sebelum clone):\n${input.targetFacts.slice(0, 7000)}`
  ].join('\n\n')
}

export interface ParsedFix {
  diagnosis: string
  commands: CloneAiCommand[]
  rejected: ParsedCommands['rejected']
  retry: boolean
}

export function parseFix(raw: string, prefix: string): ParsedFix {
  const data = record(extractJson(raw))
  const commands = parseCommands(data.commands, prefix, 4)
  return {
    diagnosis: str(data.diagnosis, 800) || analysisText(raw).slice(0, 800),
    commands: commands.ok,
    rejected: commands.rejected,
    retry: data.retry === true
  }
}

/* ---------- Ringkasan akhir ---------- */

export const SUMMARY_SYSTEM = `Kamu baru saja mengawasi clone server di Seasible. Tulis ringkasan hasil untuk pemilik server dalam bahasa Indonesia yang santai dan jelas: 3 sampai 7 poin singkat (awali dengan "- "). Sebut apa yang berhasil, apa yang perlu dicek atau dikerjakan manual beserta caranya, dan langkah berikutnya (uji lewat IP baru, pindahkan DNS). Jangan mengulang hal yang sama. Tanpa JSON, tanpa judul.`

export function summaryPrompt(input: {
  source: string
  target: string
  targetAddress: string
  steps: CloneStep[]
  planSummary: string
  domains: string[]
}): string {
  const steps = input.steps
    .filter((s) => s.id !== 'ai-summary')
    .map(
      (s) =>
        `- [${s.status}] ${s.label}${s.detail ? `: ${s.detail.slice(0, 300)}` : ''}${s.ai ? ` (catatan AI: ${s.ai.slice(0, 300)})` : ''}`
    )
    .join('\n')
  return [
    `Clone ${input.source} ke ${input.target} (${input.targetAddress}).`,
    `Rencana: ${input.planSummary || '-'}`,
    `Domain di konfigurasi web: ${input.domains.join(', ') || '-'}`,
    `Hasil tiap langkah:\n${steps}`
  ].join('\n\n')
}
