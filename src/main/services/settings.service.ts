import type {
  AiProvider,
  ExecutorKind,
  Settings,
  SettingsInput,
  SettingsView,
  SshAuthMethod,
  TelegramSettings
} from '@shared/types'
import { DEFAULT_CLAUDE_MODEL } from '../ai/models'
import type { SecretStore } from '../security/secret-store'
import { keyIsEncrypted } from '../ssh/key-files'
import type { JsonStore } from '../storage/json-store'
import { t } from '../app/locale'

const SECRET_KEY = 'ssh.secret'
const AI_KEY = 'ai.key'
const TELEGRAM_KEY = 'alerts.telegram'
const EXECUTORS: ExecutorKind[] = ['direct', 'ssh', 'wsl']
const AUTH_METHODS: SshAuthMethod[] = ['key', 'password', 'agent']

export const defaultSettings = (): Settings => ({
  // Paling mudah untuk pengguna baru: tidak butuh WSL maupun control node.
  executor: 'direct',
  ssh: {
    host: '',
    port: 22,
    username: '',
    authMethod: 'key',
    privateKeyPath: '~/.ssh/id_ed25519',
    workDir: '~/.seasible/runs'
  },
  wsl: { distro: '' },
  ansible: { hostKeyChecking: true },
  ai: {
    provider: 'router',
    baseUrl: 'http://localhost:20128/v1',
    model: '',
    claudeModel: DEFAULT_CLAUDE_MODEL,
    codexModel: ''
  },
  alerts: {
    enabled: true,
    intervalMinutes: 5,
    diskPercent: 90,
    memoryPercent: 95,
    telegram: { enabled: false, chatId: '', notifyRecovery: true }
  },
  background: { runInBackground: true, startAtLogin: false }
})

/** Gabungkan dengan default supaya field baru di versi berikutnya selalu terisi. */
function withDefaults(stored: Partial<Settings>): Settings {
  const d = defaultSettings()
  return {
    // Setelan yang diimpor dari Windows bisa memakai WSL, yang tidak ada di sistem lain.
    executor:
      stored.executor === 'wsl' && process.platform !== 'win32'
        ? d.executor
        : (stored.executor ?? d.executor),
    ssh: { ...d.ssh, ...stored.ssh },
    wsl: { ...d.wsl, ...stored.wsl },
    ansible: { ...d.ansible, ...stored.ansible },
    // Versi lama menyimpan model Claude kosong (default CLI): sekarang selalu ada model terpilih.
    ai: { ...d.ai, ...stored.ai, claudeModel: stored.ai?.claudeModel || d.ai.claudeModel },
    alerts: {
      ...d.alerts,
      ...stored.alerts,
      telegram: { ...d.alerts.telegram, ...stored.alerts?.telegram }
    },
    background: { ...d.background, ...stored.background }
  }
}

function normalize(input: Settings): Settings {
  const settings = withDefaults(input)
  if (!EXECUTORS.includes(settings.executor)) throw new Error(t('Mode executor tidak dikenal.'))
  if (!AUTH_METHODS.includes(settings.ssh.authMethod))
    throw new Error(t('Metode autentikasi tidak dikenal.'))

  const port = Number(settings.ssh.port) || 22
  if (port < 1 || port > 65535) throw new Error(t('Port SSH harus di antara 1 dan 65535.'))

  return {
    executor: settings.executor,
    ssh: {
      host: settings.ssh.host.trim(),
      port,
      username: settings.ssh.username.trim(),
      authMethod: settings.ssh.authMethod,
      privateKeyPath: settings.ssh.privateKeyPath.trim(),
      workDir: settings.ssh.workDir.trim() || defaultSettings().ssh.workDir
    },
    wsl: { distro: settings.wsl.distro.trim() },
    ansible: { hostKeyChecking: Boolean(settings.ansible.hostKeyChecking) },
    ai: normalizeAi(settings.ai),
    alerts: {
      enabled: Boolean(settings.alerts.enabled),
      intervalMinutes: clampNumber(settings.alerts.intervalMinutes, 1, 120, 5),
      diskPercent: clampNumber(settings.alerts.diskPercent, 50, 99, 90),
      memoryPercent: clampNumber(settings.alerts.memoryPercent, 50, 100, 95),
      telegram: normalizeTelegram(settings.alerts.telegram)
    },
    background: {
      runInBackground: Boolean(settings.background.runInBackground),
      startAtLogin: Boolean(settings.background.startAtLogin)
    }
  }
}

function normalizeTelegram(telegram: TelegramSettings): TelegramSettings {
  const chatId = String(telegram.chatId ?? '').trim()
  // Chat ID angka (boleh negatif untuk grup) atau @username channel.
  if (chatId && !/^(-?\d{1,20}|@[A-Za-z0-9_]{4,64})$/.test(chatId))
    throw new Error(t('Chat ID Telegram berupa angka (misalnya 123456789) atau @nama_channel.'))
  return {
    enabled: Boolean(telegram.enabled),
    chatId,
    notifyRecovery: Boolean(telegram.notifyRecovery)
  }
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(value))
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

const AI_PROVIDERS: AiProvider[] = ['router', 'claude', 'codex']
/** Nama model CLI dikirim sebagai argumen, jadi hanya karakter aman yang diterima. */
const CLI_MODEL = /^[\w.:\-[\]]*$/

function normalizeAi(ai: Settings['ai']): Settings['ai'] {
  const provider = AI_PROVIDERS.includes(ai.provider) ? ai.provider : 'router'
  const claudeModel = String(ai.claudeModel ?? '').trim()
  const codexModel = String(ai.codexModel ?? '').trim()
  if (!CLI_MODEL.test(claudeModel) || !CLI_MODEL.test(codexModel)) {
    throw new Error(
      t('Nama model hanya boleh berisi huruf, angka, titik, titik dua, dan tanda hubung.')
    )
  }
  const url = String(ai.baseUrl ?? '')
    .trim()
    .replace(/\/+$/, '')
  if (url && !/^https?:\/\/[^\s]+$/i.test(url)) {
    throw new Error(t('Alamat API AI harus diawali http:// atau https://'))
  }
  return {
    provider,
    baseUrl: url || defaultSettings().ai.baseUrl,
    model: String(ai.model ?? '').trim(),
    claudeModel: claudeModel || DEFAULT_CLAUDE_MODEL,
    codexModel
  }
}

/** Ambil passphrase host inventory. Disuntik supaya service ini tidak bergantung pada inventory. */
export type HostSecretReader = (hostId: string) => Promise<string | null>

export class SettingsService {
  private readonly listeners = new Set<(settings: Settings) => void>()

  constructor(
    private readonly store: JsonStore<Partial<Settings>>,
    private readonly secrets: SecretStore,
    private readonly hostSecret: HostSecretReader = async () => null
  ) {}

  /** Dipanggil setiap kali setelan disimpan. Mengembalikan fungsi untuk berhenti mendengar. */
  onChange(listener: (settings: Settings) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  async getSettings(): Promise<Settings> {
    return withDefaults(await this.store.read())
  }

  async getView(): Promise<SettingsView> {
    const settings = await this.getSettings()
    const hasSecret = await this.secrets.has(SECRET_KEY)
    return {
      ...settings,
      hasSecret,
      hasAiKey: await this.secrets.has(AI_KEY),
      keyLocked: !hasSecret && (await this.usesEncryptedKey(settings)),
      hasTelegramToken: await this.secrets.has(TELEGRAM_KEY),
      platform: process.platform
    }
  }

  private async usesEncryptedKey(settings: Settings): Promise<boolean> {
    const { authMethod, privateKeyPath } = settings.ssh
    return (
      settings.executor === 'ssh' &&
      authMethod === 'key' &&
      Boolean(privateKeyPath) &&
      (await keyIsEncrypted(privateKeyPath))
    )
  }

  async save(input: SettingsInput): Promise<SettingsView> {
    const { secret, secretFromHostId, aiKey, telegramToken, ...settings } = input
    const clean = normalize(settings)
    const copied = !secret && secretFromHostId ? await this.hostSecret(secretFromHostId) : null
    await this.store.update(() => clean)

    if (secret === null) await this.secrets.delete(SECRET_KEY)
    else if (secret || copied) await this.secrets.set(SECRET_KEY, (secret || copied)!)

    if (aiKey === null) await this.secrets.delete(AI_KEY)
    else if (aiKey) await this.secrets.set(AI_KEY, aiKey.trim())

    if (telegramToken === null) await this.secrets.delete(TELEGRAM_KEY)
    else if (telegramToken) await this.secrets.set(TELEGRAM_KEY, telegramToken.trim())

    for (const listener of this.listeners) {
      try {
        listener(clean)
      } catch {
        // Pendengar yang gagal tidak boleh menggagalkan penyimpanan setelan.
      }
    }
    return this.getView()
  }

  /** API key asisten AI. Hanya dipakai main process. */
  getAiKey(): Promise<string | null> {
    return this.secrets.get(AI_KEY)
  }

  /** Token bot Telegram. Hanya dipakai main process. */
  getTelegramToken(): Promise<string | null> {
    return this.secrets.get(TELEGRAM_KEY)
  }

  getSecret(): Promise<string | null> {
    return this.secrets.get(SECRET_KEY)
  }

  /** Pesan yang menjelaskan apa yang kurang, atau null bila executor siap dicoba. */
  async missingConfig(): Promise<string | null> {
    const settings = await this.getSettings()
    if (settings.executor !== 'ssh') return null
    if (!settings.ssh.host || !settings.ssh.username) {
      return t(
        'Control node belum diatur. Buka Settings, lalu isi host dan username control node, atau pilih salah satu host inventory sebagai control node.'
      )
    }
    if (settings.ssh.authMethod === 'key' && !settings.ssh.privateKeyPath) {
      return t('Private key untuk control node belum dipilih di Settings.')
    }
    if (!(await this.secrets.has(SECRET_KEY)) && (await this.usesEncryptedKey(settings))) {
      return t(
        'Key control node memakai passphrase. Isi passphrase key di Settings, bagian control node.'
      )
    }
    return null
  }
}
