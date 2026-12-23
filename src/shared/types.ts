/**
 * Model domain yang dipakai bersama oleh main process, preload, dan renderer.
 * File ini tidak boleh mengimpor apa pun dari Electron atau Node.
 */

export type Vars = Record<string, string>

/**
 * Cara Ansible menjadi root di host. sudo: password user SSH (atau tanpa password bila
 * sudo-nya NOPASSWD). su: password akun root, untuk user yang tidak punya hak sudo.
 */
export type BecomeMethod = 'sudo' | 'su'

export interface Host {
  id: string
  /** Alias host di inventory Ansible, misalnya `web-01`. */
  name: string
  /** IP atau hostname yang dipakai untuk SSH (`ansible_host`). */
  address: string
  port: number
  user: string
  groupIds: string[]
  vars: Vars
  notes: string
  /**
   * Path private key di komputer ini (Windows). Kosong berarti memakai key default control node.
   * Saat run, key diunggah sementara ke folder run di control node.
   */
  privateKeyPath: string
  /**
   * Passphrase key tersimpan terenkripsi di komputer ini. Nilainya tidak pernah dikirim ke
   * renderer, hanya status ini.
   */
  hasPassphrase: boolean
  /**
   * Cara login SSH: `key` (private key, ssh-agent, atau key default), `password`, atau `both`
   * (key dicoba dulu, password sebagai cadangan). Kosong berarti `key`, seperti versi lama.
   */
  authMethod?: HostAuthMethod
  /**
   * Password login SSH tersimpan terenkripsi di komputer ini. Nilainya tidak pernah dikirim ke
   * renderer, hanya status ini.
   */
  hasPassword?: boolean
  /**
   * Private key dilindungi passphrase tetapi passphrase-nya belum disimpan, sehingga host
   * belum bisa dipakai. Dihitung saat daftar host dibaca, tidak disimpan.
   */
  keyLocked?: boolean
  /**
   * Host tanpa private key memakai key default di folder .ssh. Terisi bila key default itu
   * dikunci passphrase, supaya form bisa langsung menawarkannya. Dihitung, tidak disimpan.
   */
  defaultKeyPath?: string
  /**
   * Password sudo tersimpan terenkripsi di komputer ini, dipakai Ansible sebagai
   * `ansible_become_password`. Nilainya tidak pernah dikirim ke renderer.
   */
  hasSudoPassword: boolean
  /** Kosong berarti `sudo`. Password untuk keduanya disimpan di tempat yang sama. */
  becomeMethod?: BecomeMethod
  /**
   * Host nonaktif tidak pernah dihubungi: dilewati monitoring, tidak ikut run, dan tidak bisa
   * dibuka di terminal sampai diaktifkan lagi. Datanya tetap tersimpan.
   */
  disabled?: boolean
  createdAt: string
  updatedAt: string
}

export type HostInput = Omit<
  Host,
  | 'id'
  | 'createdAt'
  | 'updatedAt'
  | 'hasPassphrase'
  | 'keyLocked'
  | 'defaultKeyPath'
  | 'hasSudoPassword'
  | 'hasPassword'
> & {
  id?: string
  /** Password login SSH. `undefined` atau string kosong: tidak diubah. `null`: dihapus. */
  password?: string | null
  /** Pakai password login (baru atau tersimpan) juga sebagai password sudo. */
  sudoFromLogin?: boolean
  /**
   * Passphrase private key. `undefined` atau string kosong: tidak diubah. `null`: dihapus.
   * Passphrase lama ikut terhapus bila path key diganti tanpa passphrase baru.
   */
  passphrase?: string | null
  /**
   * Password untuk menjadi root: password sudo user, atau password root bila `becomeMethod` su.
   * `undefined` atau string kosong: tidak diubah. `null`: dihapus.
   */
  sudoPassword?: string | null
}

export interface Group {
  id: string
  name: string
  description: string
  vars: Vars
  createdAt: string
  updatedAt: string
}

export type GroupInput = Omit<Group, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }

export interface HostImportResult {
  imported: number
  skipped: { name: string; reason: string }[]
}

/* ---------- File SSH di komputer ini ---------- */

export interface SshKeyFile {
  path: string
  name: string
  /** Dilindungi passphrase. */
  encrypted: boolean
  /** `ppk`: key PuTTY, otomatis dikonversi ke OpenSSH saat dipakai. */
  format?: 'ppk'
}

/** Hasil uji login SSH dari form host, sebelum host disimpan. */
export interface HostTestResult {
  ok: boolean
  /** Ringkasan: berhasil, atau alasan gagal yang bisa ditindaklanjuti. */
  message: string
  /** Jenis masalah bila gagal, untuk menyorot kolom yang perlu diperbaiki. */
  issue?: HostIssue
  /** Lama koneksi sampai login berhasil, milidetik. */
  latencyMs?: number
  hostname?: string
  os?: string
  user?: string
  sudo?: SudoAccess
  /** Hasil uji password sudo yang diisi: true cocok, false salah, kosong bila tidak diuji. */
  sudoPasswordOk?: boolean
}

/** Satu entri `Host` dari ~/.ssh/config yang sudah digabung dengan blok wildcard. */
export interface SshConfigHost {
  alias: string
  hostName: string
  user: string
  port: number
  identityFile: string
  proxyJump: string
}

export interface PlaybookMeta {
  name: string
  size: number
  updatedAt: string
}

export interface PlaybookFile {
  name: string
  content: string
}

/** Tempat `ansible-playbook` dijalankan. */
/**
 * direct: langsung dari komputer ini, Ansible dijalankan di tiap server (tanpa WSL).
 * wsl: Ansible di WSL komputer ini. ssh: Ansible di satu control node Linux.
 */
export type ExecutorKind = 'direct' | 'ssh' | 'wsl'

/** Tema tampilan. `system` mengikuti pengaturan Windows/macOS. */
export type ThemePreference = 'system' | 'light' | 'dark'

export type SshAuthMethod = 'key' | 'password' | 'agent'

/** Cara login SSH ke host inventory. */
export type HostAuthMethod = 'key' | 'password' | 'both'

export interface SshSettings {
  host: string
  port: number
  username: string
  authMethod: SshAuthMethod
  privateKeyPath: string
  /** Folder kerja sementara di control node. Boleh diawali `~`. */
  workDir: string
}

export interface WslSettings {
  /** Kosong berarti distro default. */
  distro: string
}

export interface AnsibleSettings {
  hostKeyChecking: boolean
}

/**
 * Sumber jawaban asisten AI:
 * - `router`: API yang kompatibel OpenAI, misalnya 9router.
 * - `claude`: Claude Code CLI yang sudah login di komputer ini (langganan Claude, tanpa API key).
 * - `codex`: Codex CLI yang sudah login dengan akun ChatGPT.
 */
export type AiProvider = 'router' | 'claude' | 'codex'

export interface AiSettings {
  provider: AiProvider
  /** Contoh: `http://localhost:20128/v1` (9router). */
  baseUrl: string
  /** Model untuk provider `router`. */
  model: string
  /** Alias model Claude Code (`opus`, `sonnet`, `haiku`). Kosong berarti default CLI. */
  claudeModel: string
  /** Model Codex. Kosong berarti default CLI. */
  codexModel: string
}

/** Pemantauan latar: notifikasi saat server bermasalah walau halaman Monitoring tidak dibuka. */
export interface AlertSettings {
  enabled: boolean
  /** Jeda antar pengecekan, dalam menit. */
  intervalMinutes: number
  /** Beri tahu bila disk terpakai mencapai persen ini. */
  diskPercent: number
  /** Beri tahu bila RAM terpakai mencapai persen ini. */
  memoryPercent: number
  telegram: TelegramSettings
}

/** Kirim notifikasi server ke Telegram lewat bot milik pengguna. Token bot disimpan terenkripsi. */
export interface TelegramSettings {
  enabled: boolean
  /** Chat tujuan: chat pribadi dengan bot, atau grup tempat bot ditambahkan. */
  chatId: string
  /** Kirim juga pesan saat masalah sudah pulih. */
  notifyRecovery: boolean
}

/** Chat yang ditemukan dari pesan terakhir ke bot Telegram. */
export interface TelegramChat {
  id: string
  name: string
  /** private, group, supergroup, atau channel. */
  type: string
}

/** Perilaku aplikasi di latar, supaya pemantauan server tetap berjalan saat jendela ditutup. */
export interface BackgroundSettings {
  /** Menutup jendela menyembunyikan Seasible ke tray, bukan keluar. */
  runInBackground: boolean
  /** Jalankan otomatis (tersembunyi di tray) saat masuk Windows. */
  startAtLogin: boolean
}

export interface Settings {
  executor: ExecutorKind
  ssh: SshSettings
  wsl: WslSettings
  ansible: AnsibleSettings
  ai: AiSettings
  alerts: AlertSettings
  background: BackgroundSettings
}

/** Jumlah isi paket ekspor konfigurasi. */
export interface ConfigSummary {
  hosts: number
  groups: number
  workflows: number
  playbooks: number
  skills: number
  notes: number
  environments: number
}

export interface ConfigImportPreview {
  path: string
  exportedAt: string
  appVersion: string
  summary: ConfigSummary
}

export type ServerAlertKind = 'offline' | 'disk' | 'memory' | 'service'

/** Satu masalah server yang ditemukan pemantauan latar. */
export interface ServerAlert {
  /** Kunci unik masalah, supaya notifikasi tidak diulang selama masalahnya sama. */
  key: string
  hostId: string
  host: string
  kind: ServerAlertKind
  title: string
  detail: string
  /** Pertanyaan siap kirim ke asisten AI untuk mendiagnosa masalah ini. */
  prompt: string
  /** Pertama kali masalah ini terlihat. */
  at: string
  /** Terakhir kali pengecekan memastikan masalah ini masih ada. */
  checkedAt?: string
}

/** Settings yang dikirim ke renderer: nilai rahasia tidak pernah ikut, hanya statusnya. */
export interface SettingsView extends Settings {
  hasSecret: boolean
  /** API key asisten AI tersimpan. Nilainya tidak pernah dikirim ke renderer. */
  hasAiKey: boolean
  /** Key control node dilindungi passphrase, tetapi passphrase-nya belum disimpan. */
  keyLocked: boolean
  /** Token bot Telegram tersimpan. Nilainya tidak pernah dikirim ke renderer. */
  hasTelegramToken: boolean
  platform: string
}

export interface SettingsInput extends Settings {
  /**
   * Password SSH atau passphrase key.
   * `undefined` atau string kosong: tidak diubah. `null`: dihapus.
   */
  secret?: string | null
  /**
   * Salin passphrase yang tersimpan di host inventory ini sebagai rahasia control node.
   * Dipakai saat salah satu host dipilih sebagai control node. Diabaikan bila `secret` diisi.
   */
  secretFromHostId?: string
  /** API key asisten AI. `undefined` atau kosong: tidak diubah. `null`: dihapus. */
  aiKey?: string | null
  /** Token bot Telegram. `undefined` atau kosong: tidak diubah. `null`: dihapus. */
  telegramToken?: string | null
}

export interface ConnectionTestResult {
  ok: boolean
  message: string
  ansibleVersion?: string
}

export type RunStatus = 'running' | 'success' | 'failed' | 'cancelled'

export interface RunRequest {
  playbook: string
  /** Pola `--limit`. Kosong berarti semua host. */
  limit: string
  checkMode: boolean
  verbosity: number
  /** Nilai mentah untuk `-e`, misalnya `version=1.2 env=prod`. */
  extraVars: string
  /** Id environment yang variabelnya ikut dipakai. Kosong berarti tanpa environment. */
  environment?: string
}

/* ---------- Environment: variabel dan rahasia untuk playbook ---------- */

export interface EnvVariable {
  id: string
  name: string
  /** Rahasia disimpan terenkripsi dan nilainya tidak pernah dikirim ke tampilan atau AI. */
  secret: boolean
  /** Nilai variabel biasa. Selalu kosong untuk rahasia. */
  value: string
  /** Rahasia sudah punya nilai tersimpan. */
  hasValue: boolean
}

export interface PlaybookEnvironment {
  id: string
  name: string
  variables: EnvVariable[]
}

export interface EnvVariableInput {
  /** Kosong untuk variabel baru. */
  id?: string
  name: string
  secret: boolean
  /** Untuk rahasia yang sudah ada: kosong berarti nilai lama tidak diubah. */
  value?: string
}

export interface EnvironmentInput {
  id?: string
  name: string
  variables: EnvVariableInput[]
}

export interface RunSummary {
  id: string
  playbook: string
  /** Nama yang mudah dibaca, misalnya perintah yang dijalankan. Kosong berarti pakai nama playbook. */
  label?: string
  limit: string
  checkMode: boolean
  executor: ExecutorKind
  /** `user@host:port` control node saat run dimulai. Kosong untuk executor WSL. */
  controlNode?: string
  verbosity?: number
  extraVars?: string
  /** Environment yang dipakai run ini (id untuk jalankan ulang, nama untuk ditampilkan). */
  environmentId?: string
  environmentName?: string
  /**
   * Bisa dijalankan ulang dari halaman Runs. False bila run membawa file rahasia sementara
   * (misalnya password database), yang tidak ikut disimpan. Kosong pada run lama.
   */
  rerunnable?: boolean
  status: RunStatus
  exitCode: number | null
  startedAt: string
  finishedAt: string | null
  error?: string
  /** Hasil per host dari output Ansible. Kosong bila run gagal sebelum Ansible berjalan. */
  hosts?: RunHostResult[]
  /** Info akses yang dilaporkan task (URL panel, user, password awal), per host. */
  access?: RunAccess[]
}

/** Cara membuka sesuatu yang baru dipasang run: alamat, akun, dan catatan singkat. */
export interface RunAccess {
  host: string
  title: string
  url?: string
  username?: string
  password?: string
  note?: string
}

/**
 * Jenis kegagalan host pada run, untuk menampilkan petunjuk perbaikan.
 * unreachable: control node tidak bisa SSH ke host. hostKey: fingerprint SSH host ditolak.
 * auth: login ditolak. sudo: sudo butuh password atau password salah.
 * python: Python tidak ada di host. failed: task gagal karena hal lain.
 */
export type RunProblem = 'unreachable' | 'hostKey' | 'auth' | 'sudo' | 'python' | 'failed'

export interface RunHostResult {
  host: string
  ok: number
  changed: number
  failed: number
  unreachable: number
  skipped: number
  /** Kegagalan pertama host ini, bila ada. */
  problem?: { kind: RunProblem; message: string }
}

export interface RunOutputEvent {
  runId: string
  chunk: string
}

/* ---------- Asisten AI ---------- */

export interface AiToolCall {
  id: string
  type: 'function'
  function: { name: string; arguments: string }
}

export type AiImageType = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif'

/** Gambar lampiran pesan pengguna, misalnya screenshot error. */
export interface AiImage {
  mediaType: AiImageType
  /** Isi file dalam base64, tanpa awalan `data:`. */
  data: string
}

/** Pesan percakapan dalam format chat completions OpenAI. */
export interface AiMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | null
  /** Hanya untuk pesan pengguna. */
  images?: AiImage[]
  tool_calls?: AiToolCall[]
  tool_call_id?: string
}

/** Ringkasan satu percakapan asisten di riwayat. */
export interface AiChatSummary {
  id: string
  title: string
  updatedAt: string
  /** Jumlah pesan pengguna. */
  turns: number
}

/**
 * Percakapan tersimpan. `entries` dan `usage` adalah tampilan milik renderer (disimpan apa adanya);
 * `messages` yang dikirim lagi ke model saat percakapan dilanjutkan.
 */
export interface AiChatRecord extends AiChatSummary {
  createdAt: string
  messages: AiMessage[]
  entries: unknown[]
  usage: unknown
}

/** Dokumen Markdown atau PDF buatan asisten, disimpan sementara di komputer pengguna. */
export interface AiDocument {
  id: string
  /** Nama file, misalnya "laporan-server.pdf". */
  name: string
  format: AiDocumentFormat
  /** Ukuran dalam byte. */
  size: number
  createdAt: string
}

export type AiDocumentFormat = 'md' | 'pdf'

/** Aplikasi tujuan berbagi dokumen. */
export type ShareTarget = 'whatsapp' | 'telegram'

export interface ShareResult {
  /**
   * `picker`: aplikasi tujuan membuka pemilih chat dengan file terlampir (Telegram).
   * `clipboard`: file disalin; pengguna menempel (Ctrl+V) di chat tujuan (WhatsApp).
   */
  method: 'picker' | 'clipboard'
  /** Petunjuk singkat untuk pengguna. */
  message: string
  /** Waktu file dihapus otomatis. */
  deleteAt: string
}

/** Ringkasan skill (runbook sysadmin/devops) yang dibaca asisten sesuai kebutuhan. */
/** Satu aksi asisten AI yang mengubah sesuatu, untuk riwayat dan rollback. */
export interface AiActionRecord {
  id: string
  at: string
  chatId: string
  /** Nama tool, misalnya run_command atau write_file. */
  tool: string
  /** Server atau target yang terdampak; domain untuk aksi Cloudflare. */
  targets: string[]
  summary: string
  status: AiToolStatus
  runId?: string
  /** File yang ditulis dan backup-nya (write_file), untuk dipulihkan. */
  path?: string
  backup?: string
}

/** Satu catatan memori asisten, dipakai lintas percakapan supaya tidak perlu mengecek ulang. */
export interface AiMemoryNote {
  id: string
  /** Nama host di inventory, atau null untuk catatan umum. */
  host: string | null
  text: string
  /** ai: dicatat asisten; user: ditulis pengguna. */
  source: 'ai' | 'user'
  createdAt: string
  updatedAt: string
}

export interface AiMemoryNoteInput {
  id?: string
  host: string | null
  text: string
}

/** Hasil pengenalan server (server_facts) yang disimpan sementara. */
export interface AiServerFactsInfo {
  host: string
  at: string
  /** Baris pertama, misalnya versi OS. */
  summary: string
}

export interface AiMemoryState {
  notes: AiMemoryNote[]
  facts: AiServerFactsInfo[]
}

export interface AiSkillSummary {
  name: string
  title: string
  description: string
  tags: string[]
  /** builtin: bawaan aplikasi; custom: buatan pengguna atau AI (menimpa bawaan bernama sama). */
  source: 'builtin' | 'custom'
  /** Skill custom yang menimpa skill bawaan dengan nama sama. */
  overrides?: boolean
}

export interface AiSkill extends AiSkillSummary {
  /** Isi Markdown tanpa frontmatter. */
  content: string
}

export interface AiSkillInput {
  name: string
  title: string
  description: string
  tags: string[]
  content: string
}

/** Satu langkah rencana kerja asisten. */
export interface AiPlanItem {
  step: string
  status: 'pending' | 'in_progress' | 'done' | 'skipped'
}

export type AiToolStatus = 'running' | 'done' | 'error' | 'denied'

/**
 * Cara asisten meminta izin. manual: setiap perintah ke server menunggu persetujuan.
 * auto: perintah yang tidak berisiko langsung dijalankan; yang berisiko tetap ditanyakan.
 */
export type AiApprovalMode = 'manual' | 'auto'

/** Pemakaian token satu panggilan model. */
export interface AiUsage {
  provider: AiProvider
  model?: string
  /** Seluruh token input (ukuran konteks yang dikirim), termasuk yang dibaca dari cache. */
  inputTokens: number
  outputTokens: number
  /** Bagian input yang dibaca dari cache prompt. */
  cachedTokens?: number
  /** Perkiraan biaya setara API yang dilaporkan Claude Code. Langganan tidak ditagih per token. */
  costUsd?: number
  /** Ukuran jendela konteks model, bila diketahui. */
  contextWindow?: number
}

/** Event dari main process selama satu giliran asisten. */
export type AiEvent =
  | { chatId: string; type: 'delta'; text: string }
  | {
      chatId: string
      type: 'tool'
      callId: string
      name: string
      /** Ringkasan aksi untuk ditampilkan, misalnya perintah yang dijalankan. */
      summary: string
      status: AiToolStatus
      /** Id run bila aksi menjalankan perintah, supaya bisa dibuka di Runs. */
      runId?: string
      /** Id workflow bila aksi membuat atau mengubah workflow, supaya bisa dibuka di canvas. */
      workflowId?: string
      /** Nama file playbook bila aksi membaca, membuat, atau menjalankan playbook. */
      playbook?: string
      /** Dokumen yang dibuat asisten, ditampilkan sebagai kartu file yang bisa dibagikan. */
      document?: AiDocument
    }
  | {
      chatId: string
      type: 'approval'
      approvalId: string
      /** Judul kartu izin, misalnya "AI ingin menjalankan workflow di". */
      title: string
      command: string
      target: string
      asRoot: boolean
      reason: string
      /** True bila disetujui otomatis oleh mode Otomatis; kartu hanya informasi. */
      auto?: boolean
    }
  | { chatId: string; type: 'usage'; usage: AiUsage }
  /** Rencana kerja terbaru dari asisten; menggantikan rencana sebelumnya di giliran yang sama. */
  | { chatId: string; type: 'plan'; items: AiPlanItem[] }

export interface AiTestResult {
  ok: boolean
  message: string
  models: string[]
  /** Perintah yang perlu dijalankan pengguna di terminal untuk memperbaiki masalah. */
  fix?: string
}

export interface AiModelOption {
  value: string
  label: string
  description?: string
}

/** Model yang bisa dipilih untuk provider aktif, untuk pemilih model di kotak chat. */
export interface AiModelList {
  provider: AiProvider
  models: AiModelOption[]
  /** Model yang benar-benar dipakai sekarang. Kosong bila belum ada yang dipilih. */
  current: string
  /** Alasan daftar kosong, misalnya 9router belum berjalan. */
  error?: string
}

/* ---------- Terminal SSH dan tunnel ---------- */

export interface TerminalSize {
  cols: number
  rows: number
}

export interface TerminalSession {
  id: string
  hostId: string
  hostName: string
  /** `user@alamat` untuk ditampilkan. */
  target: string
  openedAt: string
}

export interface TerminalDataEvent {
  id: string
  data: string
}

export interface TerminalExitEvent {
  id: string
  message: string
}

/** Port di server yang diteruskan ke port lokal komputer ini lewat SSH. */
export interface TunnelInfo {
  id: string
  hostId: string
  hostName: string
  remotePort: number
  localPort: number
  /** `http://127.0.0.1:<localPort>` */
  url: string
}

/* ---------- Provisioning: katalog paket yang tinggal dicentang ---------- */

export type RecipeCategory =
  | 'system'
  | 'webserver'
  | 'runtime'
  | 'database'
  | 'tools'
  | 'security'
  /** VPN dan jaringan, misalnya WireGuard. */
  | 'network'
  /** Mail server untuk domain sendiri. */
  | 'email'
  /** Pemantauan server: Zabbix, Grafana, Uptime Kuma, Netdata. */
  | 'monitoring'
  /** Aplikasi web self-hosted: n8n, Gitea, Vaultwarden, Adminer. */
  | 'apps'
  /** Langkah umum (command, service, file) yang dipakai di canvas Workflow. */
  | 'actions'

export type RecipeOptionValue = string | boolean

export interface RecipeOption {
  key: string
  label: string
  type: 'text' | 'textarea' | 'select' | 'boolean'
  default: RecipeOptionValue
  choices?: { value: string; label: string }[]
  placeholder?: string
  hint?: string
  /**
   * Kunci terjemahan untuk `hint` yang berparameter, misalnya `Bawaan {port}.`. `hint` tetap
   * berisi teks jadinya (bahasa Indonesia) untuk AI dan tampilan bawaan.
   */
  hintI18n?: { text: string; params: Record<string, string | number> }
  /** Regex (string) untuk memvalidasi isian teks. */
  pattern?: string
  /** Pesan bila `pattern` tidak cocok. */
  patternMessage?: string
}

/** Info resep yang dikirim ke renderer. Task Ansible-nya tetap di main process. */
export interface RecipeMeta {
  id: string
  label: string
  description: string
  category: RecipeCategory
  options: RecipeOption[]
}

export interface RecipeSelection {
  recipeId: string
  options: Record<string, RecipeOptionValue>
}

/** Perintah bash bebas yang dijalankan di host target lewat Ansible. */
export interface CommandRequest {
  command: string
  /** Pola `--limit`. Kosong berarti semua host. */
  limit: string
  /** Jalankan sebagai root lewat sudo (`become`). */
  become: boolean
}

export interface ProvisionRequest {
  selections: RecipeSelection[]
  limit: string
  checkMode: boolean
}

/* ---------- Workflow: canvas node seperti n8n ---------- */

/** `target`: node Server (awal sebuah play). `recipe`: langkah dari katalog. */
export type WorkflowNodeKind = 'target' | 'recipe'

export interface WorkflowNodeData {
  kind: WorkflowNodeKind
  label: string
  /** Hanya untuk node recipe. */
  recipeId?: string
  options?: Record<string, RecipeOptionValue>
  /** Hanya untuk node target: pola host. Kosong berarti semua host. */
  limit?: string
}

export interface WorkflowNode {
  id: string
  position: { x: number; y: number }
  data: WorkflowNodeData
}

export interface WorkflowEdge {
  id: string
  source: string
  target: string
}

export interface WorkflowGraph {
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
}

export interface Workflow extends WorkflowGraph {
  id: string
  name: string
  description: string
  createdAt: string
  updatedAt: string
}

export type WorkflowInput = Omit<Workflow, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }

export interface WorkflowSummary {
  id: string
  name: string
  description: string
  nodeCount: number
  updatedAt: string
}

export interface WorkflowRunRequest {
  /** Boleh belum disimpan: yang dijalankan adalah isi canvas saat ini. */
  workflow: WorkflowInput
  checkMode: boolean
  /** ID node Server yang dijalankan. Tidak diisi berarti semua jalur. */
  targets?: string[]
}

/* ---------- Database: user dan database di server ---------- */

export type DbEngine = 'postgresql' | 'mysql'

/** `all` = semua hak pada database; `readonly` = hanya membaca (SELECT). */
export type DbPrivilege = 'all' | 'readonly'

export interface DbUser {
  name: string
  /** Hanya MySQL/MariaDB: host asal koneksi, misalnya `localhost` atau `%`. */
  host?: string
  /** Hanya PostgreSQL. */
  superuser?: boolean
  canLogin?: boolean
  createDb?: boolean
  /** Punya password tersimpan. False berarti hanya bisa login lewat socket/sudo (peer). */
  hasPassword?: boolean
  /** Hanya MySQL/MariaDB: plugin login, misalnya `unix_socket` atau `mysql_native_password`. */
  plugin?: string
}

export interface DbDatabase {
  name: string
  /** Hanya PostgreSQL. */
  owner?: string
}

/** Status firewall untuk port database. `none`: UFW tidak terpasang. */
/** `docker`: port dibuka Docker, yang melewati aturan UFW. */
export type DbFirewall = 'inactive' | 'open' | 'closed' | 'none' | 'docker'

/** Cara database bisa dihubungi: port, alamat yang didengarkan, dan firewall. */
export interface DbConnection {
  port: number
  /** Alamat yang benar-benar didengarkan saat ini (dari `ss`). Kosong bila service mati. */
  listen: string[]
  /** Semua alamat listen hanya loopback: tidak bisa diakses dari luar server. */
  localOnly: boolean
  firewall: DbFirewall
  version?: string
  /** PostgreSQL: aturan login dari pg_hba, satu baris per aturan. */
  rules?: string[]
  /** Hanya container: port di dalam container dan apakah dipublikasikan ke host. */
  containerPort?: number
  published?: boolean
}

/** Container Docker yang menjalankan database. */
export interface DbContainer {
  id: string
  name: string
  image: string
  /** Mode jaringan Docker, misalnya `bridge`, `host`, atau nama network compose. */
  network?: string
}

export interface DbEngineState {
  installed: boolean
  users: DbUser[]
  databases: DbDatabase[]
  connection?: DbConnection
  /** Pesan bila engine terpasang tetapi gagal dibaca. */
  error?: string
  /** Ada bila instance ini berjalan di container Docker, bukan terpasang langsung di server. */
  container?: DbContainer
}

export interface DbHostState {
  host: string
  reachable: boolean
  error?: string
  postgresql: DbEngineState
  mysql: DbEngineState
  /** Instance database yang berjalan di container Docker, per mesin. */
  docker: Record<DbEngine, DbEngineState[]>
}

export interface DbInspectResult {
  run: RunSummary
  hosts: DbHostState[]
}

export type DbOperation =
  | {
      kind: 'createUser'
      name: string
      password: string
      /** MySQL: host asal koneksi. Bawaan `localhost`. */
      host?: string
      /** PostgreSQL. */
      superuser?: boolean
      /** PostgreSQL. */
      createDb?: boolean
      /** Opsional: buat database ini sekaligus dengan user sebagai pemilik/pemegang hak penuh. */
      database?: string
    }
  | { kind: 'createDatabase'; name: string; /** PostgreSQL. */ owner?: string }
  | { kind: 'grant'; user: string; host?: string; database: string; privilege: DbPrivilege }
  | { kind: 'setPassword'; user: string; host?: string; password: string }
  | { kind: 'dropUser'; user: string; host?: string }
  | { kind: 'dropDatabase'; name: string }
  | {
      kind: 'configure'
      port: number
      access: DbAccess
      /** IP atau CIDR yang boleh konek saat akses jaringan; `any` = semua alamat. */
      allowFrom: string
      /** Port sebelum diubah, supaya aturan firewall lama ikut ditutup. */
      previousPort?: number
    }

/** `local`: hanya dari server itu sendiri (aman). `network`: bisa dihubungi dari luar. */
export type DbAccess = 'local' | 'network'

export interface DbOperationRequest {
  engine: DbEngine
  /** Host, group, atau pola Ansible. Kosong = semua host. */
  limit: string
  operation: DbOperation
  /** Nama container Docker tujuan. Kosong = database yang terpasang langsung di server. */
  container?: string
}

/* ---------- Monitoring ---------- */

export type HostStatus = 'online' | 'offline' | 'error'

/**
 * Jenis masalah koneksi yang punya langkah perbaikan di UI.
 * passphrase: key terkunci atau passphrase salah. auth: login ditolak.
 * hostKey: fingerprint server berubah. network: host tidak terjangkau.
 */
export type HostIssue = 'passphrase' | 'auth' | 'hostKey' | 'network'

/**
 * Cara user SSH menjadi root, dicek sekali per koneksi monitoring.
 * root: sudah root. nopasswd: sudo tanpa password. password: sudo meminta password.
 * none: sudo tidak terpasang.
 */
export type SudoAccess = 'root' | 'nopasswd' | 'password' | 'none'

export interface DiskUsage {
  mount: string
  device: string
  totalKb: number
  usedKb: number
}

export interface ProcessInfo {
  pid: number
  user: string
  cpu: number
  memory: number
  command: string
}

/** Aksi untuk satu unit systemd dari detail server. */
export type ServiceAction = 'logs' | 'restart' | 'reset' | 'start' | 'stop' | 'disable' | 'diagnose'

/** Satu langkah perbaikan: aksi service yang dijalankan berurutan. */
export interface ServiceFixStep {
  unit: string
  action: 'reset' | 'start' | 'restart' | 'disable'
}

/** Hasil diagnosa otomatis service yang gagal. */
export interface ServiceDiagnosis {
  unit: string
  /** Penyebab dalam bahasa sehari-hari. */
  cause: string
  /** Tidak memengaruhi aplikasi; aman diabaikan. */
  harmless?: boolean
  /** Sekarang sudah berjalan lagi; status gagal berasal dari percobaan lama. */
  active?: boolean
  /** Baris log atau hasil cek konfigurasi yang menjelaskan penyebabnya. */
  evidence: string[]
  /** Perbaikan satu klik, bila ada yang aman dilakukan otomatis. */
  fix?: { label: string; description: string; steps: ServiceFixStep[] }
}

/** Bagian detail server yang diambil sesuai kebutuhan (tidak ikut polling). */
export type InspectSection =
  'processes' | 'services' | 'network' | 'storage' | 'logs' | 'security' | 'docker'

export interface InspectProcess {
  pid: number
  user: string
  /** Persen CPU saat ini (dari top), bisa lebih dari 100 pada multi-core. */
  cpu: number
  memory: number
  /** Memori resident dalam KB. */
  rssKb: number
  state: string
  /** Lama berjalan, format ps (misalnya `2-03:04:05`). */
  elapsed: string
  command: string
}

export interface InspectService {
  unit: string
  description: string
  /** `active`, `inactive`, `failed`, dan seterusnya. */
  active: string
  sub: string
  /** `enabled`, `disabled`, `static`, `masked`, atau kosong bila tidak diketahui. */
  enabled: string
}

export interface InspectPort {
  proto: string
  address: string
  port: number
  process: string
  pid: number | null
  /** Hanya bisa diakses dari server itu sendiri (127.0.0.1 / ::1). */
  local: boolean
}

export interface InspectInterface {
  name: string
  state: string
  addresses: string[]
  rxBytes: number
  txBytes: number
}

export interface InspectFilesystem {
  device: string
  type: string
  mount: string
  sizeKb: number
  usedKb: number
  inodePercent: number | null
}

export interface InspectLogin {
  user: string
  from: string
  when: string
}

export interface InspectContainer {
  id: string
  name: string
  image: string
  state: string
  status: string
  ports: string
  cpu: string
  memory: string
}

export interface HostInspect {
  section: InspectSection
  collectedAt: string
  /** Data diambil dengan akses root (beberapa info hanya lengkap dengan root). */
  root: boolean
  processes?: InspectProcess[]
  services?: InspectService[]
  ports?: InspectPort[]
  interfaces?: InspectInterface[]
  gateway?: string
  dns?: string[]
  connections?: number
  filesystems?: InspectFilesystem[]
  blockDevices?: string
  errors?: string
  kernel?: string
  authFailures?: string[]
  /** Pengelola paket server; kosong bila tidak dikenali, sehingga update tidak bisa dicek. */
  packageManager?: 'apt' | 'dnf' | 'yum' | ''
  /** Daftar update gagal dibaca, jadi `updates` yang kosong bukan berarti sudah terbaru. */
  updatesUnknown?: boolean
  /** Umur daftar paket apt dalam hari bila sudah basi; -1 bila belum pernah diambil. */
  updatesStaleDays?: number
  updates?: string[]
  securityUpdates?: number
  /** Paket yang sengaja ditahan apt (dirilis bertahap atau di-hold), tidak ikut diperbarui. */
  heldUpdates?: number
  /** Perbaikan yang dilepas Seasible di server ini masih berjalan. */
  fixRunning?: boolean
  rebootRequired?: boolean
  rebootPackages?: string[]
  firewall?: string
  /** Firewall selain UFW yang sedang menyaring koneksi masuk, misalnya firewalld. */
  otherFirewall?: string
  fail2ban?: string
  sshd?: Record<string, string>
  logins?: InspectLogin[]
  shellUsers?: string[]
  sudoers?: string[]
  docker?: { installed: boolean; accessible: boolean; containers: InspectContainer[] }
}

/** Perbaikan keamanan yang bisa dijalankan langsung dari Monitoring. */
export type SecurityFixId = 'updates' | 'fail2ban' | 'ssh-root' | 'firewall' | 'reboot'

export interface HostFixStep {
  id: SecurityFixId
  status: 'waiting' | 'running' | 'success' | 'failed'
  /** Hasil atau penyebab gagal, dalam kalimat biasa. */
  note: string
}

/** Perbaikan yang berjalan di server, tetap berjalan walau koneksi atau aplikasi terputus. */
export interface HostFixJob {
  hostId: string
  hostName: string
  status: 'running' | 'success' | 'failed'
  /** `waiting`: menunggu proses paket lain. `reconnecting`: koneksi putus, disambung lagi. */
  phase: 'starting' | 'working' | 'waiting' | 'reconnecting'
  steps: HostFixStep[]
  output: string
  /** Penyebab gagal di luar langkah, misalnya tidak punya akses root. */
  message: string
  /** Perbaikan gagal karena akses root belum diatur. */
  needsRoot?: boolean
  /** Koneksi putus terlalu lama: pekerjaannya mungkin selesai di server, hasilnya belum terbaca. */
  detached?: boolean
  /** Berhasil dan server sedang restart. */
  rebooting?: boolean
  startedAt: string
  finishedAt: string | null
}

/** Isi satu folder: subfolder dan file, diurutkan dari yang terbesar. */
export interface DiskEntry {
  path: string
  sizeKb: number
  kind: 'dir' | 'file'
}

export interface DiskBrowse {
  path: string
  /** Total folder ini menurut du (hanya filesystem yang sama). */
  totalKb: number
  entries: DiskEntry[]
  /** Pemindaian berjalan sebagai root. Tanpa root, folder milik user lain tidak terhitung. */
  root: boolean
}

export interface DiskLargeFile {
  path: string
  sizeKb: number
  /** Waktu terakhir diubah, ISO. */
  modified: string
}

/** File yang sudah dihapus tetapi masih dibuka proses: ruangnya belum kembali. */
export interface DiskDeletedFile {
  path: string
  sizeKb: number
  pid: number
  process: string
  /** Service systemd pemilik proses, bila ada. */
  unit?: string
}

export type DiskCleanup =
  'journal' | 'rotated-logs' | 'apt' | 'docker' | 'snap' | 'crash' | 'autoremove'

/** Tempat yang sering diam-diam memakan disk. */
export interface DiskHog {
  id: string
  label: string
  path: string
  sizeKb: number
  hint: string
  cleanup?: DiskCleanup
}

export interface DiskAnalysis {
  mount: string
  device: string
  sizeKb: number
  usedKb: number
  root: boolean
  hogs: DiskHog[]
  largeFiles: DiskLargeFile[]
  deleted: DiskDeletedFile[]
  /** Blok cadangan root ext4: tidak terhitung "terpakai" tetapi juga tidak tersedia. */
  reservedKb?: number
  kernels?: { installed: number; running: string }
}

export type ContainerAction = 'logs' | 'restart' | 'stop' | 'start'

export interface ServiceActionResult {
  ok: boolean
  /** Ringkasan untuk toast. */
  message: string
  /** Output perintah (log atau status), sudah dipotong. */
  output: string
  /** Hanya untuk aksi `diagnose`. */
  diagnosis?: ServiceDiagnosis
}

/** Kondisi satu host pada satu waktu. Field kosong berarti data itu tidak tersedia di host. */
export interface HostMetrics {
  hostId: string
  status: HostStatus
  /** Alasan bila status bukan `online`. */
  error?: string
  /** Jenis masalah, bila dikenali. */
  issue?: HostIssue
  collectedAt: string
  /** Lama pengambilan data, termasuk membuka koneksi bila perlu. */
  durationMs: number
  hostname?: string
  os?: string
  kernel?: string
  uptimeSeconds?: number
  cores?: number
  /** Persen 0 sampai 100. Null pada pengambilan pertama bila belum ada pembanding. */
  cpuPercent?: number | null
  load?: [number, number, number]
  memory?: { totalKb: number; availableKb: number; swapTotalKb: number; swapFreeKb: number }
  disks?: DiskUsage[]
  /** Byte per detik, dijumlah dari semua interface selain loopback. */
  network?: { rxRate: number | null; txRate: number | null }
  processes?: ProcessInfo[]
  failedServices?: string[]
  sudo?: SudoAccess
}

/** Hasil memasang Ansible di control node. */
export interface InstallAnsibleResult {
  ok: boolean
  message: string
  /** Bagian akhir output perintah, untuk diagnosa. */
  output: string
}

/* ---------- Cloudflare ---------- */

export interface CloudflareAccount {
  id: string
  name: string
}

/** Status koneksi ke API Cloudflare. Token tidak pernah dikirim ke renderer. */
/** Tunnel yang dirujuk DNS (CNAME ke *.cfargotunnel.com) tetapi tidak ada di daftar tunnel. */
export interface CloudflareHiddenTunnel {
  id: string
  hostnames: string[]
  /** `no-access`: token tidak boleh melihatnya. `missing`: tunnel sudah dihapus atau milik akun lain. */
  state: 'no-access' | 'missing'
}

export interface CloudflareTunnelInsight {
  /** false bila token tidak mencakup akun ini (Account Resources), sehingga semua tunnel tersembunyi. */
  accountAccess: boolean
  hidden: CloudflareHiddenTunnel[]
}

export interface CloudflareStatus {
  connected: boolean
  account: CloudflareAccount | null
  /** Semua akun yang bisa diakses token, untuk dipilih bila lebih dari satu. */
  accounts: CloudflareAccount[]
}

export interface CloudflareZone {
  id: string
  name: string
  /** `active`, `pending` (name server belum diarahkan), `initializing`, `moved`. */
  status: string
  /** Nama paket, misalnya "Free Website". */
  plan?: string
  /** Name server Cloudflare yang harus dipasang di registrar domain. */
  nameServers?: string[]
  /** Name server domain saat ini menurut Cloudflare (sebelum dipindah). */
  originalNameServers?: string[]
  paused?: boolean
}

/** Jenis record DNS yang bisa dibuat dan diubah dari aplikasi. */
export type CloudflareDnsType = 'A' | 'AAAA' | 'CNAME' | 'TXT' | 'MX' | 'NS'

export interface CloudflareDnsRecord {
  id: string
  type: string
  /** Nama lengkap, misalnya `app.domain.com`. */
  name: string
  content: string
  proxied: boolean
  proxiable: boolean
  /** 1 berarti otomatis. */
  ttl: number
  priority?: number
  comment?: string
}

export interface CloudflareDnsInput {
  zoneId: string
  /** Kosong berarti record baru. */
  id?: string
  type: CloudflareDnsType
  /** `@` atau kosong untuk domain utama, `app` atau nama lengkap untuk subdomain. */
  name: string
  content: string
  proxied: boolean
  ttl: number
  priority?: number
  comment?: string
}

/** Pengaturan zona yang bisa diubah dari aplikasi; null bila token tidak punya izin membacanya. */
export interface CloudflareZoneSettings {
  ssl: 'off' | 'flexible' | 'full' | 'strict' | null
  alwaysUseHttps: boolean | null
  /** Pesan bila izin Zone Settings belum ada di token. */
  permissionHint?: string
}

export type CloudflareZoneSettingKey = 'ssl' | 'always_use_https'

export interface CloudflareConnector {
  colo: string
  originIp: string
  version: string
  openedAt: string
}

export interface CloudflareTunnel {
  id: string
  name: string
  /** `healthy`, `degraded`, `down`, atau `inactive` (belum pernah tersambung). */
  status: string
  createdAt: string
  connectors: CloudflareConnector[]
}

/** Satu rute public hostname: domain di internet diteruskan ke layanan di server. */
export interface CloudflareRoute {
  hostname: string
  /**
   * Pola path aturan ingress (regex cloudflared), misalnya `/api/*`. Satu hostname boleh punya
   * beberapa aturan dengan path berbeda, jadi hostname saja tidak unik.
   */
  path?: string
  /** Contoh: `http://localhost:3000`. */
  service: string
  /** Lewati verifikasi sertifikat layanan HTTPS lokal (self-signed). */
  noTlsVerify: boolean
}

export interface CloudflareRouteInput {
  tunnelId: string
  zoneId: string
  /** Kosong berarti domain utama zona. */
  subdomain: string
  service: string
  noTlsVerify: boolean
  /** Timpa record DNS yang sudah ada untuk hostname ini. */
  overwriteDns: boolean
}

export interface CloudflareRouteResult {
  routes: CloudflareRoute[]
  /**
   * Hostname sudah punya record DNS lain (misalnya A ke IP server). Tidak ada yang diubah;
   * kirim ulang dengan `overwriteDns` bila pengguna setuju menimpanya.
   */
  dnsConflict?: { type: string; content: string }
}

export interface CloudflareInstallRequest {
  tunnelId: string
  /** Pola host (nama host atau group). */
  limit: string
}

/* ---------- Update aplikasi ---------- */

export type UpdateState =
  'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'latest' | 'error' | 'unsupported'

export interface UpdateStatus {
  state: UpdateState
  /** Versi yang sedang dipakai. */
  current: string
  /** Versi baru, bila ada. */
  version?: string
  /** Persen unduhan, 0–100. */
  percent?: number
  error?: string
  /** Catatan rilis versi baru, teks biasa. */
  notes?: string
  /** Tanggal rilis versi baru (ISO). */
  date?: string
  /** Versi portable tidak bisa memasang sendiri: unduh manual dari halaman rilis. */
  manual?: boolean
  releaseUrl: string
}

/* ---------- Clone server ---------- */

export type CloneGroup = 'system' | 'users' | 'config' | 'apps' | 'database' | 'docker'

/** Satu hal di server lama yang bisa disalin ke server baru. */
export interface CloneItem {
  /** Unik per scan, misalnya `packages`, `path:/var/www`, `docker`. */
  id: string
  group: CloneGroup
  label: string
  detail: string
  sizeKb?: number
  /** Dipilih saat pertama kali tampil. */
  selected: boolean
  warning?: string
}

export interface CloneOs {
  id: string
  version: string
  pretty: string
  arch: string
}

/** Hasil pemindaian server sumber. Hanya membaca. */
export interface CloneScan {
  hostId: string
  host: string
  hostname: string
  os: CloneOs
  usedKb: number
  root: boolean
  items: CloneItem[]
  /** Hal yang tidak bisa disalin otomatis, beserta alasannya. */
  manual: string[]
  /** Domain dari konfigurasi web server, untuk pengingat DNS setelah pindah. */
  domains: string[]
  /** Database (PostgreSQL/MySQL) yang berjalan di container Docker. */
  dbContainers: CloneDbContainer[]
  scannedAt: string
}

export type CloneDbEngine = 'postgresql' | 'mysql'

/** Database di container server lama. */
export interface CloneDbContainer {
  name: string
  engine: CloneDbEngine
  image: string
  running: boolean
  project?: string
  service?: string
  /** Port di host yang diteruskan ke container. */
  ports: number[]
  /** Volume bernama yang dipasang. */
  volumes: string[]
  /** Folder host yang dipasang (bind mount). */
  binds: string[]
  /** Container lain di project compose yang sama, yang mungkin memakai database ini. */
  neighbors: string[]
}

/**
 * `docker`: tetap di container (volume disalin, container dijalankan lagi).
 * `native`: data dipindah ke database bawaan server baru; containernya tidak dijalankan.
 */
export type CloneDbMode = 'docker' | 'native'

export interface CloneDbChoice {
  container: string
  mode: CloneDbMode
  reason: string
}

/** Database bawaan (bukan container) yang berjalan di server baru. */
export interface CloneNativeDb {
  engine: CloneDbEngine
  version: string
  port: number
  /** Jumlah database aplikasi (di luar database bawaan). */
  databases: number
}

/** Kondisi server tujuan sebelum clone. */
export interface CloneTarget {
  hostId: string
  host: string
  hostname: string
  os: CloneOs
  freeKb: number
  root: boolean
  /** Paket yang dipasang manual (sudah dipakai atau masih kosong). */
  manualPackages: number
  /** Folder aplikasi yang sudah berisi data. */
  existingData: string[]
  sshPort: number
  /** PostgreSQL/MySQL bawaan yang sudah berjalan. */
  databases: CloneNativeDb[]
}

export interface CloneRequest {
  sourceId: string
  targetId: string
  items: string[]
  /** Hentikan container Docker sebentar saat volume disalin supaya datanya konsisten. */
  stopContainers: boolean
  /** Pola yang tidak ikut disalin dari folder aplikasi, misalnya `var/www/app/storage/logs`. */
  excludes?: string[]
  /** Hanya volume Docker ini. Kosong/tidak ada: semua volume. */
  volumes?: string[]
  /** Hanya project compose ini. Kosong/tidak ada: semua project. */
  projects?: string[]
  /** Tempat database di container, per nama container. Tidak ada: pilihan default. */
  dbModes?: Record<string, CloneDbMode>
  /** Clone dikerjakan dan diawasi AI sesuai rencana yang sudah disusun. */
  ai?: {
    planId: string
    /** Id perintah AI (persiapan/penyesuaian) yang disetujui pengguna. */
    commands: string[]
    /** AI boleh langsung menjalankan perbaikan bila ada langkah gagal. */
    autoFix: boolean
  }
}

/** AI yang mengerjakan clone: lewat CLI dan login langganan di komputer ini. */
export type CloneAgent = 'claude' | 'codex'

export interface CloneAgentStatus {
  agent: CloneAgent
  label: string
  ok: boolean
  message: string
  /** Perintah untuk memasang atau login bila belum siap. */
  fix?: string
}

export interface ClonePlanRequest {
  sourceId: string
  targetId: string
  agent: CloneAgent
  /** Permintaan tambahan dari pengguna, misalnya "jangan salin /home/lama". */
  instructions?: string
}

/** Perintah usulan AI, dijalankan sebagai root di server baru. */
export interface CloneAiCommand {
  id: string
  title: string
  why: string
  command: string
}

export interface CloneConflict {
  severity: 'high' | 'medium' | 'low'
  title: string
  detail: string
  resolution: string
}

export interface CloneDecision {
  itemId: string
  include: boolean
  reason: string
}

/** Rencana clone dari AI: apa yang disalin, yang dilewati, bentrokan, dan penyesuaian. */
export interface ClonePlan {
  id: string
  agent: CloneAgent
  sourceId: string
  targetId: string
  /** Analisis singkat yang ditulis AI. */
  analysis: string
  summary: string
  decisions: CloneDecision[]
  excludes: string[]
  /** null: semua volume/project. */
  volumes: string[] | null
  projects: string[] | null
  stopContainers: boolean
  /** Saran AI untuk database di container; pengguna yang memilih (default: tetap di Docker). */
  dbChoices: CloneDbChoice[]
  conflicts: CloneConflict[]
  /** Dijalankan di server baru sebelum menyalin. */
  before: CloneAiCommand[]
  /** Dijalankan di server baru setelah semua tersalin, sebelum pemeriksaan akhir. */
  after: CloneAiCommand[]
  /** Usulan yang ditolak Seasible karena berbahaya. */
  rejected: { title: string; command: string; reason: string }[]
  createdAt: string
}

/** Perbaikan usulan AI yang menunggu persetujuan pengguna. */
export interface CloneApproval {
  id: string
  stepId: string
  title: string
  reason: string
  commands: { title: string; command: string }[]
}

export type CloneStepStatus = 'pending' | 'running' | 'done' | 'warning' | 'failed' | 'skipped'

export interface CloneStep {
  id: string
  label: string
  status: CloneStepStatus
  detail?: string
  /** Byte yang sudah dialirkan (terkompresi) untuk langkah salin. */
  bytes?: number
  startedAt?: string
  finishedAt?: string
  /** Potongan output terakhir, untuk diagnosis. */
  log?: string
  /** Catatan AI: diagnosis bila langkah ini gagal atau bermasalah. */
  ai?: string
}

export type CloneJobStatus = 'running' | 'done' | 'failed' | 'cancelled'

export interface CloneJob {
  id: string
  sourceId: string
  targetId: string
  source: string
  target: string
  status: CloneJobStatus
  steps: CloneStep[]
  startedAt: string
  finishedAt?: string
  /** Langkah lanjutan setelah selesai, misalnya arahkan DNS. */
  notes: string[]
  /** AI yang mengerjakan dan mengawasi clone ini. */
  agent?: CloneAgent
  /** Perbaikan AI yang menunggu persetujuan. */
  approval?: CloneApproval | null
}

/* ---------- File manager ---------- */

export type RemoteFileType = 'file' | 'dir' | 'link' | 'other'

export interface RemoteFile {
  name: string
  path: string
  type: RemoteFileType
  /** Untuk symlink: jenis tujuannya, atau `broken` bila tujuannya tidak ada. */
  target?: RemoteFileType | 'broken'
  linkTo?: string
  size: number
  /** Waktu ubah (ms epoch). */
  modified: number
  /** Mode oktal, misalnya "755". */
  mode: string
  owner: string
  group: string
  /** Nama bukan UTF-8: hanya ditampilkan, tidak bisa dibuka, diubah, atau dihapus dari sini. */
  unsupported?: boolean
}

export interface RemoteListing {
  hostId: string
  path: string
  entries: RemoteFile[]
  /** Isi folder lebih banyak dari batas tampilan. */
  truncated: boolean
  /** true: dijelajahi sebagai root; false: sebagai user login (akses terbatas). */
  asRoot: boolean
  user: string
  home: string
}

export interface RemoteTextFile {
  path: string
  content: string
  size: number
  /** Waktu ubah (detik epoch) saat dibaca, untuk deteksi bentrok saat menyimpan. */
  mtime: number
  /** Hasil menyimpan: tidak disimpan karena file sudah diubah di server sejak dibuka. */
  changed?: boolean
}

export type TransferDirection = 'upload' | 'download'
export type TransferStatus =
  'queued' | 'preparing' | 'running' | 'verifying' | 'done' | 'error' | 'cancelled'

export interface FileTransfer {
  id: string
  direction: TransferDirection
  hostId: string
  hostName: string
  kind: 'file' | 'folder'
  name: string
  /** Upload: sumber di komputer ini. Download: hasil di komputer ini (terisi saat selesai). */
  localPath: string
  /** Upload: folder tujuan di server. Download: path sumber di server. */
  remotePath: string
  size: number
  bytes: number
  status: TransferStatus
  /** Catatan singkat, misalnya "mengemas folder" atau "menyambung ulang 2/8". */
  note?: string
  error?: string
  /** Gagal karena tujuannya sudah ada; bisa diulang dengan menimpa. */
  conflict?: boolean
  /** Byte per detik, rata-rata sejak mulai. */
  speed?: number
  /** Byte yang sudah ada dari transfer sebelumnya (dilanjutkan). */
  resumed?: number
  createdAt: string
  finishedAt?: string
}

export interface UploadRequest {
  hostId: string
  localPaths: string[]
  /** Folder tujuan di server. */
  remoteDir: string
  /** Timpa file/folder dengan nama sama di tujuan. */
  overwrite?: boolean
}

export interface DownloadRequest {
  hostId: string
  remotePaths: string[]
  /** Folder di komputer ini. */
  localDir: string
}
