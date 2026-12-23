<script lang="ts">
  import { tk } from '@shared/i18n'
  import { t } from '../lib/i18n/index.svelte'
  import { DB_ENGINE_LABEL } from '@shared/clone-db'
  import type { CloneGroup, CloneItem, CloneStep } from '@shared/types'
  import { onMount } from 'svelte'
  import { fade } from 'svelte/transition'
  import CloneApprovalCard from '../lib/components/features/clone/CloneApprovalCard.svelte'
  import CloneCommandList from '../lib/components/features/clone/CloneCommandList.svelte'
  import CloneRepairAccess from '../lib/components/features/clone/CloneRepairAccess.svelte'
  import CloneDbChoices from '../lib/components/features/clone/CloneDbChoices.svelte'
  import ClonePlanCard from '../lib/components/features/clone/ClonePlanCard.svelte'
  import CloneWorkerPicker from '../lib/components/features/clone/CloneWorkerPicker.svelte'
  import Page from '../lib/components/layout/Page.svelte'
  import {
    Alert,
    Badge,
    Button,
    Card,
    Checkbox,
    EmptyState,
    Icon,
    Input,
    Select,
    Spinner,
    Switch
  } from '../lib/components/ui'
  import type { IconName } from '../lib/components/ui/Icon.svelte'
  import { clone } from '../lib/stores/clone.svelte'
  import { confirmDialog } from '../lib/stores/confirm.svelte'
  import { inventory } from '../lib/stores/inventory.svelte'
  import { router } from '../lib/stores/router.svelte'
  import { toast } from '../lib/stores/toast.svelte'
  import { attempt } from '../lib/utils/action'
  import { formatDuration, formatKb } from '../lib/utils/format'

  onMount(() => {
    void attempt(() => inventory.load())
    void attempt(() => clone.init())
  })

  const GROUPS: { id: CloneGroup; label: string; icon: IconName; color: string }[] = [
    { id: 'system', label: tk('Sistem dan paket'), icon: 'package', color: 'text-cyan-400' },
    { id: 'users', label: tk('Pengguna'), icon: 'users', color: 'text-blue-400' },
    {
      id: 'config',
      label: tk('Konfigurasi, service, dan keamanan'),
      icon: 'settings',
      color: 'text-violet-400'
    },
    { id: 'apps', label: tk('Aplikasi dan data'), icon: 'folder', color: 'text-amber-400' },
    { id: 'database', label: 'Database', icon: 'database', color: 'text-emerald-400' },
    { id: 'docker', label: 'Docker', icon: 'container', color: 'text-sky-400' }
  ]

  const hostOptions = $derived(
    inventory.activeHosts.map((h) => ({
      value: h.id,
      label: h.name,
      description: `${h.user || 'root'}@${h.address}${h.port && h.port !== 22 ? `:${h.port}` : ''}`
    }))
  )
  const ready = $derived(
    Boolean(clone.sourceId && clone.targetId && clone.sourceId !== clone.targetId)
  )
  const sourceName = $derived(inventory.hosts.find((h) => h.id === clone.sourceId)?.name ?? '')
  const targetName = $derived(inventory.hosts.find((h) => h.id === clone.targetId)?.name ?? '')
  const job = $derived(clone.job)
  const badge = $derived.by(() => {
    if (!job) return JOB_BADGE.running
    if (job.status === 'done' && job.steps.some((s) => s.status === 'warning'))
      return { tone: 'warning' as const, label: tk('Selesai dengan catatan') }
    return JOB_BADGE[job.status]
  })
  const doneSteps = $derived(
    job ? job.steps.filter((s) => s.status !== 'pending' && s.status !== 'running').length : 0
  )

  let now = $state(Date.now())
  $effect(() => {
    if (!clone.running) return
    const timer = setInterval(() => (now = Date.now()), 1000)
    return () => clearInterval(timer)
  })

  function itemsOf(group: CloneGroup): CloneItem[] {
    return clone.scan?.items.filter((i) => i.group === group) ?? []
  }

  function groupState(items: CloneItem[]): { checked: boolean; indeterminate: boolean } {
    const on = items.filter((i) => clone.selected.includes(i.id)).length
    return { checked: on === items.length && on > 0, indeterminate: on > 0 && on < items.length }
  }

  async function retry(stepId: string): Promise<void> {
    await attempt(() => clone.retryStep(stepId))
  }

  /** Kalimat pilihan database di container, untuk konfirmasi sebelum clone. */
  function dbSummary(): string {
    if (!clone.selected.includes('docker') || !clone.dbChoices.length) return ''
    const list = clone.dbChoices.map((d) => {
      const c = clone.scan?.dbContainers.find((x) => x.name === d.container)
      const label = c ? DB_ENGINE_LABEL[c.engine] : 'database'
      return d.mode === 'native'
        ? t('{container} pindah ke {engine} server', { container: d.container, engine: label })
        : t('{container} tetap di Docker', { container: d.container })
    })
    return ' ' + t('Database di container: {list}.', { list: list.join(', ') })
  }

  async function start(): Promise<void> {
    const ai = clone.useAi && clone.plan
    const names = { source: sourceName, target: targetName }
    const agent = { agent: clone.agentLabel }
    const parts = [
      ai
        ? clone.autoFix
          ? t(
              '{agent} mengawasi setiap langkah dan langsung memperbaiki langkah yang gagal.',
              agent
            )
          : t(
              '{agent} mengawasi setiap langkah dan meminta persetujuan Anda untuk memperbaiki langkah yang gagal.',
              agent
            )
        : '',
      t(
        'Paket dipasang, user dibuat, dan file serta database dari {source} ditulis ke {target}; file dengan nama sama di {target} ditimpa.',
        names
      ),
      clone.selected.includes('docker') && clone.stopContainers
        ? t(
            '{source} hanya dibaca, kecuali container Docker yang dihentikan sebentar selama volume disalin.',
            names
          )
        : t('{source} hanya dibaca.', names),
      t('Proses bisa memakan waktu lama untuk data besar.')
    ]
    const ok = await confirmDialog.ask({
      title: ai
        ? t('Jalankan rencana {agent} untuk {target}?', { ...agent, target: targetName })
        : t('Clone {source} ke {target}?', names),
      message: parts.filter(Boolean).join(' ') + dbSummary(),
      confirmLabel: ai ? t('Jalankan rencana') : t('Mulai clone'),
      danger: true
    })
    if (!ok) return
    const started = await attempt(() => clone.start())
    if (started !== undefined)
      toast.info(
        t('Clone {source} ke {target} dimulai', { source: sourceName, target: targetName })
      )
  }

  async function cancel(): Promise<void> {
    const ok = await confirmDialog.ask({
      title: t('Batalkan clone?'),
      message: t(
        'Langkah yang sedang berjalan dihentikan. Yang sudah tersalin tetap ada di server baru; jalankan clone lagi untuk melanjutkan.'
      ),
      confirmLabel: t('Batalkan clone'),
      danger: true
    })
    if (ok) await attempt(() => clone.cancel())
  }

  const STEP_ICON: Record<CloneStep['status'], { icon: IconName; class: string }> = {
    pending: { icon: 'clock', class: 'text-zinc-600' },
    running: { icon: 'refresh', class: 'text-primary-400' },
    done: { icon: 'check', class: 'text-emerald-400' },
    warning: { icon: 'alert', class: 'text-amber-400' },
    failed: { icon: 'x', class: 'text-red-400' },
    skipped: { icon: 'minus', class: 'text-zinc-600' }
  }

  function stepTime(step: CloneStep): string {
    if (!step.startedAt) return ''
    return formatDuration(step.startedAt, step.finishedAt ?? new Date(now).toISOString())
  }

  let excludeDraft = $state('')
  const commands = $derived(clone.plan ? [...clone.plan.before, ...clone.plan.after] : [])
  const showChoices = $derived(!clone.useAi || Boolean(clone.plan))

  const JOB_BADGE = {
    running: { tone: 'info', label: tk('Berjalan') },
    done: { tone: 'success', label: tk('Selesai') },
    failed: { tone: 'danger', label: tk('Ada yang gagal') },
    cancelled: { tone: 'neutral', label: tk('Dibatalkan') }
  } as const
</script>

<Page
  title={t('Clone server')}
  description={t(
    'Salin isi server lama ke server baru: paket, user, konfigurasi, aplikasi, database, dan Docker.'
  )}
>
  {#snippet actions()}
    {#if job && !clone.showJob}
      <Button variant="secondary" icon="activity" onclick={() => (clone.showJob = true)}>
        {clone.running ? t('Lihat progres clone') : t('Clone terakhir')}
      </Button>
    {/if}
  {/snippet}

  {#if clone.showJob && job}
    <!-- Progres clone -->
    <div class="flex flex-col gap-5" in:fade={{ duration: 150 }}>
      {#if job.approval}
        <CloneApprovalCard approval={job.approval} />
      {/if}
      {#if clone.noRoot}
        <CloneRepairAccess sourceId={job.sourceId} targetId={job.targetId} target={job.target} />
      {/if}
      <Card padded={false}>
        <div class="flex flex-wrap items-center gap-3 px-5 py-4">
          <div class="flex min-w-0 items-center gap-2 text-[15px] font-semibold text-zinc-50">
            <Icon name="server" size={16} class="text-blue-400" />
            {job.source}
            <Icon name="arrowRight" size={15} class="text-zinc-500" />
            <Icon name="server" size={16} class="text-emerald-400" />
            {job.target}
          </div>
          <Badge tone={badge.tone} dot pulse={job.status === 'running'}>
            {t(badge.label)}
          </Badge>
          {#if job.agent}
            <Badge tone="primary">
              <Icon name="sparkle" size={11} />
              {t('Diawasi {agent}', { agent: job.agent === 'claude' ? 'Claude Code' : 'Codex' })}
            </Badge>
          {/if}
          <span class="text-xs text-zinc-500 tabular-nums">
            {t('{done}/{total} langkah', { done: doneSteps, total: job.steps.length })} · {formatDuration(
              job.startedAt,
              job.finishedAt ?? new Date(now).toISOString()
            )}
          </span>
          <div class="ml-auto flex gap-2">
            {#if clone.running}
              <Button variant="danger" size="sm" icon="stop" onclick={cancel}>
                {t('Batalkan')}
              </Button>
            {:else}
              <Button
                size="sm"
                variant="ghost"
                icon="chevronLeft"
                onclick={() => (clone.showJob = false)}
              >
                {t('Kembali')}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon="monitor"
                onclick={() => router.go('monitoring')}
              >
                {t('Buka Monitoring')}
              </Button>
            {/if}
          </div>
        </div>
        <div class="h-1 bg-white/[0.04]">
          <div
            class={[
              'h-full transition-all duration-500',
              job.status === 'failed' ? 'bg-red-400' : 'bg-sky-500'
            ]}
            style:width={`${Math.round((doneSteps / Math.max(1, job.steps.length)) * 100)}%`}
          ></div>
        </div>
        <ul class="divide-y divide-border">
          {#each job.steps as step (step.id)}
            {@const look = STEP_ICON[step.status]}
            <li class="px-5 py-3">
              <div class="flex items-start gap-3">
                <span class="mt-0.5">
                  {#if step.status === 'running'}
                    <Spinner size={15} />
                  {:else}
                    <Icon name={look.icon} size={15} class={look.class} />
                  {/if}
                </span>
                <div class="min-w-0 flex-1">
                  <p
                    class={[
                      'text-[13.5px]',
                      step.status === 'pending' || step.status === 'skipped'
                        ? 'text-zinc-500'
                        : 'text-zinc-100'
                    ]}
                  >
                    {t(step.label)}
                  </p>
                  {#if step.detail}
                    <p
                      class={[
                        'mt-0.5 text-xs break-words whitespace-pre-line',
                        step.status === 'failed'
                          ? 'text-red-300'
                          : step.status === 'warning'
                            ? 'text-amber-300'
                            : 'text-zinc-400'
                      ]}
                    >
                      {step.detail}
                    </p>
                  {/if}
                  {#if step.ai}
                    <p
                      class="mt-1.5 flex gap-1.5 rounded-md bg-violet-400/[0.07] px-2 py-1.5 text-xs leading-relaxed text-violet-200"
                    >
                      <Icon name="sparkle" size={12} class="mt-0.5 shrink-0 text-violet-400" />
                      <span class="break-words">{step.ai}</span>
                    </p>
                  {/if}
                </div>
                {#if !clone.running && (step.status === 'failed' || step.status === 'warning') && step.id !== 'prepare' && !step.id.startsWith('ai-')}
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="refresh"
                    title={t(
                      'Ulangi langkah ini, lalu lanjutkan langkah sesudahnya yang terlewati'
                    )}
                    onclick={() => retry(step.id)}
                  >
                    {t('Ulangi')}
                  </Button>
                {/if}
                <span class="text-[11px] text-zinc-500 tabular-nums">{stepTime(step)}</span>
              </div>
              {#if step.log?.trim()}
                <details class="group mt-2 ml-7" open={step.status === 'failed'}>
                  <summary
                    class="flex list-none items-center gap-1.5 text-[11px] text-zinc-500 hover:text-zinc-300 [&::-webkit-details-marker]:hidden"
                  >
                    <Icon name="terminal" size={11} />
                    Log
                    <Icon
                      name="chevronDown"
                      size={11}
                      class="transition-transform group-open:rotate-180"
                    />
                  </summary>
                  <pre
                    class="mt-1.5 max-h-56 overflow-auto rounded-md border border-border bg-black/30 p-2.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-zinc-300">{step.log.trim()}</pre>
                </details>
              {/if}
            </li>
          {/each}
        </ul>
      </Card>

      {#if job.notes.length && job.status !== 'running'}
        <Alert tone={job.status === 'done' ? 'success' : 'warning'} title={t('Langkah berikutnya')}>
          <ul class="mt-1 flex list-disc flex-col gap-1 pl-4">
            {#each job.notes as note, i (i)}
              <li>{note}</li>
            {/each}
          </ul>
        </Alert>
      {/if}
    </div>
  {:else}
    <!-- Persiapan -->
    <div class="flex flex-col gap-5" in:fade={{ duration: 150 }}>
      <Card
        title={t('1. Pilih server')}
        description={t(
          'Server lama hanya dibaca. Data dialirkan lewat komputer ini, jadi kedua server tidak perlu saling terhubung.'
        )}
      >
        <div class="grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto]">
          <Select
            label={t('Server lama (sumber)')}
            placeholder={t('Pilih server')}
            value={clone.sourceId}
            options={hostOptions}
            onchange={(v) => clone.setHosts(v, clone.targetId)}
          />
          <Icon name="arrowRight" size={18} class="mb-2.5 hidden text-zinc-500 md:block" />
          <Select
            label={t('Server baru (tujuan)')}
            placeholder={t('Pilih server kosong')}
            value={clone.targetId}
            options={hostOptions.map((o) => ({ ...o, disabled: o.value === clone.sourceId }))}
            onchange={(v) => clone.setHosts(clone.sourceId, v)}
          />
          <Button
            variant={clone.scan ? 'secondary' : 'primary'}
            icon="search"
            loading={clone.scanning}
            disabled={!ready || clone.running || clone.planning}
            onclick={() => attempt(() => clone.prepare())}
          >
            {clone.scan
              ? t('Pindai ulang')
              : clone.useAi
                ? t('Pindai dan susun rencana')
                : t('Pindai')}
          </Button>
        </div>
        <div class="mt-4 border-t border-border pt-3">
          <CloneWorkerPicker disabled={clone.running || clone.scanning || clone.planning} />
        </div>
        {#if hostOptions.length < 2}
          <p class="mt-3 text-xs text-zinc-500">
            {t(
              'Tambahkan server baru ke Inventory dulu (beli VPS kosong dengan OS yang sama, lalu tambahkan host-nya).'
            )}
            <button class="text-primary-400 hover:underline" onclick={() => router.go('inventory')}>
              {t('Buka Inventory')}
            </button>
          </p>
        {/if}
      </Card>

      {#if clone.scanning}
        <Alert tone="info" loading>
          {t(
            'Memindai {source} (paket, user, konfigurasi, folder, database, Docker) dan memeriksa {target}. Biasanya kurang dari satu menit, lebih lama bila foldernya besar.',
            { source: sourceName, target: targetName }
          )}
        </Alert>
      {/if}
      {#if clone.scanError}
        <Alert tone="danger" title={t('Gagal memindai {name}', { name: sourceName })}>
          {clone.scanError}
        </Alert>
      {/if}
      {#if clone.targetNoRoot && clone.sourceId}
        <CloneRepairAccess
          sourceId={clone.sourceId}
          targetId={clone.targetId}
          target={targetName}
          onrepaired={() => clone.prepare()}
        />
      {:else if clone.targetError}
        <Alert tone="danger" title={t('Gagal memeriksa {name}', { name: targetName })}>
          {clone.targetError}
        </Alert>
      {/if}

      {#if clone.scan && clone.target}
        {@const scan = clone.scan}
        {@const target = clone.target}
        <div class="grid gap-4 md:grid-cols-2">
          {#each [{ side: t('Server lama'), icon: 'server', color: 'text-blue-400', name: scan.host, host: scan.hostname, os: scan.os.pretty, arch: scan.os.arch, disk: t( '{size} terpakai', { size: formatKb(scan.usedKb) } ) }, { side: t('Server baru'), icon: 'server', color: 'text-emerald-400', name: target.host, host: target.hostname, os: target.os.pretty, arch: target.os.arch, disk: t( '{size} kosong', { size: formatKb(target.freeKb) } ) }] as card (card.side)}
            <div class="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
              <span class="grid size-9 place-items-center rounded-lg bg-white/[0.04]">
                <Icon name="server" size={17} class={card.color} />
              </span>
              <div class="min-w-0 flex-1">
                <p class="text-[11px] text-zinc-500">{card.side}</p>
                <p class="truncate text-[13.5px] font-medium text-zinc-100">
                  {card.name} <span class="font-normal text-zinc-500">({card.host})</span>
                </p>
                <p class="truncate text-xs text-zinc-400">{card.os} · {card.arch} · {card.disk}</p>
              </div>
            </div>
          {/each}
        </div>

        {#each clone.checks as check, i (i)}
          <Alert tone={check.tone}>{t(check.key, check.params)}</Alert>
        {/each}

        {#if clone.useAi}
          <ClonePlanCard />
        {/if}

        {#if showChoices}
          <Card
            title={clone.useAi ? t('3. Isi yang disalin') : t('2. Pilih yang disalin')}
            description={t('{n} dari {total} dipilih · sekitar {size} data', {
              n: clone.selected.length,
              total: scan.items.length,
              size: formatKb(clone.selectedKb)
            }) + (clone.useAi ? ` · ${t('sudah dipilih AI, tetap bisa Anda ubah')}` : '')}
            padded={false}
          >
            {#snippet actions()}
              <Button
                size="sm"
                variant="ghost"
                onclick={() =>
                  (clone.selected =
                    clone.selected.length === scan.items.length ? [] : scan.items.map((i) => i.id))}
              >
                {clone.selected.length === scan.items.length ? t('Kosongkan') : t('Pilih semua')}
              </Button>
            {/snippet}
            <div class="divide-y divide-border">
              {#each GROUPS as group (group.id)}
                {@const items = itemsOf(group.id)}
                {#if items.length}
                  {@const state = groupState(items)}
                  <section class="px-4 py-3">
                    <div class="mb-1.5 flex items-center gap-2">
                      <Checkbox
                        checked={state.checked}
                        indeterminate={state.indeterminate}
                        aria-label={t('Pilih semua {group}', { group: t(group.label) })}
                        onchange={(on) => items.forEach((i) => clone.toggle(i.id, on))}
                      />
                      <Icon name={group.icon} size={14} class={group.color} />
                      <h3 class="text-xs font-semibold tracking-wide text-zinc-300 uppercase">
                        {t(group.label)}
                      </h3>
                    </div>
                    <ul class="flex flex-col">
                      {#each items as item (item.id)}
                        {@const on = clone.selected.includes(item.id)}
                        {@const decision = clone.decision(item.id)}
                        <li>
                          <label
                            class="flex cursor-pointer items-start gap-3 rounded-md px-2 py-2 hover:bg-white/[0.03]"
                          >
                            <span class="pt-0.5">
                              <Checkbox
                                checked={on}
                                aria-label={item.label}
                                onchange={(v) => clone.toggle(item.id, v)}
                              />
                            </span>
                            <span class="min-w-0 flex-1">
                              <span
                                class={[
                                  'block text-[13px]',
                                  on ? 'text-zinc-100' : 'text-zinc-400',
                                  item.group === 'apps' && 'font-mono'
                                ]}
                              >
                                {item.label}
                              </span>
                              <span class="block text-xs break-words text-zinc-500">
                                {item.detail}
                              </span>
                              {#if item.warning && on}
                                <span class="mt-0.5 block text-xs text-amber-400/90">
                                  {item.warning}
                                </span>
                              {/if}
                              {#if decision?.reason}
                                <span
                                  class={[
                                    'mt-0.5 flex gap-1 text-xs',
                                    decision.include ? 'text-violet-300/90' : 'text-amber-300/90'
                                  ]}
                                >
                                  <Icon name="sparkle" size={11} class="mt-0.5 shrink-0" />
                                  {decision.include ? '' : t('Dilewati: ')}{decision.reason}
                                </span>
                              {/if}
                            </span>
                            {#if item.sizeKb}
                              <span class="shrink-0 pt-0.5 text-xs text-zinc-400 tabular-nums">
                                {formatKb(item.sizeKb)}
                              </span>
                            {/if}
                          </label>
                        </li>
                      {/each}
                    </ul>
                  </section>
                {/if}
              {/each}
            </div>
            {#if clone.selected.includes('docker')}
              {#if scan.dbContainers?.length}
                <div class="border-t border-border px-4 py-3">
                  <p class="text-xs font-medium text-zinc-300">{t('Database di container')}</p>
                  <p class="mt-0.5 mb-2 text-xs text-zinc-500">
                    {t(
                      'Defaultnya mengikuti server lama: tetap di Docker. Pilih database server bila ingin datanya (user dan password ikut) dipindah ke database yang dipasang langsung di server baru.'
                    )}
                  </p>
                  <CloneDbChoices
                    containers={scan.dbContainers}
                    rows={clone.dbChoices}
                    agent={clone.agentLabel}
                    target={clone.target}
                    onchange={(name, mode) => clone.setDbMode(name, mode)}
                  />
                </div>
              {/if}
              <div class="border-t border-border px-4 py-3">
                <Switch
                  label={t('Hentikan container sebentar saat menyalin volume')}
                  description={t(
                    'Data database di dalam volume tersalin utuh dan konsisten. Container di server lama mati selama volume disalin, lalu otomatis dinyalakan lagi.'
                  )}
                  bind:checked={clone.stopContainers}
                />
                {#if clone.useAi && clone.plan && (clone.plan.volumes || clone.plan.projects)}
                  <p class="mt-2 text-xs text-zinc-400">
                    <Icon name="sparkle" size={11} class="inline text-violet-400" />
                    {t('AI hanya menyalin')}
                    {#if clone.plan.volumes}volume: {clone.plan.volumes.join(', ') ||
                        t('tidak ada')}{/if}
                    {#if clone.plan.volumes && clone.plan.projects}·{/if}
                    {#if clone.plan.projects}project: {clone.plan.projects.join(', ') ||
                        t('tidak ada')}{/if}
                  </p>
                {/if}
              </div>
            {/if}
            <div class="border-t border-border px-4 py-3">
              <p class="text-xs font-medium text-zinc-300">
                {t('Tidak ikut disalin dari folder aplikasi')}
              </p>
              <p class="mt-0.5 text-xs text-zinc-500">
                {t(
                  'Cache, file sementara, dan data yang bisa dibuat ulang, supaya tidak ada salinan yang sia-sia.'
                )}
                {t('Boleh pola seperti')} <code class="font-mono">*.log</code>.
              </p>
              {#if clone.excludes.length}
                <div class="mt-2 flex flex-wrap gap-1.5">
                  {#each clone.excludes as pattern (pattern)}
                    <span
                      class="inline-flex items-center gap-1 rounded-md border border-border bg-white/[0.03] py-0.5 pr-1 pl-2 font-mono text-[11px] text-zinc-300"
                    >
                      {pattern}
                      <button
                        type="button"
                        class="rounded p-0.5 text-zinc-500 hover:bg-white/10 hover:text-zinc-200"
                        aria-label={t('Ikutkan {pattern}', { pattern })}
                        onclick={() => clone.removeExclude(pattern)}
                      >
                        <Icon name="x" size={11} />
                      </button>
                    </span>
                  {/each}
                </div>
              {/if}
              <form
                class="mt-2 flex max-w-md gap-2"
                onsubmit={(event) => {
                  event.preventDefault()
                  clone.addExclude(excludeDraft)
                  excludeDraft = ''
                }}
              >
                <Input placeholder="var/www/app/storage/logs" bind:value={excludeDraft} />
                <Button
                  type="submit"
                  size="sm"
                  variant="secondary"
                  icon="plus"
                  disabled={!excludeDraft.trim()}
                >
                  {t('Tambah')}
                </Button>
              </form>
            </div>
          </Card>
        {/if}

        {#if clone.useAi && clone.plan}
          <Card
            title={t('4. Perintah AI di server baru')}
            description={t(
              'Dijalankan sebagai root di server baru saja. Hilangkan centang untuk melewatinya.'
            )}
          >
            <div class="flex flex-col gap-4">
              {#if clone.plan.before.length}
                <div>
                  <h4 class="mb-2 text-xs font-semibold tracking-wide text-zinc-300 uppercase">
                    {t('Sebelum menyalin')}
                  </h4>
                  <CloneCommandList
                    commands={clone.plan.before}
                    selected={clone.commandIds}
                    ontoggle={(id, on) => clone.toggleCommand(id, on)}
                  />
                </div>
              {/if}
              {#if clone.plan.after.length}
                <div>
                  <h4 class="mb-2 text-xs font-semibold tracking-wide text-zinc-300 uppercase">
                    {t('Setelah semua tersalin')}
                  </h4>
                  <CloneCommandList
                    commands={clone.plan.after}
                    selected={clone.commandIds}
                    ontoggle={(id, on) => clone.toggleCommand(id, on)}
                  />
                </div>
              {/if}
              {#if !commands.length}
                <p class="text-xs text-zinc-500">
                  {t('Tidak ada penyesuaian tambahan; mesin clone sudah cukup untuk server ini.')}
                </p>
              {/if}
              <div class="border-t border-border pt-3">
                <Switch
                  label={t('Perbaiki otomatis bila ada langkah gagal')}
                  description={t(
                    'AI mendiagnosis langkah yang gagal lalu langsung menjalankan perbaikannya. Bila dimatikan, setiap perbaikan menunggu persetujuan Anda. Perintah berisiko (hapus folder, sed -i, skrip dari internet) selalu ditanyakan.'
                  )}
                  bind:checked={clone.autoFix}
                />
              </div>
            </div>
          </Card>
        {/if}

        {#if scan.manual.length && showChoices}
          <Alert tone="info" title={t('Perlu dicek sendiri')}>
            <ul class="mt-1 flex list-disc flex-col gap-1 pl-4">
              {#each scan.manual as note, i (i)}
                <li>{note}</li>
              {/each}
            </ul>
          </Alert>
        {/if}

        <div class="flex flex-wrap items-center justify-end gap-3">
          <p class="mr-auto text-xs text-zinc-500">
            {t(
              'Yang tidak pernah disalin: konfigurasi SSH, jaringan, hostname, fstab, dan kernel, supaya server baru tetap bisa diakses.'
            )}
          </p>
          <Button
            variant="primary"
            icon={clone.useAi ? 'sparkle' : 'copy'}
            disabled={clone.blocked || clone.running}
            onclick={start}
          >
            {clone.useAi
              ? t('Jalankan rencana AI ke {host}', { host: target.host })
              : t('Mulai clone ke {host}', { host: target.host })}
          </Button>
        </div>
      {:else if !clone.scanning && !clone.scanError && !clone.targetError}
        <Card>
          <EmptyState
            icon="copy"
            title={t('Pindahkan server lama ke server baru')}
            description={clone.useAi
              ? t(
                  'Pilih server lama dan server baru, lalu pindai. {agent} membaca kedua server, menyusun rencana tanpa salinan ganda dan bentrokan, lalu mengawasi prosesnya. Anda tetap bisa memeriksa rencananya sebelum mulai.',
                  { agent: clone.agentLabel }
                )
              : t(
                  'Pilih server lama dan server baru yang masih kosong (sebaiknya OS dan versinya sama), lalu pindai. Anda bisa memilih apa saja yang disalin sebelum mulai.'
                )}
          />
        </Card>
      {/if}
    </div>
  {/if}
</Page>
