import type { Locale } from './i18n'
import type {
  DownloadRequest,
  FileTransfer,
  RemoteListing,
  RemoteTextFile,
  SecurityFixId,
  UploadRequest,
  AiDocument,
  AiDocumentFormat,
  ShareResult,
  ShareTarget,
  ConfigImportPreview,
  ConfigSummary,
  ServerAlert,
  TelegramChat,
  AiActionRecord,
  AiMemoryNote,
  AiMemoryNoteInput,
  AiMemoryState,
  CloudflareZoneSettings,
  CloudflareZoneSettingKey,
  CloudflareDnsRecord,
  CloudflareTunnelInsight,
  CloudflareDnsInput,
  AiApprovalMode,
  AiChatRecord,
  AiSkill,
  AiSkillInput,
  AiSkillSummary,
  AiChatSummary,
  AiEvent,
  AiMessage,
  AiTestResult,
  AiModelList,
  CloneAgentStatus,
  CloneJob,
  ClonePlan,
  ClonePlanRequest,
  CloneRequest,
  CloneScan,
  CloneTarget,
  CloudflareInstallRequest,
  CloudflareRoute,
  CloudflareRouteInput,
  CloudflareRouteResult,
  CloudflareStatus,
  CloudflareTunnel,
  CloudflareZone,
  CommandRequest,
  ConnectionTestResult,
  ContainerAction,
  DbInspectResult,
  DbOperationRequest,
  DiskAnalysis,
  DiskBrowse,
  DiskCleanup,
  EnvironmentInput,
  Group,
  GroupInput,
  Host,
  HostImportResult,
  HostInput,
  HostTestResult,
  HostFixJob,
  HostInspect,
  HostMetrics,
  InspectSection,
  InstallAnsibleResult,
  PlaybookEnvironment,
  PlaybookFile,
  PlaybookMeta,
  ProvisionRequest,
  RecipeMeta,
  RunOutputEvent,
  RunRequest,
  RunSummary,
  ServiceAction,
  ServiceActionResult,
  SettingsInput,
  SettingsView,
  SshConfigHost,
  SshKeyFile,
  TerminalDataEvent,
  TerminalExitEvent,
  TerminalSession,
  TerminalSize,
  ThemePreference,
  TunnelInfo,
  UpdateStatus,
  Workflow,
  WorkflowInput,
  WorkflowRunRequest,
  WorkflowSummary
} from './types'

/** Satu-satunya sumber nama channel IPC. Jangan menulis string channel di tempat lain. */
export const IpcChannels = {
  inventory: {
    listHosts: 'inventory:list-hosts',
    saveHost: 'inventory:save-host',
    testHost: 'inventory:test-host',
    deleteHost: 'inventory:delete-host',
    setHostDisabled: 'inventory:set-host-disabled',
    importHosts: 'inventory:import-hosts',
    listGroups: 'inventory:list-groups',
    saveGroup: 'inventory:save-group',
    deleteGroup: 'inventory:delete-group',
    exportIni: 'inventory:export-ini'
  },
  playbooks: {
    list: 'playbooks:list',
    read: 'playbooks:read',
    save: 'playbooks:save',
    remove: 'playbooks:remove',
    openFolder: 'playbooks:open-folder',
    environments: 'playbooks:environments',
    saveEnvironment: 'playbooks:save-environment',
    removeEnvironment: 'playbooks:remove-environment'
  },
  runs: {
    list: 'runs:list',
    start: 'runs:start',
    cancel: 'runs:cancel',
    rerun: 'runs:rerun',
    remove: 'runs:remove',
    clear: 'runs:clear',
    log: 'runs:log',
    /** Event main -> renderer. */
    output: 'runs:output',
    /** Event main -> renderer. */
    status: 'runs:status'
  },
  provisioning: {
    catalog: 'provisioning:catalog',
    preview: 'provisioning:preview',
    run: 'provisioning:run',
    saveAsPlaybook: 'provisioning:save-as-playbook'
  },
  workflows: {
    list: 'workflows:list',
    get: 'workflows:get',
    save: 'workflows:save',
    remove: 'workflows:remove',
    preview: 'workflows:preview',
    check: 'workflows:check',
    run: 'workflows:run'
  },
  database: {
    inspect: 'database:inspect',
    result: 'database:result',
    apply: 'database:apply'
  },
  ssh: {
    listKeys: 'ssh:list-keys',
    browseKey: 'ssh:browse-key',
    readConfig: 'ssh:read-config'
  },
  settings: {
    get: 'settings:get',
    save: 'settings:save',
    testConnection: 'settings:test-connection',
    installAnsible: 'settings:install-ansible',
    listWslDistros: 'settings:list-wsl-distros'
  },
  monitoring: {
    snapshot: 'monitoring:snapshot',
    stop: 'monitoring:stop',
    forgetHostKey: 'monitoring:forget-host-key',
    serviceAction: 'monitoring:service-action',
    inspect: 'monitoring:inspect',
    diskBrowse: 'monitoring:disk-browse',
    diskAnalyze: 'monitoring:disk-analyze',
    diskCleanup: 'monitoring:disk-cleanup',
    processAction: 'monitoring:process-action',
    containerAction: 'monitoring:container-action',
    fixes: 'monitoring:fixes',
    startFix: 'monitoring:start-fix',
    resumeFix: 'monitoring:resume-fix',
    dismissFix: 'monitoring:dismiss-fix',
    /** Event main -> renderer. */
    fix: 'monitoring:fix'
  },
  commands: {
    run: 'commands:run'
  },
  ai: {
    chat: 'ai:chat',
    cancel: 'ai:cancel',
    approve: 'ai:approve',
    test: 'ai:test',
    models: 'ai:models',
    historyList: 'ai:history-list',
    historyGet: 'ai:history-get',
    historySave: 'ai:history-save',
    historyRemove: 'ai:history-remove',
    skillsList: 'ai:skills-list',
    skillsGet: 'ai:skills-get',
    skillsSave: 'ai:skills-save',
    skillsRemove: 'ai:skills-remove',
    memoryList: 'ai:memory-list',
    memorySave: 'ai:memory-save',
    memoryRemove: 'ai:memory-remove',
    memoryForgetFacts: 'ai:memory-forget-facts',
    actionsList: 'ai:actions-list',
    actionsClear: 'ai:actions-clear',
    /** Event main -> renderer. */
    event: 'ai:event'
  },
  documents: {
    create: 'documents:create',
    exists: 'documents:exists',
    open: 'documents:open',
    reveal: 'documents:reveal',
    saveAs: 'documents:save-as',
    share: 'documents:share',
    remove: 'documents:remove',
    /** Renderer -> main (send, bukan invoke): mulai seret file ke aplikasi lain. */
    startDrag: 'documents:start-drag',
    /** Event main -> renderer: dokumen dihapus (manual atau otomatis). */
    removed: 'documents:removed'
  },
  files: {
    list: 'files:list',
    mkdir: 'files:mkdir',
    rename: 'files:rename',
    remove: 'files:remove',
    readText: 'files:read-text',
    writeText: 'files:write-text',
    upload: 'files:upload',
    download: 'files:download',
    transfers: 'files:transfers',
    cancel: 'files:cancel',
    retry: 'files:retry',
    clearFinished: 'files:clear-finished',
    pickUpload: 'files:pick-upload',
    pickFolder: 'files:pick-folder',
    defaultDownloadDir: 'files:default-download-dir',
    reveal: 'files:reveal',
    openLocal: 'files:open-local',
    reset: 'files:reset',
    /** Event main -> renderer: keadaan terbaru satu transfer. */
    transfer: 'files:transfer',
    /** Event main -> renderer: transfer yang sudah selesai dibersihkan dari daftar. */
    transfersCleared: 'files:transfers-cleared'
  },
  terminal: {
    open: 'terminal:open',
    list: 'terminal:list',
    write: 'terminal:write',
    resize: 'terminal:resize',
    close: 'terminal:close',
    becomeRoot: 'terminal:become-root',
    openTunnel: 'terminal:open-tunnel',
    listTunnels: 'terminal:list-tunnels',
    closeTunnel: 'terminal:close-tunnel',
    readClipboard: 'terminal:read-clipboard',
    writeClipboard: 'terminal:write-clipboard',
    /** Event main -> renderer. */
    data: 'terminal:data',
    /** Event main -> renderer. */
    exit: 'terminal:exit',
    /** Event main -> renderer: id tunnel yang tertutup. */
    tunnelClosed: 'terminal:tunnel-closed'
  },
  clone: {
    scan: 'clone:scan',
    checkTarget: 'clone:check-target',
    start: 'clone:start',
    cancel: 'clone:cancel',
    current: 'clone:current',
    agents: 'clone:agents',
    plan: 'clone:plan',
    cancelPlan: 'clone:cancel-plan',
    approve: 'clone:approve',
    repairAccess: 'clone:repair-access',
    retryStep: 'clone:retry-step',
    /** Event main -> renderer: progres clone. */
    progress: 'clone:progress',
    /** Event main -> renderer: potongan analisis AI saat menyusun rencana. */
    planText: 'clone:plan-text'
  },
  cloudflare: {
    status: 'cloudflare:status',
    connect: 'cloudflare:connect',
    disconnect: 'cloudflare:disconnect',
    selectAccount: 'cloudflare:select-account',
    zones: 'cloudflare:zones',
    tunnels: 'cloudflare:tunnels',
    createTunnel: 'cloudflare:create-tunnel',
    deleteTunnel: 'cloudflare:delete-tunnel',
    routes: 'cloudflare:routes',
    addRoute: 'cloudflare:add-route',
    removeRoute: 'cloudflare:remove-route',
    install: 'cloudflare:install',
    zone: 'cloudflare:zone',
    listDns: 'cloudflare:list-dns',
    tunnelInsight: 'cloudflare:tunnel-insight',
    saveDns: 'cloudflare:save-dns',
    deleteDns: 'cloudflare:delete-dns',
    zoneSettings: 'cloudflare:zone-settings',
    setZoneSetting: 'cloudflare:set-zone-setting',
    purgeCache: 'cloudflare:purge-cache'
  },
  app: {
    /** Event main -> renderer: error tak terduga di main process. */
    error: 'app:error',
    setTheme: 'app:setTheme',
    setLocale: 'app:setLocale',
    updateStatus: 'app:update-status',
    checkUpdate: 'app:check-update',
    downloadUpdate: 'app:download-update',
    installUpdate: 'app:install-update',
    /** Event main -> renderer: status update berubah. */
    updateChanged: 'app:update-changed',
    alertsList: 'app:alerts-list',
    alertsCheck: 'app:alerts-check',
    /** Event main -> renderer: masalah server baru dari pemantauan latar. */
    alert: 'app:alert',
    /** Event main -> renderer: daftar masalah aktif berubah. */
    alertsChanged: 'app:alerts-changed',
    /** Event main -> renderer: notifikasi diklik, buka diagnosa AI untuk masalah ini. */
    alertOpen: 'app:alert-open',
    configExport: 'app:config-export',
    configPreview: 'app:config-preview',
    configImport: 'app:config-import',
    telegramTest: 'app:telegram-test',
    telegramChats: 'app:telegram-chats',
    /** Renderer -> main: catat error tampilan ke logs/main.log. */
    logError: 'app:log-error'
  }
} as const

/** Bentuk balasan setiap handler IPC. Preload membuka bungkus ini dan melempar Error bila gagal. */
export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: string }

export type Unsubscribe = () => void

/** Kontrak API yang diekspos preload ke renderer sebagai `window.api`. */
export interface SeasibleApi {
  inventory: {
    listHosts(): Promise<Host[]>
    saveHost(input: HostInput): Promise<Host>
    /** Coba login SSH dengan isian form host (belum disimpan). */
    testHost(input: HostInput): Promise<HostTestResult>
    deleteHost(id: string): Promise<void>
    /** Aktifkan atau nonaktifkan host tanpa mengubah data lainnya. */
    setHostDisabled(id: string, disabled: boolean): Promise<Host>
    /** Tambah banyak host sekaligus. Nama yang sudah ada dilewati. */
    importHosts(inputs: HostInput[]): Promise<HostImportResult>
    listGroups(): Promise<Group[]>
    saveGroup(input: GroupInput): Promise<Group>
    deleteGroup(id: string): Promise<void>
    exportIni(): Promise<string>
  }
  playbooks: {
    list(): Promise<PlaybookMeta[]>
    read(name: string): Promise<PlaybookFile>
    save(file: PlaybookFile, originalName?: string): Promise<PlaybookMeta>
    remove(name: string): Promise<void>
    openFolder(): Promise<void>
    /** Environment beserta variabelnya. Nilai rahasia tidak pernah ikut. */
    environments(): Promise<PlaybookEnvironment[]>
    saveEnvironment(input: EnvironmentInput): Promise<PlaybookEnvironment>
    removeEnvironment(id: string): Promise<void>
  }
  runs: {
    list(): Promise<RunSummary[]>
    start(request: RunRequest): Promise<RunSummary>
    cancel(id: string): Promise<void>
    /** Jalankan ulang run lama dengan playbook dan opsi yang sama. */
    rerun(id: string): Promise<RunSummary>
    /** Hapus satu run dari riwayat beserta log-nya. */
    remove(id: string): Promise<void>
    /** Hapus semua run yang sudah selesai. Run yang masih berjalan tetap ada. */
    clear(): Promise<void>
    log(id: string): Promise<string>
    onOutput(listener: (event: RunOutputEvent) => void): Unsubscribe
    onStatus(listener: (run: RunSummary) => void): Unsubscribe
  }
  provisioning: {
    catalog(): Promise<RecipeMeta[]>
    /** Hasilkan playbook YAML dari pilihan resep tanpa menjalankannya. */
    preview(request: ProvisionRequest): Promise<string>
    run(request: ProvisionRequest): Promise<RunSummary>
    saveAsPlaybook(request: ProvisionRequest, name: string): Promise<PlaybookMeta>
  }
  workflows: {
    list(): Promise<WorkflowSummary[]>
    get(id: string): Promise<Workflow>
    save(input: WorkflowInput): Promise<Workflow>
    remove(id: string): Promise<void>
    /** Hasilkan playbook dari isi canvas tanpa menjalankannya. */
    preview(input: WorkflowInput): Promise<string>
    /** Langkah yang isiannya belum lengkap atau salah: ID node ke pesan masalahnya. */
    check(input: WorkflowInput): Promise<Record<string, string>>
    run(request: WorkflowRunRequest): Promise<RunSummary>
  }
  database: {
    /** Mulai run yang membaca user dan database di server. Hasilnya diambil dengan `result`. */
    inspect(limit: string): Promise<RunSummary>
    /** Tunggu run inspect selesai lalu kembalikan isi server per host. */
    result(runId: string): Promise<DbInspectResult>
    /** Jalankan satu operasi (buat user, hapus database, dan lain-lain). */
    apply(request: DbOperationRequest): Promise<RunSummary>
  }
  ssh: {
    /** Private key di folder .ssh milik user komputer ini. */
    listKeys(): Promise<SshKeyFile[]>
    /** Pilih file private key di mana saja (termasuk .ppk PuTTY). Batal: null. */
    browseKey(): Promise<SshKeyFile | null>
    /** Entri host dari ~/.ssh/config komputer ini. */
    readConfig(): Promise<SshConfigHost[]>
  }
  settings: {
    get(): Promise<SettingsView>
    save(input: SettingsInput): Promise<SettingsView>
    testConnection(): Promise<ConnectionTestResult>
    /** Pasang Ansible di control node lewat package manager-nya. */
    installAnsible(): Promise<InstallAnsibleResult>
    listWslDistros(): Promise<string[]>
  }
  monitoring: {
    /**
     * Ambil kondisi host langsung lewat SSH dari komputer ini (tanpa Ansible).
     * Koneksi dibiarkan terbuka di antara pemanggilan agar polling ringan.
     */
    snapshot(hostIds: string[]): Promise<HostMetrics[]>
    /** Tutup semua koneksi monitoring. */
    stop(): Promise<void>
    /** Lupakan fingerprint host yang diingat Seasible, misalnya setelah server diinstal ulang. */
    forgetHostKey(hostId: string): Promise<void>
    /** Lihat log, restart, atau abaikan (reset-failed) satu service systemd. */
    serviceAction(hostId: string, unit: string, action: ServiceAction): Promise<ServiceActionResult>
    /** Detail server per bagian (proses, service, jaringan, ...), hanya membaca. */
    inspect(hostId: string, section: InspectSection): Promise<HostInspect>
    /** Isi satu folder (subfolder dan file) beserta totalnya. */
    diskBrowse(hostId: string, path: string): Promise<DiskBrowse>
    /** File terbesar, file terhapus yang masih dibuka, dan pemakan disk umum di satu mount. */
    diskAnalyze(hostId: string, mount: string): Promise<DiskAnalysis>
    /** Pembersihan aman (journal, cache apt, Docker, snap, dan lainnya). */
    diskCleanup(hostId: string, mount: string, action: DiskCleanup): Promise<ServiceActionResult>
    /** Kirim TERM (atau KILL bila force) ke satu proses. */
    processAction(hostId: string, pid: number, force: boolean): Promise<ServiceActionResult>
    /** Log, restart, stop, atau start container Docker. */
    containerAction(
      hostId: string,
      id: string,
      action: ContainerAction
    ): Promise<ServiceActionResult>
    /** Perbaikan yang sedang atau baru selesai berjalan, satu per host. */
    fixes(): Promise<HostFixJob[]>
    /** Jalankan perbaikan keamanan sebagai root. Kemajuannya dikirim lewat `onFix`. */
    startFix(hostId: string, ids: SecurityFixId[]): Promise<HostFixJob>
    /** Ikuti lagi perbaikan yang masih berjalan di server, misalnya setelah aplikasi dibuka ulang. */
    resumeFix(hostId: string): Promise<HostFixJob>
    /** Tutup hasil perbaikan yang sudah selesai. */
    dismissFix(hostId: string): Promise<void>
    onFix(listener: (job: HostFixJob) => void): Unsubscribe
  }
  commands: {
    /** Jalankan perintah bash di host target. Hasilnya run biasa yang tampil di Runs. */
    run(request: CommandRequest): Promise<RunSummary>
  }
  ai: {
    /** Satu giliran asisten. Teks dan aksi dialirkan lewat `onEvent`; hasilnya percakapan lengkap. */
    chat(
      chatId: string,
      messages: AiMessage[],
      context?: string,
      mode?: AiApprovalMode
    ): Promise<AiMessage[]>
    cancel(chatId: string): Promise<void>
    /** Jawab permintaan izin menjalankan perintah. */
    /** `autoAfter`: izinkan dan pakai mode Otomatis untuk sisa giliran ini. */
    approve(approvalId: string, allowed: boolean, autoAfter?: boolean): Promise<void>
    /** Cek alamat API AI dan ambil daftar model. */
    test(): Promise<AiTestResult>
    /** Model yang bisa dipilih untuk provider aktif. */
    models(): Promise<AiModelList>
    /** Riwayat percakapan, terbaru dulu. */
    historyList(): Promise<AiChatSummary[]>
    historyGet(id: string): Promise<AiChatRecord | null>
    historySave(record: AiChatRecord): Promise<void>
    historyRemove(id: string): Promise<void>
    /** Pustaka skill asisten (runbook sysadmin/devops), bawaan dan custom. */
    skillsList(): Promise<AiSkillSummary[]>
    skillsGet(name: string): Promise<AiSkill | null>
    skillsSave(skill: AiSkillInput): Promise<AiSkillSummary>
    skillsRemove(name: string): Promise<void>
    /** Memori asisten: catatan lintas percakapan dan hasil pengenalan server tersimpan. */
    memoryList(): Promise<AiMemoryState>
    memorySave(note: AiMemoryNoteInput): Promise<AiMemoryNote>
    memoryRemove(id: string): Promise<void>
    /** Buang hasil pengenalan server tersimpan, supaya AI memindai ulang. */
    memoryForgetFacts(host: string): Promise<void>
    /** Riwayat aksi AI yang mengubah sesuatu, terbaru dulu; bisa disaring per server. */
    actionsList(host?: string): Promise<AiActionRecord[]>
    actionsClear(): Promise<void>
    onEvent(listener: (event: AiEvent) => void): Unsubscribe
  }
  files: {
    /** Isi folder di server; `path` null: folder home. `orHome`: ke home bila tidak bisa dibuka. */
    list(hostId: string, path: string | null, orHome?: boolean): Promise<RemoteListing>
    /** Buat folder `name` di `dir`; mengembalikan path baru. */
    mkdir(hostId: string, dir: string, name: string): Promise<string>
    /** Ganti nama file/folder; mengembalikan path baru. */
    rename(hostId: string, path: string, name: string): Promise<string>
    remove(hostId: string, paths: string[]): Promise<void>
    readText(hostId: string, path: string): Promise<RemoteTextFile>
    /** Simpan teks; hasilnya `changed` (tidak disimpan) bila file diubah sejak `expectedMtime`. */
    writeText(
      hostId: string,
      path: string,
      content: string,
      expectedMtime?: number
    ): Promise<RemoteTextFile>
    upload(request: UploadRequest): Promise<FileTransfer[]>
    download(request: DownloadRequest): Promise<FileTransfer[]>
    transfers(): Promise<FileTransfer[]>
    cancel(id: string): Promise<void>
    /** Lanjutkan transfer yang gagal atau dibatalkan dari potongan terakhir. */
    retry(id: string, overwrite?: boolean): Promise<void>
    /** Bersihkan daftar, termasuk sisa potongan transfer yang tidak tuntas. */
    clearFinished(): Promise<void>
    /** Pilih file (atau folder) di komputer ini untuk diunggah; kosong bila dibatalkan. */
    pickUpload(kind: 'file' | 'folder'): Promise<string[]>
    /** Pilih folder tujuan unduhan; null bila dibatalkan. */
    pickFolder(current?: string): Promise<string | null>
    defaultDownloadDir(): Promise<string>
    /** Tampilkan file hasil unduhan di Explorer. */
    reveal(path: string): Promise<void>
    /** Buka file hasil unduhan dengan aplikasi bawaan Windows. */
    openLocal(path: string): Promise<void>
    /** Deteksi ulang akses root host, misalnya setelah password sudo disimpan. */
    reset(hostId: string): Promise<void>
    /** Path file yang diseret dari Explorer ke jendela aplikasi. */
    pathForFile(file: File): string
    onTransfer(listener: (transfer: FileTransfer) => void): Unsubscribe
    onTransfersCleared(listener: () => void): Unsubscribe
  }
  terminal: {
    /** Buka shell SSH interaktif ke host, langsung dari komputer ini. */
    open(hostId: string, size: TerminalSize): Promise<TerminalSession>
    list(): Promise<TerminalSession[]>
    write(id: string, data: string): Promise<void>
    resize(id: string, size: TerminalSize): Promise<void>
    close(id: string): Promise<void>
    /** Jalankan `sudo -i` atau `su -`; password tersimpan diisi otomatis saat diminta. */
    becomeRoot(id: string): Promise<'sent' | 'already-root'>
    /** Teruskan port di server ke port lokal, misalnya untuk membuka panel web wg-easy. */
    openTunnel(hostId: string, remotePort: number): Promise<TunnelInfo>
    listTunnels(): Promise<TunnelInfo[]>
    closeTunnel(id: string): Promise<void>
    onData(listener: (event: TerminalDataEvent) => void): Unsubscribe
    onExit(listener: (event: TerminalExitEvent) => void): Unsubscribe
    onTunnelClosed(listener: (id: string) => void): Unsubscribe
    /** Clipboard sistem untuk salin/tempel di terminal (Ctrl+Shift+C/V, klik kanan). */
    readClipboard(): Promise<string>
    writeClipboard(text: string): Promise<void>
  }
  clone: {
    /** Pindai server lama (hanya membaca). */
    scan(hostId: string): Promise<CloneScan>
    /** Periksa server baru: OS, ruang disk, dan data yang sudah ada. */
    checkTarget(hostId: string): Promise<CloneTarget>
    start(request: CloneRequest): Promise<CloneJob>
    cancel(): Promise<void>
    /** Clone yang sedang atau terakhir berjalan. */
    current(): Promise<CloneJob | null>
    /** Claude Code dan Codex: siap dipakai atau belum. */
    agents(): Promise<CloneAgentStatus[]>
    /** AI membaca kedua server lalu menyusun rencana clone. */
    plan(request: ClonePlanRequest): Promise<ClonePlan>
    cancelPlan(): Promise<void>
    /** Setujui atau tolak perbaikan yang diusulkan AI saat clone berjalan. */
    approve(approvalId: string, allowed: boolean): Promise<void>
    /** Ulangi satu langkah (dan langkah sesudahnya yang terlewati). */
    retryStep(stepId: string): Promise<CloneJob>
    /** Pulihkan akses root user login server baru (sudoers tertimpa clone versi lama). */
    repairAccess(sourceId: string, targetId: string): Promise<{ message: string; log: string }>
    onProgress(listener: (job: CloneJob) => void): Unsubscribe
    onPlanText(listener: (event: { text: string }) => void): Unsubscribe
  }
  cloudflare: {
    status(): Promise<CloudflareStatus>
    /** Simpan API token (terenkripsi) setelah dicek ke Cloudflare. */
    connect(token: string): Promise<CloudflareStatus>
    disconnect(): Promise<CloudflareStatus>
    selectAccount(accountId: string): Promise<CloudflareStatus>
    zones(): Promise<CloudflareZone[]>
    tunnels(): Promise<CloudflareTunnel[]>
    createTunnel(name: string): Promise<CloudflareTunnel>
    /** Hapus tunnel beserta record DNS yang mengarah ke tunnel itu. */
    deleteTunnel(tunnelId: string): Promise<void>
    routes(tunnelId: string): Promise<CloudflareRoute[]>
    /** Tambah atau ubah rute, sekaligus buat record DNS CNAME ke tunnel. */
    addRoute(input: CloudflareRouteInput): Promise<CloudflareRouteResult>
    /** `path`: satu aturan path saja (`null` = aturan tanpa path); kosong = semua aturan hostname. */
    removeRoute(
      tunnelId: string,
      hostname: string,
      path?: string | null
    ): Promise<CloudflareRoute[]>
    /** Pasang cloudflared di server dan sambungkan ke tunnel. Hasilnya run biasa. */
    install(request: CloudflareInstallRequest): Promise<RunSummary>
    zone(zoneId: string): Promise<CloudflareZone>
    listDns(zoneId: string): Promise<CloudflareDnsRecord[]>
    tunnelInsight(): Promise<CloudflareTunnelInsight>
    /** Buat record baru (tanpa id) atau ubah record yang ada. */
    saveDns(input: CloudflareDnsInput): Promise<CloudflareDnsRecord>
    deleteDns(zoneId: string, recordId: string): Promise<void>
    /** SSL dan Always Use HTTPS; null bila token tidak punya izin Zone Settings. */
    zoneSettings(zoneId: string): Promise<CloudflareZoneSettings>
    setZoneSetting(
      zoneId: string,
      key: CloudflareZoneSettingKey,
      value: string | boolean
    ): Promise<CloudflareZoneSettings>
    /** Kosongkan seluruh cache Cloudflare untuk domain ini. */
    purgeCache(zoneId: string): Promise<void>
  }
  /** Dokumen Markdown/PDF buatan asisten, sementara di komputer ini. */
  documents: {
    /** Jadikan teks Markdown (mis. jawaban asisten) file sementara yang bisa dibagikan. */
    create(input: { title: string; content: string; format: AiDocumentFormat }): Promise<AiDocument>
    /** File masih ada (belum dihapus otomatis). */
    exists(id: string): Promise<boolean>
    open(id: string): Promise<void>
    /** Tampilkan file di File Explorer. */
    reveal(id: string): Promise<void>
    /** Simpan salinan permanen. `null` bila dibatalkan. */
    saveAs(id: string): Promise<string | null>
    share(id: string, target: ShareTarget): Promise<ShareResult>
    remove(id: string): Promise<void>
    /** Panggil di `dragstart`: file diseret seperti dari File Explorer, mis. ke chat WhatsApp. */
    startDrag(id: string): void
    onRemoved(listener: (id: string) => void): Unsubscribe
  }
  app: {
    /** Error tak terduga di main process. Aplikasi tetap berjalan; detailnya ada di logs/main.log. */
    onError(listener: (message: string) => void): Unsubscribe
    /** Catat error tampilan (renderer) ke logs/main.log supaya bisa didiagnosa. */
    logError(detail: string): Promise<void>
    /** Samakan title bar dan latar jendela dengan tema aplikasi. */
    setTheme(theme: ThemePreference): Promise<void>
    /** Bahasa antarmuka, untuk menu tray dan notifikasi dari main process. */
    setLocale(locale: Locale): Promise<void>
    updateStatus(): Promise<UpdateStatus>
    /** Cek versi baru di GitHub Releases sekarang. */
    checkUpdate(): Promise<UpdateStatus>
    /** Pengguna setuju memperbarui: unduh versi baru. */
    downloadUpdate(): Promise<UpdateStatus>
    /** Cadangkan data, tutup aplikasi, lalu pasang update yang sudah diunduh. */
    installUpdate(): Promise<void>
    onUpdate(listener: (status: UpdateStatus) => void): Unsubscribe
    /** Masalah server yang sedang aktif menurut pemantauan latar. */
    alerts(): Promise<ServerAlert[]>
    /** Cek semua server sekarang. */
    checkAlerts(): Promise<ServerAlert[]>
    onAlert(listener: (alerts: ServerAlert[]) => void): Unsubscribe
    onAlertsChanged(listener: (alerts: ServerAlert[]) => void): Unsubscribe
    onAlertOpen(listener: (alert: ServerAlert) => void): Unsubscribe
    /** Simpan konfigurasi (tanpa rahasia) ke file pilihan pengguna. Null bila dibatalkan. */
    exportConfig(): Promise<{ path: string; summary: ConfigSummary } | null>
    /** Pilih file ekspor lalu lihat isinya sebelum diterapkan. Null bila dibatalkan. */
    previewConfig(): Promise<ConfigImportPreview | null>
    /** Cadangkan data sekarang, terapkan file ekspor, lalu buka ulang aplikasi. */
    importConfig(path: string): Promise<void>
    /**
     * Kirim pesan uji ke Telegram. Token kosong berarti memakai token yang tersimpan,
     * supaya pengguna bisa menguji sebelum atau sesudah menyimpan setelan.
     */
    testTelegram(chatId: string, token?: string): Promise<void>
    /** Chat yang baru mengirim pesan ke bot, untuk mengisi chat ID otomatis. */
    telegramChats(token?: string): Promise<TelegramChat[]>
  }
}
