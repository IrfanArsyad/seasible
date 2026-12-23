<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { FIX_ORDER } from '@shared/host-fix'
  import { tk } from '@shared/i18n'
  import type { Host, HostInspect, SecurityFixId } from '@shared/types'
  import { t } from '../../../../i18n/index.svelte'
  import { hostFixes } from '../../../../stores/host-fix.svelte'
  import { Badge, Button, ChoiceDialog, Icon, SectionLabel, type IconName } from '../../../ui'
  import SectionFrame from './SectionFrame.svelte'
  import type { HostInspector } from './inspect.svelte'
  import {
    FIXES,
    fixCommand,
    needsManualFix,
    securityChecks,
    type Check,
    type Level
  } from './security'

  /**
   * Pemeriksaan keamanan dasar. Semua perbaikan lewat satu tombol: pilih yang mau dikerjakan,
   * lalu dijalankan langsung di server ini dengan output yang tampil di sini.
   */
  interface Props {
    host: Host
    inspector: HostInspector
    /** Buka perintahnya di halaman Perintah, untuk host yang naik ke root lewat `su`. */
    onmanual: (command: string) => void
  }

  let { host, inspector, onmanual }: Props = $props()

  const levels: Record<Level, { icon: IconName; class: string; label: string }> = {
    ok: { icon: 'check', class: 'text-emerald-400', label: tk('Aman') },
    warn: { icon: 'alert', class: 'text-amber-400', label: tk('Perlu dicek') },
    danger: { icon: 'alert', class: 'text-red-400', label: tk('Berisiko') },
    unknown: { icon: 'info', class: 'text-zinc-500', label: tk('Tidak diketahui') }
  }

  const section = $derived(inspector.get('security'))
  const data = $derived(section.data)
  /** Null selama menunggu server selesai restart. */
  const changedAt = $derived(hostFixes.changedAt(host.id))
  const busy = $derived(hostFixes.running(host.id) || changedAt === null)

  let open = $state(false)
  let selected = $state<string[]>([])

  /** Menurut urutan pengerjaannya. */
  const available = $derived.by(() => {
    const fixes = data ? securityChecks(host, data).map((c) => c.fix) : []
    return FIX_ORDER.filter((id) => fixes.includes(id))
  })
  const command = $derived(
    fixCommand(
      available.filter((id) => selected.includes(id)),
      data?.packageManager
    )
  )

  function choose(only?: SecurityFixId): void {
    selected = only ? [only] : available.filter((id) => FIXES[id].safe)
    open = true
  }

  function run(ids: string[]): void {
    open = false
    if (needsManualFix(host)) onmanual(command)
    else void hostFixes.start(host.id, ids as SecurityFixId[])
  }

  // Koneksinya sempat putus terlalu lama: hasilnya mungkin sudah ada di server.
  onMount(() => {
    if (hostFixes.jobs.get(host.id)?.detached) void hostFixes.resume(host.id)
  })

  // Perbaikan yang dilepas sebelum aplikasi ditutup masih berjalan: ikuti lagi. Data yang dibaca
  // sebelum perbaikan terakhir selesai tidak berlaku lagi.
  $effect(() => {
    if (data?.fixRunning && section.dataAt > hostFixes.finishedAt(host.id))
      untrack(() => void hostFixes.resume(host.id))
  })

  // Keadaan server berubah setelah data ini diminta: periksa ulang.
  $effect(() => {
    if (changedAt !== null && !section.loading && section.requestedAt < changedAt)
      untrack(() => void inspector.load('security'))
  })

  const count = (list: Check[]): number =>
    list.filter((c) => c.level === 'warn' || c.level === 'danger').length
</script>

{#snippet row(check: Check)}
  {@const level = levels[check.level]}
  <span class="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-white/[0.04]">
    <Icon name={check.icon} size={13} class="text-zinc-300" />
  </span>
  <span class="min-w-0 flex-1">
    <span class="flex items-center gap-2 text-[13px] font-medium text-zinc-100">
      {check.title}
      <span class={['flex items-center gap-1 text-[11px] font-normal', level.class]}>
        <Icon name={level.icon} size={11} />
        {t(level.label)}
      </span>
    </span>
    <span class="mt-0.5 block text-xs text-zinc-400">{check.detail}</span>
  </span>
{/snippet}

<SectionFrame {inspector} section="security">
  {#snippet toolbar(data: HostInspect)}
    {@const bad = count(securityChecks(host, data))}
    <Badge tone={bad ? 'warning' : 'success'} dot>
      {bad ? t('{n} hal perlu dicek', { n: bad }) : t('Pemeriksaan dasar aman')}
    </Badge>
    {#if available.length}
      <Button size="sm" variant="primary" icon="wand" disabled={busy} onclick={() => choose()}>
        {t('Perbaiki')}
      </Button>
    {/if}
  {/snippet}
  {#snippet children(data)}
    <ul class="divide-y divide-border overflow-hidden rounded-lg border border-border">
      {#each securityChecks(host, data) as check (check.id)}
        <li>
          {#if check.fix && !busy}
            {@const fix = check.fix}
            <button
              type="button"
              class="group flex w-full items-start gap-3 px-3 py-2.5 text-left outline-none hover:bg-white/[0.03] focus-visible:bg-white/[0.05]"
              title={t(FIXES[fix].label)}
              onclick={() => choose(fix)}
            >
              {@render row(check)}
              <Icon
                name="chevronRight"
                size={14}
                class="mt-1 text-zinc-600 group-hover:text-zinc-300"
              />
            </button>
          {:else}
            <div class="flex items-start gap-3 px-3 py-2.5">{@render row(check)}</div>
          {/if}
        </li>
      {/each}
    </ul>

    <div class="grid gap-5 lg:grid-cols-2">
      <section class="flex flex-col gap-2">
        <SectionLabel>{t('User dengan shell')}</SectionLabel>
        <div class="flex flex-wrap gap-1.5 rounded-lg border border-border p-3">
          {#each data.shellUsers ?? [] as user (user)}
            <span
              class={[
                'flex h-6 items-center gap-1 rounded-md border px-2 font-mono text-xs',
                data.sudoers?.includes(user) || user === 'root'
                  ? 'border-amber-500/30 text-amber-200'
                  : 'border-border text-zinc-300'
              ]}
            >
              {#if data.sudoers?.includes(user) || user === 'root'}<Icon
                  name="crown"
                  size={11}
                />{/if}
              {user}
            </span>
          {:else}
            <span class="text-xs text-zinc-500">–</span>
          {/each}
        </div>
        <p class="text-[11px] text-zinc-600">{t('Ikon mahkota: root atau anggota group sudo.')}</p>
      </section>

      <section class="flex flex-col gap-2">
        <SectionLabel>{t('Login terakhir')}</SectionLabel>
        {#if data.logins?.length}
          <ul class="divide-y divide-border rounded-lg border border-border">
            {#each data.logins.slice(0, 8) as login, i (i)}
              <li class="flex h-8 items-center gap-3 px-3 text-xs">
                <span class="w-20 truncate font-mono text-zinc-200">{login.user}</span>
                <span class="w-32 truncate font-mono text-zinc-400">{login.from}</span>
                <span class="min-w-0 flex-1 truncate text-zinc-500">{login.when}</span>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="rounded-lg border border-border p-3 text-xs text-zinc-500">
            {t('Riwayat login tidak tersedia.')}
          </p>
        {/if}
      </section>
    </div>

    {#if data.updates?.length}
      <details class="group rounded-lg border border-border">
        <summary
          class="flex h-9 cursor-pointer list-none items-center gap-2 px-3 text-[13px] text-zinc-300"
        >
          <Icon name="chevronRight" size={13} class="transition-transform group-open:rotate-90" />
          {t('{n} paket bisa diperbarui', { n: data.updates.length })}
        </summary>
        <p class="border-t border-border p-3 font-mono text-[11px] leading-relaxed text-zinc-400">
          {data.updates.join(', ')}
        </p>
      </details>
    {/if}
    {#if data.firewall}
      <details class="group rounded-lg border border-border">
        <summary
          class="flex h-9 cursor-pointer list-none items-center gap-2 px-3 text-[13px] text-zinc-300"
        >
          <Icon name="chevronRight" size={13} class="transition-transform group-open:rotate-90" />
          {t('Aturan firewall')}
        </summary>
        <pre
          class="overflow-x-auto border-t border-border p-3 font-mono text-[11px] leading-relaxed text-zinc-400">{data.firewall}</pre>
      </details>
    {/if}
  {/snippet}
</SectionFrame>

<ChoiceDialog
  {open}
  title={t('Perbaiki {name}', { name: host.name })}
  description={needsManualFix(host)
    ? t('Server ini memakai su untuk root, jadi perintahnya dibuka di halaman Perintah.')
    : t('Pilih yang mau dikerjakan. Langsung dijalankan di server ini sebagai root.')}
  items={available.map((id) => ({
    id,
    label: t(FIXES[id].label),
    description: t(FIXES[id].description)
  }))}
  bind:selected
  confirmLabel={needsManualFix(host) ? t('Buka di Perintah') : t('Jalankan')}
  onconfirm={run}
  onclose={() => (open = false)}
>
  {#if command}
    <details class="group mt-3 text-xs text-zinc-400">
      <summary class="flex cursor-pointer list-none items-center gap-1.5 hover:text-zinc-200">
        <Icon name="chevronRight" size={12} class="transition-transform group-open:rotate-90" />
        {t('Perintah utamanya')}
      </summary>
      <pre
        class="mt-2 max-h-48 overflow-auto rounded-md border border-border bg-white/[0.03] p-2.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-zinc-300">{command}</pre>
    </details>
  {/if}
</ChoiceDialog>
