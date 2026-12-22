<script lang="ts" module>
  import { tk } from '@shared/i18n'
  import type { IconName } from '../../ui'
  import type { Hue } from '../../../utils/hues'

  export type SettingsTab = 'general' | 'executor' | 'ai' | 'alerts' | 'backup'

  export const SETTINGS_TABS: {
    id: SettingsTab
    label: string
    caption: string
    icon: IconName
    hue: Hue
  }[] = [
    {
      id: 'general',
      label: tk('Umum'),
      caption: tk('Tema, bahasa, dan tray'),
      icon: 'monitor',
      hue: 'sky'
    },
    {
      id: 'executor',
      label: tk('Executor'),
      caption: tk('Tempat Ansible berjalan'),
      icon: 'terminal',
      hue: 'lime'
    },
    {
      id: 'ai',
      label: tk('Asisten AI'),
      caption: tk('Claude, Codex, 9router'),
      icon: 'bot',
      hue: 'violet'
    },
    {
      id: 'alerts',
      label: tk('Notifikasi'),
      caption: tk('Pantau server, Telegram'),
      icon: 'alert',
      hue: 'amber'
    },
    {
      id: 'backup',
      label: tk('Cadangan'),
      caption: tk('Ekspor dan impor'),
      icon: 'download',
      hue: 'teal'
    }
  ]
</script>

<script lang="ts">
  import { i18n, LOCALES, t, type Locale } from '../../../i18n/index.svelte'
  import { onMount, untrack } from 'svelte'
  import type {
    AiModelOption,
    AiProvider,
    ExecutorKind,
    SettingsInput,
    SettingsView,
    SshAuthMethod
  } from '@shared/types'
  import { api } from '../../../api/client'
  import { inventory } from '../../../stores/inventory.svelte'
  import { settings } from '../../../stores/settings.svelte'
  import { theme, THEME_LABELS } from '../../../stores/theme.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { attempt } from '../../../utils/action'
  import { AI_PROVIDERS, CLAUDE_MODELS, claudeModelLabel } from '../../../utils/ai-providers'
  import { HUE_TILE } from '../../../utils/hues'
  import { Button, Card, Icon, Input, SecretInput, Select, Switch, Tabs } from '../../ui'
  import SshKeyPicker from '../ssh/SshKeyPicker.svelte'
  import ConfigTransferCard from './ConfigTransferCard.svelte'
  import ConnectionTestPanel from './ConnectionTestPanel.svelte'
  import TelegramAlerts from './TelegramAlerts.svelte'

  /**
   * Satu form untuk semua tab: isian tab lain tetap terjaga saat berpindah tab, dan satu tombol
   * Simpan menyimpan semuanya.
   */
  let { initial, tab }: { initial: SettingsView; tab: SettingsTab } = $props()

  const themeTabs = $derived(
    (['system', 'light', 'dark'] as const).map((id) => ({ id, label: t(THEME_LABELS[id]) }))
  )
  const languageTabs = LOCALES.map((l) => ({ id: l.id, label: l.label }))

  let form = $state<SettingsInput>(
    untrack(() => ({
      executor: initial.executor,
      ssh: { ...initial.ssh },
      wsl: { ...initial.wsl },
      ansible: { ...initial.ansible },
      ai: { ...initial.ai },
      alerts: { ...initial.alerts, telegram: { ...initial.alerts.telegram } },
      background: { ...initial.background }
    }))
  )

  const ALERT_INTERVALS = [1, 5, 10, 15, 30, 60].map((m) => ({
    value: m,
    label: m < 60 ? `Setiap ${m} menit` : 'Setiap 1 jam'
  }))
  const DISK_LEVELS = [80, 85, 90, 95].map((p) => ({ value: p, label: `${p}% terpakai` }))
  const MEMORY_LEVELS = [85, 90, 95, 98].map((p) => ({ value: p, label: `${p}% terpakai` }))
  /** API key AI baru. Nilai tersimpan tidak pernah dikirim ke renderer. */
  let aiKey = $state('')
  let hasAiKey = $state(untrack(() => initial.hasAiKey))
  /** Token bot Telegram baru. Token tersimpan tidak pernah dikirim ke renderer. */
  let telegramToken = $state('')
  let hasTelegramToken = $state(untrack(() => initial.hasTelegramToken))

  async function clearTelegramToken(): Promise<void> {
    const saved = await attempt(
      () => settings.save({ ...form, telegramToken: null }),
      'Token bot dihapus.'
    )
    if (saved) hasTelegramToken = saved.hasTelegramToken
  }
  let aiModels = $state<string[]>([])
  let aiTesting = $state(false)
  let aiStatus = $state<{ ok: boolean; message: string; fix?: string } | null>(null)

  /** Ganti provider lalu langsung cek, supaya pengguna tahu apakah CLI-nya siap. */
  function selectProvider(provider: AiProvider): void {
    if (form.ai.provider === provider) return
    form.ai.provider = provider
    aiStatus = null
    if (provider !== 'router') void testAi()
  }

  async function copyFix(text?: string): Promise<void> {
    if (!text) return
    await navigator.clipboard.writeText(text)
    toast.success('Perintah disalin. Tempel di PowerShell atau terminal.')
  }

  const modelOptions = $derived(
    [...new Set([...(form.ai.model ? [form.ai.model] : []), ...aiModels])].map((m) => ({
      value: m,
      label: m
    }))
  )

  /** Model Claude; alias lama dari versi sebelumnya tetap muncul supaya tidak hilang. */
  const claudeOptions = $derived(
    CLAUDE_MODELS.some((m) => m.value === form.ai.claudeModel) || !form.ai.claudeModel
      ? CLAUDE_MODELS
      : [
          { value: form.ai.claudeModel, label: claudeModelLabel(form.ai.claudeModel) },
          ...CLAUDE_MODELS
        ]
  )

  /** Model yang ditawarkan Codex CLI di komputer ini (dibaca dari cache Codex). */
  let codexOptions = $state<AiModelOption[]>([])

  async function loadCodexModels(fill = true): Promise<void> {
    const list = await api.ai.models().catch(() => null)
    if (list?.provider !== 'codex') return
    codexOptions = list.models
    if (fill && !form.ai.codexModel && list.current) form.ai.codexModel = list.current
  }

  /** Simpan dulu (alamat dan key), lalu cek koneksi dan ambil daftar model. */
  async function testAi(): Promise<void> {
    aiTesting = true
    const saved = await attempt(() => settings.save({ ...form, aiKey: aiKey || undefined }))
    if (saved) {
      hasAiKey = saved.hasAiKey
      aiKey = ''
      const result = await attempt(() => api.ai.test())
      if (result) {
        aiStatus = result
        if (form.ai.provider === 'router') {
          aiModels = result.models
          if (!form.ai.model && result.models.length) form.ai.model = result.models[0]
        } else if (form.ai.provider === 'codex') {
          await loadCodexModels()
        }
      }
    }
    aiTesting = false
  }
  /** Rahasia baru. Nilai tersimpan tidak pernah dikirim ke renderer. */
  let secret = $state('')
  /** Host inventory yang dipilih sebagai control node; passphrase-nya disalin saat disimpan. */
  let fromHostId = $state('')
  let copyPassphraseFrom = $state<string | undefined>(undefined)

  const hostOptions = $derived(
    inventory.hosts.map((h) => ({
      value: h.id,
      label: h.name,
      description: `${h.user || 'root'}@${h.address}:${h.port}`
    }))
  )

  function useHost(id: string): void {
    const host = inventory.hosts.find((h) => h.id === id)
    if (!host) return
    form.ssh.host = host.address
    form.ssh.port = host.port
    form.ssh.username = host.user || 'root'
    if (host.privateKeyPath) {
      form.ssh.authMethod = 'key'
      form.ssh.privateKeyPath = host.privateKeyPath
    }
    copyPassphraseFrom = host.hasPassphrase ? host.id : undefined
    secret = ''
  }
  /** Isian terakhir yang tersimpan, untuk menandai perubahan yang belum disimpan. */
  let savedSnapshot = $state(untrack(() => JSON.stringify(form)))
  const dirty = $derived(
    JSON.stringify(form) !== savedSnapshot ||
      !!aiKey ||
      !!telegramToken ||
      !!secret ||
      !!copyPassphraseFrom
  )

  let hasSecret = $state(untrack(() => initial.hasSecret))
  let distros = $state<string[]>([])
  let saving = $state(false)

  const isWindows = untrack(() => initial.platform === 'win32')

  const executorOptions: { value: ExecutorKind; label: string; description: string }[] = [
    {
      value: 'direct',
      label: 'Langsung ke server (disarankan)',
      description: 'Tanpa WSL dan tanpa control node. Cukup aplikasi ini.'
    },
    {
      value: 'wsl',
      label: 'WSL di komputer ini',
      description: 'Ansible dijalankan dari distro WSL.'
    },
    {
      value: 'ssh',
      label: 'Control node Linux lewat SSH',
      description: 'Satu server Linux menjalankan Ansible ke server lain.'
    }
  ]

  const authOptions: { value: SshAuthMethod; label: string }[] = [
    { value: 'key', label: 'Private key' },
    { value: 'password', label: 'Password' },
    { value: 'agent', label: 'SSH agent' }
  ]

  const secretLabel = $derived(form.ssh.authMethod === 'password' ? 'Password' : 'Passphrase key')
  const distroOptions = $derived([
    { value: '', label: 'Distro default' },
    ...distros.map((d) => ({ value: d, label: d }))
  ])

  onMount(async () => {
    void attempt(() => inventory.load())
    if (form.ai.provider === 'codex') void loadCodexModels(false)
    if (isWindows) distros = (await attempt(() => settings.listWslDistros())) ?? []
  })

  async function submit(event: SubmitEvent): Promise<void> {
    event.preventDefault()
    saving = true
    const saved = await attempt(
      () =>
        settings.save({
          ...form,
          secret,
          secretFromHostId: copyPassphraseFrom,
          aiKey: aiKey || undefined,
          telegramToken: telegramToken || undefined
        }),
      'Pengaturan disimpan.'
    )
    saving = false
    if (saved) {
      savedSnapshot = JSON.stringify(form)
      hasSecret = saved.hasSecret
      hasAiKey = saved.hasAiKey
      hasTelegramToken = saved.hasTelegramToken
      aiKey = ''
      telegramToken = ''
      secret = ''
      copyPassphraseFrom = undefined
    }
  }

  async function clearSecret(): Promise<void> {
    const saved = await attempt(() => settings.save({ ...form, secret: null }), 'Rahasia dihapus.')
    if (saved) hasSecret = saved.hasSecret
  }
</script>

<form class="flex flex-col gap-5" onsubmit={submit}>
  {#if tab === 'general'}
    <Card title={t('Tampilan')} description={t('Tersimpan otomatis di komputer ini.')}>
      <div class="flex flex-col gap-4">
        <div class="flex flex-col gap-2">
          <span class="text-[13px] font-medium text-zinc-200">{t('Tema')}</span>
          <Tabs
            tabs={themeTabs}
            bind:active={() => theme.preference, (value) => theme.set(value)}
            class="w-fit"
          />
        </div>
        <div class="flex flex-col gap-2">
          <span class="text-[13px] font-medium text-zinc-200">
            {i18n.locale === 'en' ? 'Language · Bahasa' : 'Bahasa · Language'}
          </span>
          <Tabs
            tabs={languageTabs}
            bind:active={() => i18n.locale, (value: Locale) => i18n.set(value)}
            class="w-fit"
          />
          <span class="text-xs text-zinc-500">
            {t(
              'Menu, judul halaman, dan komponen umum sudah diterjemahkan. Bagian yang belum diterjemahkan tetap tampil dalam bahasa Indonesia.'
            )}
          </span>
        </div>
      </div>
    </Card>

    <Card
      title="Berjalan di latar"
      description="Supaya pemantauan server tetap jalan walau jendela Seasible ditutup."
    >
      <div class="flex flex-col gap-4">
        <Switch
          label="Tetap berjalan di tray saat jendela ditutup"
          description="Tutup jendela hanya menyembunyikan Seasible. Untuk keluar sepenuhnya, klik kanan ikon Seasible di tray lalu pilih Keluar."
          bind:checked={form.background.runInBackground}
        />
        <Switch
          label="Jalankan saat Windows menyala"
          description="Seasible langsung aktif di tray setelah login, tanpa membuka jendela."
          disabled={!form.background.runInBackground}
          bind:checked={form.background.startAtLogin}
        />
      </div>
    </Card>
  {:else if tab === 'executor'}
    <Card title="Executor" description="Tempat perintah ansible-playbook dijalankan.">
      <div class="flex flex-col gap-4">
        <Select
          label="Mode"
          options={executorOptions.filter((o) => o.value !== 'wsl' || isWindows)}
          bind:value={form.executor}
        />

        {#if form.executor === 'ssh'}
          <p class="text-xs text-zinc-500">
            Seasible terhubung ke satu server Linux yang sudah terpasang Ansible, lalu menjalankan
            playbook dari sana ke semua host di inventory.
          </p>
          {#if hostOptions.length}
            <Select
              label="Pakai host dari inventory"
              placeholder="Pilih host untuk mengisi otomatis"
              options={hostOptions}
              bind:value={fromHostId}
              onchange={useHost}
            />
            {#if copyPassphraseFrom}
              <p class="-mt-2 flex items-center gap-1.5 text-xs text-emerald-400">
                <Icon name="lock" size={12} />
                Passphrase key host ini ikut dipakai saat disimpan.
              </p>
            {/if}
          {/if}
          <div class="grid grid-cols-[2fr_1fr] gap-4">
            <Input label="Host control node" placeholder="10.0.0.5" bind:value={form.ssh.host} />
            <Input label="Port" type="number" min="1" max="65535" bind:value={form.ssh.port} />
          </div>
          <div class="grid grid-cols-2 gap-4">
            <Input label="Username" placeholder="ansible" bind:value={form.ssh.username} />
            <Select label="Autentikasi" options={authOptions} bind:value={form.ssh.authMethod} />
          </div>

          {#if form.ssh.authMethod === 'key'}
            <SshKeyPicker
              label="Private key"
              placeholder="~/.ssh/id_ed25519"
              bind:value={form.ssh.privateKeyPath}
              hint="Key di komputer ini untuk masuk ke control node. ~ berarti folder user Windows."
            />
          {/if}

          {#if form.ssh.authMethod !== 'agent'}
            <SecretInput
              label={secretLabel}
              placeholder="Kosongkan bila tidak ada"
              bind:value={secret}
              stored={hasSecret}
              onclear={clearSecret}
              hint={hasSecret
                ? 'Tersimpan terenkripsi dan tidak bisa ditampilkan lagi. Isi untuk mengganti.'
                : 'Disimpan terenkripsi oleh sistem operasi dan tidak bisa ditampilkan lagi.'}
            />
          {/if}

          <Input
            label="Folder kerja di control node"
            bind:value={form.ssh.workDir}
            hint="File run sementara diletakkan di sini dan dihapus setelah selesai."
          />
        {:else if form.executor === 'wsl'}
          <p class="text-xs text-zinc-500">
            Playbook dijalankan di distro WSL pada komputer ini. Pastikan Ansible sudah terpasang di
            distro tersebut.
          </p>
          <Select label="Distro" options={distroOptions} bind:value={form.wsl.distro} />
        {:else}
          <p class="text-xs text-zinc-500">
            Seasible terhubung lewat SSH dari komputer ini ke tiap server memakai key di Inventory,
            lalu menjalankan playbook di server itu sendiri. Ansible dipasang otomatis di server
            saat run pertama (sekali saja). Tidak perlu memasang WSL atau menyiapkan control node.
          </p>
        {/if}
      </div>
    </Card>

    <Card title="Ansible">
      <Switch
        label="Host key checking"
        description="Tolak koneksi ke server yang fingerprint SSH-nya belum dikenal. Matikan hanya untuk lab atau testing."
        bind:checked={form.ansible.hostKeyChecking}
      />
    </Card>

    <ConnectionTestPanel />
  {:else if tab === 'ai'}
    <Card
      title="Asisten AI"
      description="Pilih otak asisten. Asisten bisa membaca kondisi server dan log; perintah ke server selalu menunggu izin Anda."
    >
      <div class="flex flex-col gap-4">
        <div class="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Provider AI">
          {#each AI_PROVIDERS as provider (provider.id)}
            {@const active = form.ai.provider === provider.id}
            <button
              type="button"
              role="radio"
              aria-checked={active}
              onclick={() => selectProvider(provider.id)}
              class={[
                'relative flex flex-col items-start gap-2.5 rounded-lg border p-3 text-left transition-colors',
                active
                  ? 'border-primary-500/60 bg-primary-500/8 ring-1 ring-primary-500/30'
                  : 'border-input bg-field hover:border-white/20 hover:bg-muted'
              ]}
            >
              <span
                class={[
                  'grid size-9 shrink-0 place-items-center rounded-lg',
                  HUE_TILE[provider.hue]
                ]}
              >
                <Icon name={provider.icon} class="size-4" />
              </span>
              <span class="min-w-0">
                <span class="block text-sm font-medium text-zinc-100">{provider.label}</span>
                <span class="block text-xs leading-snug text-zinc-500">{provider.caption}</span>
              </span>
              {#if active}
                <Icon name="check" class="absolute top-3 right-3 size-4 text-primary-400" />
              {/if}
            </button>
          {/each}
        </div>

        {#if form.ai.provider === 'claude'}
          <p class="text-xs leading-relaxed text-zinc-400">
            Memakai Claude Code yang sudah login di komputer ini, jadi tidak lewat API dan tidak
            perlu API key: kuotanya ikut langganan Claude Anda. Tool bawaan Claude Code dimatikan;
            Claude hanya memakai tools Seasible.
          </p>
          <div class="flex items-end gap-2">
            <Select
              label="Model"
              options={claudeOptions}
              bind:value={form.ai.claudeModel}
              class="flex-1"
            />
            <Button icon="plug" loading={aiTesting} onclick={testAi}>Cek Claude Code</Button>
          </div>
        {:else if form.ai.provider === 'codex'}
          <p class="text-xs leading-relaxed text-zinc-400">
            Memakai Codex CLI yang login dengan akun ChatGPT (Plus/Pro/Team), tanpa API key. Codex
            berjalan di folder kosong dengan sandbox baca-saja.
          </p>
          <div class="flex items-end gap-2">
            {#if codexOptions.length}
              <Select
                label="Model"
                options={codexOptions.some((m) => m.value === form.ai.codexModel) ||
                !form.ai.codexModel
                  ? codexOptions
                  : [{ value: form.ai.codexModel, label: form.ai.codexModel }, ...codexOptions]}
                bind:value={form.ai.codexModel}
                class="flex-1"
              />
            {:else}
              <Input
                label="Model"
                placeholder="Misalnya gpt-6.3-astra"
                mono
                bind:value={form.ai.codexModel}
                class="flex-1"
              />
            {/if}
            <Button icon="plug" loading={aiTesting} onclick={testAi}>Cek Codex</Button>
          </div>
        {:else}
          <Input
            label="Alamat API"
            placeholder="http://localhost:20128/v1"
            mono
            bind:value={form.ai.baseUrl}
            hint="9router: http://localhost:20128/v1. Bisa juga OpenAI, OpenRouter, atau Ollama (http://localhost:11434/v1)."
          />
          <SecretInput
            label="API key"
            placeholder="Kosongkan bila tidak perlu"
            bind:value={aiKey}
            stored={hasAiKey}
            onclear={async () => {
              const saved = await attempt(
                () => settings.save({ ...form, aiKey: null }),
                'API key dihapus.'
              )
              if (saved) hasAiKey = saved.hasAiKey
            }}
            hint="Untuk 9router: buat API key di dashboard 9router. Disimpan terenkripsi."
          />
          <div class="flex items-end gap-2">
            {#if modelOptions.length}
              <Select
                label="Model"
                options={modelOptions}
                bind:value={form.ai.model}
                class="flex-1"
              />
            {:else}
              <Input
                label="Model"
                placeholder="Klik Tes koneksi untuk memilih"
                mono
                bind:value={form.ai.model}
                class="flex-1"
              />
            {/if}
            <Button icon="plug" loading={aiTesting} onclick={testAi}>Tes koneksi</Button>
          </div>
        {/if}

        {#if aiStatus}
          <div
            class={[
              'flex flex-col gap-2 rounded-lg border px-3 py-2.5 text-xs',
              aiStatus.ok
                ? 'border-emerald-500/25 bg-emerald-500/8 text-emerald-400'
                : 'border-red-500/25 bg-red-500/8 text-red-400'
            ]}
          >
            <p class="flex items-start gap-2">
              <Icon name={aiStatus.ok ? 'check' : 'alert'} class="mt-px size-3.5 shrink-0" />
              {aiStatus.message}
            </p>
            {#if aiStatus.fix}
              <div class="flex items-center gap-2">
                <code
                  class="min-w-0 flex-1 truncate rounded-md bg-black/30 px-2 py-1.5 font-mono text-[11px] text-zinc-200"
                >
                  {aiStatus.fix}
                </code>
                <Button
                  size="sm"
                  variant="secondary"
                  icon="copy"
                  onclick={() => copyFix(aiStatus?.fix)}
                >
                  Salin
                </Button>
              </div>
            {/if}
          </div>
        {/if}
      </div>
    </Card>
  {:else if tab === 'alerts'}
    <Card
      title="Notifikasi server"
      description="Seasible mengecek semua server di latar, juga saat halaman Monitoring tidak dibuka, lalu memberi tahu masalah baru. Klik notifikasinya untuk langsung didiagnosa asisten AI."
    >
      <div class="flex flex-col gap-4">
        <Switch
          label="Pantau server di latar"
          description="Beri tahu saat server tidak bisa dihubungi, disk atau RAM hampir penuh, atau ada service yang gagal."
          bind:checked={form.alerts.enabled}
        />
        {#if form.alerts.enabled}
          <div class="grid gap-3 sm:grid-cols-3">
            <Select
              label="Cek"
              options={ALERT_INTERVALS}
              bind:value={form.alerts.intervalMinutes}
            />
            <Select label="Disk" options={DISK_LEVELS} bind:value={form.alerts.diskPercent} />
            <Select label="RAM" options={MEMORY_LEVELS} bind:value={form.alerts.memoryPercent} />
          </div>
          <TelegramAlerts
            bind:telegram={form.alerts.telegram}
            bind:token={telegramToken}
            hasToken={hasTelegramToken}
            onclearToken={clearTelegramToken}
          />
        {/if}
      </div>
    </Card>
  {:else}
    <ConfigTransferCard />
  {/if}

  {#if tab !== 'backup'}
    <div
      class="sticky bottom-0 z-10 -mx-1 flex items-center justify-end gap-3 rounded-lg bg-background/85 px-1 py-3 backdrop-blur"
    >
      {#if dirty}
        <span class="flex items-center gap-1.5 text-xs text-amber-400">
          <span class="size-1.5 rounded-full bg-amber-400"></span>
          Ada perubahan yang belum disimpan
        </span>
      {/if}
      <Button variant="primary" type="submit" icon="save" loading={saving}>
        Simpan pengaturan
      </Button>
    </div>
  {/if}
</form>
