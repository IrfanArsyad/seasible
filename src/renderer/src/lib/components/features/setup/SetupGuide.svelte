<script lang="ts" module>
  /** Tes control node otomatis cukup sekali per sesi aplikasi. */
  let autoTested = false
</script>

<script lang="ts">
  import { onMount } from 'svelte'
  import { slide } from 'svelte/transition'
  import { tk } from '@shared/i18n'
  import type { InstallAnsibleResult } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { dialogs } from '../../../stores/dialogs.svelte'
  import { inventory } from '../../../stores/inventory.svelte'
  import { monitoring } from '../../../stores/monitoring.svelte'
  import { playbooks } from '../../../stores/playbooks.svelte'
  import { router } from '../../../stores/router.svelte'
  import { emptyRunRequest, runs } from '../../../stores/runs.svelte'
  import { settings } from '../../../stores/settings.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { attempt } from '../../../utils/action'
  import { hostFix, needsSudoPassword, sudoFix } from '../../../utils/fixes'
  import { Alert, Button, Icon, Select, Spinner } from '../../ui'

  /**
   * Panduan langkah awal di Dashboard: menunjukkan langkah berikutnya beserta tombol yang
   * langsung mengerjakannya. Hilang sendiri setelah semua langkah selesai.
   */
  type StepId = 'hosts' | 'unlock' | 'reach' | 'sudo' | 'control' | 'ansible' | 'run'

  const STEPS: { id: StepId; title: string }[] = [
    { id: 'hosts', title: tk('Tambahkan server') },
    { id: 'unlock', title: tk('Buka private key') },
    { id: 'reach', title: tk('Hubungi server') },
    { id: 'sudo', title: tk('Siapkan akses root') },
    { id: 'control', title: tk('Pilih control node') },
    { id: 'ansible', title: tk('Pastikan Ansible terpasang') },
    { id: 'run', title: tk('Jalankan playbook pertama') }
  ]
  const DISMISS_KEY = 'seasible.setup.dismissed'
  const PING = 'ping.yml'

  let dismissed = $state(localStorage.getItem(DISMISS_KEY) === '1')
  /** Langkah yang dibuka pengguna. `null` mengikuti langkah berikutnya, `none` semua tertutup. */
  let opened = $state<StepId | 'none' | null>(null)
  let chosenHostId = $state('')
  let busy = $state(false)
  let install = $state<InstallAnsibleResult | null>(null)

  const hosts = $derived(inventory.activeHosts)
  const locked = $derived(hosts.filter((h) => h.keyLocked))
  const states = $derived(hosts.map((host) => ({ host, metrics: monitoring.metrics.get(host.id) })))
  const onlineHosts = $derived(states.filter((s) => s.metrics?.status === 'online'))
  const checking = $derived(states.some((s) => !s.metrics))
  const failing = $derived(states.find((s) => s.metrics && s.metrics.status !== 'online'))
  const failingFix = $derived(failing ? hostFix(failing.host, failing.metrics) : null)
  /** Host online yang sudo-nya meminta password yang belum disimpan. */
  const sudoMissing = $derived(
    onlineHosts.filter((s) => needsSudoPassword(s.host, s.metrics)).map((s) => s.host)
  )
  /** Host online yang bukan root, tidak punya sudo, dan belum diatur memakai su ke root. */
  const noSudo = $derived(
    onlineHosts
      .filter((s) => s.metrics?.sudo === 'none' && s.host.becomeMethod !== 'su')
      .map((s) => s.host)
  )

  const ssh = $derived(settings.current?.ssh)
  const controlHost = $derived(
    ssh ? hosts.find((h) => h.address === ssh.host && h.port === ssh.port) : undefined
  )
  const hasSuccess = $derived(runs.items.some((r) => r.status === 'success'))

  const done = $derived<Record<StepId, boolean>>({
    hosts: hosts.length > 0,
    unlock: hosts.length > 0 && locked.length === 0,
    reach: onlineHosts.length > 0,
    sudo: onlineHosts.length > 0 && sudoMissing.length === 0 && noSudo.length === 0,
    control: Boolean(settings.current) && !settings.needsSetup && !settings.controlKeyLocked,
    ansible: Boolean(settings.lastTest?.ok) || hasSuccess,
    run: hasSuccess
  })

  const completed = $derived(STEPS.filter((s) => done[s.id]).length)
  const next = $derived(STEPS.find((s) => !done[s.id])?.id ?? null)
  const expanded = $derived(opened === 'none' ? null : (opened ?? next))
  const visible = $derived(Boolean(settings.current) && !dismissed && next !== null)

  /** Host yang disarankan jadi control node: yang sudah online, lalu yang tidak terkunci. */
  const suggestedHost = $derived(
    onlineHosts[0]?.host ?? hosts.find((h) => !h.keyLocked) ?? hosts[0]
  )
  const selectedHost = $derived(hosts.find((h) => h.id === chosenHostId) ?? suggestedHost)
  const hostOptions = $derived(
    hosts.map((h) => ({
      value: h.id,
      label: h.name,
      description: `${h.user || 'root'}@${h.address}:${h.port}`
    }))
  )
  const hasPing = $derived(playbooks.items.some((p) => p.name === PING))

  onMount(() => monitoring.subscribe(() => inventory.activeHosts.map((h) => h.id)))

  // Setelah control node diatur, cek Ansible sekali tanpa harus diklik.
  $effect(() => {
    if (!visible || !done.control || done.ansible || autoTested) return
    if (settings.lastTest || settings.testing) return
    autoTested = true
    void settings.testConnection().catch(() => undefined)
  })

  const keyName = (path: string): string => path.split(/[\\/]/).pop() ?? path

  function summary(id: StepId): string {
    switch (id) {
      case 'hosts':
        return done.hosts ? t('{n} host di inventory', { n: hosts.length }) : t('Belum ada server')
      case 'unlock':
        if (!hosts.length) return t('Setelah server ditambahkan')
        return locked.length
          ? t('{n} host menunggu passphrase', { n: locked.length })
          : t('Semua private key bisa dipakai')
      case 'reach':
        if (!hosts.length) return t('Setelah server ditambahkan')
        if (checking && !onlineHosts.length) return t('Menghubungi…')
        return t('{online} dari {total} host online', {
          online: onlineHosts.length,
          total: hosts.length
        })
      case 'sudo':
        if (!onlineHosts.length) return t('Setelah server terhubung')
        if (sudoMissing.length) {
          return t('{n} host butuh password sudo', { n: sudoMissing.length })
        }
        if (noSudo.length) return t('{n} host tanpa sudo', { n: noSudo.length })
        return t('Semua host online bisa menjadi root')
      case 'control':
        if (done.control && settings.current?.executor === 'direct')
          return t('Langsung dari komputer ini ke tiap server')
        if (done.control && settings.current?.executor === 'wsl')
          return `${t('WSL di komputer ini')}${settings.current.wsl.distro ? ` · ${settings.current.wsl.distro}` : ''}`
        if (done.control && ssh)
          return `${controlHost?.name ?? ssh.host} · ${ssh.username}@${ssh.host}`
        return settings.controlKeyLocked
          ? t('Key control node menunggu passphrase')
          : t('Belum dipilih')
      case 'ansible':
        if (done.ansible) {
          return settings.lastTest?.ansibleVersion ?? t('Siap menjalankan playbook')
        }
        if (settings.testing) return t('Mengecek…')
        return settings.lastTest ? t('Belum lolos tes') : t('Belum dicek')
      case 'run':
        return done.run ? t('Sudah ada run yang sukses') : t('Belum ada run yang sukses')
    }
  }

  function toggle(id: StepId): void {
    opened = expanded === id ? 'none' : id
  }

  function dismiss(): void {
    dismissed = true
    localStorage.setItem(DISMISS_KEY, '1')
  }

  async function useAsControlNode(): Promise<void> {
    const host = selectedHost
    if (!host) return
    busy = true
    install = null
    const saved = await attempt(
      () => settings.useHostAsControlNode(host),
      t('{name} dipakai sebagai control node.', { name: host.name })
    )
    if (saved && !saved.keyLocked) await attempt(() => settings.testConnection())
    busy = false
    opened = null
  }

  async function installAnsible(): Promise<void> {
    install = null
    const outcome = await attempt(() => settings.installAnsible())
    if (!outcome) return
    install = outcome
    if (outcome.ok) toast.success(outcome.message)
  }

  async function runPing(): Promise<void> {
    const run = await attempt(() => runs.start({ ...emptyRunRequest(), playbook: PING }))
    if (run) router.go('runs')
  }
</script>

{#snippet note(text: string)}
  <p class="text-[13px] leading-relaxed text-zinc-400">{text}</p>
{/snippet}

{#snippet problem(title: string, message: string)}
  <Alert tone="danger" {title}>
    <p class="break-words">{message}</p>
  </Alert>
{/snippet}

{#snippet waiting(text: string)}
  <p class="flex items-center gap-2 text-[13px] text-zinc-400"><Spinner size={13} />{text}</p>
{/snippet}

{#snippet body(id: StepId)}
  {#if id === 'hosts'}
    {@render note(
      t(
        'Seasible membaca ~/.ssh/config di komputer ini, jadi server yang biasa Anda buka lewat ssh bisa diimport sekaligus beserta key-nya.'
      )
    )}
    <div class="flex flex-wrap gap-2">
      <Button variant="primary" icon="download" onclick={() => dialogs.importSshConfig()}>
        {t('Import SSH config')}
      </Button>
      <Button icon="plus" onclick={() => dialogs.newHost()}>{t('Tambah manual')}</Button>
    </div>
  {:else if id === 'unlock'}
    {#if !hosts.length}
      {@render note(t('Tambahkan server dulu di langkah 1.'))}
    {:else if locked.length}
      {@const first = locked[0]}
      {@render note(
        t(
          'Key {key} dikunci passphrase, jadi Seasible belum bisa login ke {hosts}. Isi sekali: passphrase disimpan terenkripsi oleh sistem operasi, tidak pernah ditampilkan lagi, dan otomatis dipakai host lain dengan key yang sama.',
          {
            key: keyName(first.privateKeyPath || first.defaultKeyPath || ''),
            hosts: locked.map((h) => h.name).join(', ')
          }
        )
      )}
      <div>
        <Button variant="primary" icon="lock" onclick={() => dialogs.editHost(first, 'passphrase')}>
          {t('Isi passphrase {name}', { name: first.name })}
        </Button>
      </div>
    {:else}
      {@render note(t('Semua private key sudah bisa dipakai.'))}
    {/if}
  {:else if id === 'reach'}
    {#if !hosts.length}
      {@render note(t('Tambahkan server dulu di langkah 1.'))}
    {:else if onlineHosts.length}
      {@render note(
        t('Terhubung ke {hosts}. Kondisinya bisa dipantau di halaman Monitoring.', {
          hosts: onlineHosts.map((s) => s.host.name).join(', ')
        })
      )}
    {:else if checking}
      {@render waiting(t('Menghubungi server lewat SSH…'))}
    {:else if failing?.metrics}
      {@render problem(
        t('{name} belum bisa dihubungi', { name: failing.host.name }),
        failing.metrics.error ?? ''
      )}
    {/if}
    <div class="flex flex-wrap gap-2">
      {#if failingFix && !onlineHosts.length}
        <Button variant="primary" icon={failingFix.icon} onclick={failingFix.run}>
          {failingFix.label}
        </Button>
      {/if}
      {#if hosts.length}
        <Button icon="activity" onclick={() => router.go('monitoring')}>
          {t('Buka Monitoring')}
        </Button>
      {/if}
    </div>
  {:else if id === 'sudo'}
    {#if !onlineHosts.length}
      {@render note(t('Hubungkan server dulu di langkah 3.'))}
    {:else if sudoMissing.length}
      {@const first = sudoMissing[0]}
      {@render note(
        t(
          'Paket, database, dan workflow butuh akses root. Sudo di {hosts} meminta password. Simpan sekali; dipakai Ansible saat run dan tidak pernah ditampilkan lagi.',
          { hosts: sudoMissing.map((h) => h.name).join(', ') }
        )
      )}
      <div>
        <Button variant="primary" icon="shield" onclick={sudoFix(first).run}>
          {t('Isi password sudo {name}', { name: first.name })}
        </Button>
      </div>
    {:else if noSudo.length}
      {@render problem(
        t('{hosts} tidak punya sudo', { hosts: noSudo.map((h) => h.name).join(', ') }),
        t(
          'User SSH host ini bukan root dan tidak punya sudo. Buka Edit host, pilih "su ke root", lalu isi password root.'
        )
      )}
      <div>
        <Button icon="pencil" onclick={() => dialogs.editHost(noSudo[0])}>
          {t('Edit {name}', { name: noSudo[0].name })}
        </Button>
      </div>
    {:else}
      {@render note(t('Semua host online bisa menjadi root lewat sudo atau login root.'))}
    {/if}
  {:else if id === 'control'}
    {@render note(
      t(
        'Paket, database, dan workflow dijalankan Ansible dari satu server Linux. Pilih salah satu server Anda; alamat, user, key, dan passphrase-nya dipakai otomatis.'
      )
    )}
    {#if settings.controlKeyLocked && !settings.needsSetup}
      {@render problem(
        t('Key control node masih terkunci'),
        t(
          'Pilih ulang server di bawah agar passphrase-nya ikut disalin, atau isi passphrase key di Settings.'
        )
      )}
    {/if}
    {#if hosts.length}
      <div class="flex flex-wrap items-end gap-2">
        <Select
          aria-label={t('Server untuk control node')}
          options={hostOptions}
          value={selectedHost?.id}
          onchange={(value) => (chosenHostId = value)}
          triggerClass="w-56"
        />
        <Button
          variant="primary"
          icon="terminal"
          loading={busy}
          disabled={!selectedHost || selectedHost.keyLocked}
          onclick={useAsControlNode}
        >
          {t('Jadikan control node')}
        </Button>
        <Button variant="ghost" onclick={() => router.go('settings', 'executor')}>
          {t('Atur manual')}
        </Button>
      </div>
      {#if selectedHost?.keyLocked}
        <p class="text-xs text-amber-300">
          {t('Key {name} masih terkunci. Isi passphrase-nya dulu di langkah 2.', {
            name: selectedHost.name
          })}
        </p>
      {/if}
    {:else}
      <Button icon="settings" onclick={() => router.go('settings', 'executor')}>
        {t('Atur di Settings')}
      </Button>
    {/if}
  {:else if id === 'ansible'}
    {#if !done.control}
      {@render note(t('Pilih control node dulu di langkah 5.'))}
    {:else if settings.testing}
      {@render waiting(t('Mengecek SSH dan Ansible di control node…'))}
    {:else if settings.installing}
      {@render waiting(t('Memasang Ansible. Biasanya 1 sampai 3 menit…'))}
    {:else if settings.ansibleMissing}
      {@render note(
        t(
          'Control node bisa dihubungi, tetapi Ansible belum terpasang. Seasible bisa memasangnya lewat package manager server (butuh root atau sudo tanpa password).'
        )
      )}
    {:else if settings.lastTest && !settings.lastTest.ok}
      {@render problem(t('Tes control node gagal'), settings.lastTest.message)}
    {:else if settings.lastTest?.ok}
      {@render note(t('Siap. {version}', { version: settings.lastTest.ansibleVersion ?? '' }))}
    {:else}
      {@render note(t('Seasible mengecek koneksi SSH ke control node dan versi Ansible-nya.'))}
    {/if}

    {#if install && !install.ok}
      <div class="flex flex-col gap-2" transition:slide={{ duration: 150 }}>
        {@render problem(t('Ansible gagal dipasang'), install.message)}
        {#if install.output}
          <pre
            class="max-h-40 overflow-auto rounded-md border border-border bg-black/30 p-2.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-zinc-400">{install.output}</pre>
        {/if}
      </div>
    {/if}

    {#if done.control && !settings.testing && !settings.installing}
      <div class="flex flex-wrap gap-2">
        {#if settings.ansibleMissing}
          <Button variant="primary" icon="download" onclick={installAnsible}>
            {t('Pasang Ansible')}
          </Button>
        {/if}
        <Button
          variant={settings.ansibleMissing ? 'secondary' : 'primary'}
          icon="plug"
          onclick={() => attempt(() => settings.testConnection())}
        >
          {settings.lastTest ? t('Tes lagi') : t('Tes sekarang')}
        </Button>
        {#if settings.lastTest && !settings.lastTest.ok && !settings.ansibleMissing}
          <Button variant="ghost" icon="settings" onclick={() => router.go('settings', 'executor')}>
            {t('Buka Settings')}
          </Button>
        {/if}
      </div>
    {/if}
  {:else if id === 'run'}
    {@render note(
      t(
        'Coba ping semua host dari control node. Kalau hijau, Seasible siap dipakai untuk memasang paket, mengelola database, dan menjalankan workflow.'
      )
    )}
    {#if !done.ansible}
      <p class="text-xs text-amber-300">
        {t('Selesaikan langkah 6 dulu supaya run tidak gagal.')}
      </p>
    {/if}
    <div class="flex flex-wrap gap-2">
      {#if hasPing}
        <Button variant="primary" icon="play" disabled={!done.ansible} onclick={runPing}>
          {t('Jalankan ping')}
        </Button>
      {/if}
      <Button icon="terminal" onclick={() => router.go('runs')}>{t('Buka halaman Run')}</Button>
    </div>
  {/if}
{/snippet}

{#if visible}
  <section
    class="overflow-hidden rounded-xl border border-primary-500/20 bg-card shadow-card animate-in fade-in-0 slide-in-from-top-1"
    aria-label={t('Langkah awal')}
  >
    <header class="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
      <div class="min-w-0 flex-1">
        <h2 class="text-sm font-semibold tracking-tight text-zinc-50">
          {t('Mulai pakai Seasible')}
        </h2>
        <p class="mt-0.5 text-[13px] text-zinc-500">
          {t('Ikuti langkah ini sekali. Panduan hilang sendiri setelah semuanya selesai.')}
        </p>
      </div>
      <div class="flex items-center gap-3">
        <span class="text-xs text-zinc-400 tabular-nums">
          {t('{done} dari {total} selesai', { done: completed, total: STEPS.length })}
        </span>
        <span
          class="h-1.5 w-24 overflow-hidden rounded-full bg-white/[0.06]"
          role="progressbar"
          aria-label={t('Kemajuan langkah awal')}
          aria-valuemin={0}
          aria-valuemax={STEPS.length}
          aria-valuenow={completed}
        >
          <span
            class="block h-full rounded-full bg-emerald-500 transition-[width] duration-500"
            style:width="{(completed / STEPS.length) * 100}%"
          ></span>
        </span>
        <Button
          size="icon-sm"
          variant="ghost"
          icon="x"
          tooltip={t('Sembunyikan panduan')}
          onclick={dismiss}
        />
      </div>
    </header>

    <ol class="border-t border-border">
      {#each STEPS as step, index (step.id)}
        {@const isDone = done[step.id]}
        {@const isNext = next === step.id}
        {@const isOpen = expanded === step.id}
        <li class="border-b border-border last:border-0">
          <button
            type="button"
            class="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors outline-none hover:bg-white/[0.02] focus-visible:bg-white/[0.03]"
            aria-expanded={isOpen}
            onclick={() => toggle(step.id)}
          >
            <span
              class={[
                'flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums',
                isDone
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : isNext
                    ? 'bg-primary-500/20 text-primary-200 ring-1 ring-primary-500/50'
                    : 'bg-white/[0.05] text-zinc-500'
              ]}
            >
              {#if isDone}<Icon name="check" size={12} />{:else}{index + 1}{/if}
            </span>
            <span class="min-w-0 flex-1">
              <span
                class={[
                  'block text-[13px] font-medium',
                  isDone ? 'text-zinc-400' : isNext ? 'text-zinc-50' : 'text-zinc-300'
                ]}
              >
                {t(step.title)}
              </span>
              {#if !isOpen}
                <span class="block truncate text-xs text-zinc-500">{summary(step.id)}</span>
              {/if}
            </span>
            {#if isNext && !isOpen}
              <span class="text-[11px] font-medium text-primary-300">{t('Berikutnya')}</span>
            {/if}
            <Icon
              name="chevronDown"
              size={14}
              class={[
                'shrink-0 text-zinc-500 transition-transform duration-200',
                isOpen && 'rotate-180'
              ]}
            />
          </button>
          {#if isOpen}
            <div class="flex flex-col gap-3 pr-5 pb-4 pl-14" transition:slide={{ duration: 180 }}>
              {@render body(step.id)}
            </div>
          {/if}
        </li>
      {/each}
    </ol>
  </section>
{/if}
