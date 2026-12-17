<script lang="ts">
  import type { CloneGroup, CloneItem, CloneStep } from '@shared/types'
  import { onMount } from 'svelte'
  import { fade } from 'svelte/transition'
  import Page from '../lib/components/layout/Page.svelte'
  import {
    Alert,
    Badge,
    Button,
    Card,
    Checkbox,
    EmptyState,
    Icon,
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
    { id: 'system', label: 'Sistem dan paket', icon: 'package', color: 'text-cyan-400' },
    { id: 'users', label: 'Pengguna', icon: 'users', color: 'text-blue-400' },
    {
      id: 'config',
      label: 'Konfigurasi, service, dan keamanan',
      icon: 'settings',
      color: 'text-violet-400'
    },
    { id: 'apps', label: 'Aplikasi dan data', icon: 'folder', color: 'text-amber-400' },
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
      return { tone: 'warning' as const, label: 'Selesai dengan catatan' }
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

  async function start(): Promise<void> {
    const ok = await confirmDialog.ask({
      title: `Clone ${sourceName} ke ${targetName}?`,
      message: `Paket dipasang, user dibuat, dan file serta database dari ${sourceName} ditulis ke ${targetName}; file dengan nama sama di ${targetName} ditimpa. ${sourceName} hanya dibaca${clone.selected.includes('docker') && clone.stopContainers ? ', kecuali container Docker yang dihentikan sebentar selama volume disalin' : ''}. Proses bisa memakan waktu lama untuk data besar.`,
      confirmLabel: 'Mulai clone',
      danger: true
    })
    if (!ok) return
    const started = await attempt(() => clone.start())
    if (started !== undefined) toast.info(`Clone ${sourceName} ke ${targetName} dimulai`)
  }

  async function cancel(): Promise<void> {
    const ok = await confirmDialog.ask({
      title: 'Batalkan clone?',
      message:
        'Langkah yang sedang berjalan dihentikan. Yang sudah tersalin tetap ada di server baru; jalankan clone lagi untuk melanjutkan.',
      confirmLabel: 'Batalkan clone',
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

  const JOB_BADGE = {
    running: { tone: 'info', label: 'Berjalan' },
    done: { tone: 'success', label: 'Selesai' },
    failed: { tone: 'danger', label: 'Ada yang gagal' },
    cancelled: { tone: 'neutral', label: 'Dibatalkan' }
  } as const
</script>

<Page
  title="Clone server"
  description="Salin isi server lama ke server baru: paket, user, konfigurasi, aplikasi, database, dan Docker."
>
  {#snippet actions()}
    {#if job && !clone.showJob}
      <Button variant="secondary" icon="activity" onclick={() => (clone.showJob = true)}>
        {clone.running ? 'Lihat progres clone' : 'Clone terakhir'}
      </Button>
    {/if}
  {/snippet}

  {#if clone.showJob && job}
    <!-- Progres clone -->
    <div class="flex flex-col gap-5" in:fade={{ duration: 150 }}>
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
            {badge.label}
          </Badge>
          <span class="text-xs text-zinc-500 tabular-nums">
            {doneSteps}/{job.steps.length} langkah · {formatDuration(
              job.startedAt,
              job.finishedAt ?? new Date(now).toISOString()
            )}
          </span>
          <div class="ml-auto flex gap-2">
            {#if clone.running}
              <Button variant="danger" size="sm" icon="stop" onclick={cancel}>Batalkan</Button>
            {:else}
              <Button
                size="sm"
                variant="ghost"
                icon="chevronLeft"
                onclick={() => (clone.showJob = false)}
              >
                Kembali
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon="monitor"
                onclick={() => router.go('monitoring')}
              >
                Buka Monitoring
              </Button>
            {/if}
          </div>
        </div>
        <div class="h-1 bg-white/[0.04]">
          <div
            class={[
              'h-full transition-all duration-500',
              job.status === 'failed' ? 'bg-red-400' : 'bg-primary-500'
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
                    {step.label}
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
                </div>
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
        <Alert tone={job.status === 'done' ? 'success' : 'warning'} title="Langkah berikutnya">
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
        title="1. Pilih server"
        description="Server lama hanya dibaca. Data dialirkan lewat komputer ini, jadi kedua server tidak perlu saling terhubung."
      >
        <div class="grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto]">
          <Select
            label="Server lama (sumber)"
            placeholder="Pilih server"
            value={clone.sourceId}
            options={hostOptions}
            onchange={(v) => clone.setHosts(v, clone.targetId)}
          />
          <Icon name="arrowRight" size={18} class="mb-2.5 hidden text-zinc-500 md:block" />
          <Select
            label="Server baru (tujuan)"
            placeholder="Pilih server kosong"
            value={clone.targetId}
            options={hostOptions.map((o) => ({ ...o, disabled: o.value === clone.sourceId }))}
            onchange={(v) => clone.setHosts(clone.sourceId, v)}
          />
          <Button
            variant={clone.scan ? 'secondary' : 'primary'}
            icon="search"
            loading={clone.scanning}
            disabled={!ready || clone.running}
            onclick={() => attempt(() => clone.prepare())}
          >
            {clone.scan ? 'Pindai ulang' : 'Pindai'}
          </Button>
        </div>
        {#if hostOptions.length < 2}
          <p class="mt-3 text-xs text-zinc-500">
            Tambahkan server baru ke Inventory dulu (beli VPS kosong dengan OS yang sama, lalu
            tambahkan host-nya).
            <button class="text-primary-400 hover:underline" onclick={() => router.go('inventory')}>
              Buka Inventory
            </button>
          </p>
        {/if}
      </Card>

      {#if clone.scanning}
        <Alert tone="info" loading>
          Memindai {sourceName} (paket, user, konfigurasi, folder, database, Docker) dan memeriksa
          {targetName}. Biasanya kurang dari satu menit, lebih lama bila foldernya besar.
        </Alert>
      {/if}
      {#if clone.scanError}
        <Alert tone="danger" title={`Gagal memindai ${sourceName}`}>{clone.scanError}</Alert>
      {/if}
      {#if clone.targetError}
        <Alert tone="danger" title={`Gagal memeriksa ${targetName}`}>{clone.targetError}</Alert>
      {/if}

      {#if clone.scan && clone.target}
        {@const scan = clone.scan}
        {@const target = clone.target}
        <div class="grid gap-4 md:grid-cols-2">
          {#each [{ side: 'Server lama', icon: 'server', color: 'text-blue-400', name: scan.host, host: scan.hostname, os: scan.os.pretty, arch: scan.os.arch, disk: `${formatKb(scan.usedKb)} terpakai` }, { side: 'Server baru', icon: 'server', color: 'text-emerald-400', name: target.host, host: target.hostname, os: target.os.pretty, arch: target.os.arch, disk: `${formatKb(target.freeKb)} kosong` }] as card (card.side)}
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
          <Alert tone={check.tone}>{check.text}</Alert>
        {/each}

        <Card
          title="2. Pilih yang disalin"
          description={`${clone.selected.length} dari ${scan.items.length} dipilih · sekitar ${formatKb(clone.selectedKb)} data`}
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
              {clone.selected.length === scan.items.length ? 'Kosongkan' : 'Pilih semua'}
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
                      aria-label={`Pilih semua ${group.label}`}
                      onchange={(on) => items.forEach((i) => clone.toggle(i.id, on))}
                    />
                    <Icon name={group.icon} size={14} class={group.color} />
                    <h3 class="text-xs font-semibold tracking-wide text-zinc-300 uppercase">
                      {group.label}
                    </h3>
                  </div>
                  <ul class="flex flex-col">
                    {#each items as item (item.id)}
                      {@const on = clone.selected.includes(item.id)}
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
            <div class="border-t border-border px-4 py-3">
              <Switch
                label="Hentikan container sebentar saat menyalin volume"
                description="Data database di dalam volume tersalin utuh dan konsisten. Container di server lama mati selama volume disalin, lalu otomatis dinyalakan lagi."
                bind:checked={clone.stopContainers}
              />
            </div>
          {/if}
        </Card>

        {#if scan.manual.length}
          <Alert tone="info" title="Perlu dicek sendiri">
            <ul class="mt-1 flex list-disc flex-col gap-1 pl-4">
              {#each scan.manual as note, i (i)}
                <li>{note}</li>
              {/each}
            </ul>
          </Alert>
        {/if}

        <div class="flex flex-wrap items-center justify-end gap-3">
          <p class="mr-auto text-xs text-zinc-500">
            Yang tidak pernah disalin: konfigurasi SSH, jaringan, hostname, fstab, dan kernel,
            supaya server baru tetap bisa diakses.
          </p>
          <Button
            variant="primary"
            icon="copy"
            disabled={clone.blocked || clone.running}
            onclick={start}
          >
            Mulai clone ke {target.host}
          </Button>
        </div>
      {:else if !clone.scanning && !clone.scanError && !clone.targetError}
        <Card>
          <EmptyState
            icon="copy"
            title="Pindahkan server lama ke server baru"
            description="Pilih server lama dan server baru yang masih kosong (sebaiknya OS dan versinya sama), lalu pindai. Anda bisa memilih apa saja yang disalin sebelum mulai."
          />
        </Card>
      {/if}
    </div>
  {/if}
</Page>
