<script lang="ts" module>
  import type { ServiceDiagnosis } from '@shared/types'

  /** Hasil diagnosa per host+unit, supaya pindah tab tidak mendiagnosa ulang. Bukan state UI. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- cache biasa, tidak dirender langsung
  const cache = new Map<string, ServiceDiagnosis>()
</script>

<script lang="ts">
  import type { Host } from '@shared/types'
  import { t } from '../../../../i18n/index.svelte'
  import { api } from '../../../../api/client'
  import { ai } from '../../../../stores/ai.svelte'
  import { monitoring } from '../../../../stores/monitoring.svelte'
  import { router } from '../../../../stores/router.svelte'
  import { toast } from '../../../../stores/toast.svelte'
  import { Badge, Button, Icon, Spinner } from '../../../ui'
  import type { DetailTab } from './tabs'

  interface Props {
    host: Host
    units: string[]
    onnavigate: (tab: DetailTab) => void
  }

  let { host, units, onnavigate }: Props = $props()

  /** Diagnosa otomatis paling banyak sekian service, supaya tidak membebani server. */
  const AUTO_LIMIT = 5

  let results = $state<Record<string, ServiceDiagnosis>>({})
  let loading = $state<Record<string, boolean>>({})
  let errors = $state<Record<string, string>>({})
  let fixing = $state<string | null>(null)
  let open = $state<Record<string, boolean>>({})

  const key = (unit: string): string => `${host.id}|${unit}`
  const name = (unit: string): string => unit.replace(/\.service$/, '')

  async function diagnose(unit: string, force = false): Promise<void> {
    const cached = cache.get(key(unit))
    if (cached && !force) {
      results[unit] = cached
      return
    }
    loading[unit] = true
    errors[unit] = ''
    try {
      const result = await api.monitoring.serviceAction(host.id, unit, 'diagnose')
      if (result.diagnosis) {
        cache.set(key(unit), result.diagnosis)
        results[unit] = result.diagnosis
      } else errors[unit] = result.message
    } catch (error) {
      errors[unit] = error instanceof Error ? error.message : String(error)
    } finally {
      loading[unit] = false
    }
  }

  // Diagnosa otomatis service gagal yang baru muncul (hanya membaca log dan status).
  $effect(() => {
    for (const unit of units.slice(0, AUTO_LIMIT)) {
      if (!results[unit] && !loading[unit] && !errors[unit]) void diagnose(unit)
    }
  })

  async function applyFix(diagnosis: ServiceDiagnosis): Promise<void> {
    if (!diagnosis.fix) return
    fixing = diagnosis.unit
    try {
      for (const step of diagnosis.fix.steps) {
        const result = await api.monitoring.serviceAction(host.id, step.unit, step.action)
        if (!result.ok) {
          toast.error(result.message)
          cache.delete(key(diagnosis.unit))
          await diagnose(diagnosis.unit, true)
          return
        }
      }
      toast.success(t('{label}: selesai', { label: diagnosis.fix.label }))
      cache.delete(key(diagnosis.unit))
      delete results[diagnosis.unit]
      monitoring.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      fixing = null
    }
  }

  function askAi(diagnosis: ServiceDiagnosis | undefined, unit: string): void {
    // Dikirim sebagai pesan pengguna, jadi ikut bahasa pilihan supaya AI menjawab dalam bahasa itu.
    const parts = [t('Service {unit} di server {host} gagal.', { unit, host: host.name })]
    if (diagnosis) parts.push(t('Diagnosa awal: {cause}', { cause: diagnosis.cause }))
    if (diagnosis?.evidence.length) parts.push(`Log: ${diagnosis.evidence.join(' | ')}`)
    parts.push(t('Periksa penyebabnya lalu bantu perbaiki.'))
    if (router.current !== 'assistant') ai.panelOpen = true
    void ai.send(parts.join(' '))
  }
</script>

<ul class="flex flex-col overflow-hidden rounded-lg border border-red-500/25 bg-red-500/[0.04]">
  {#each units as unit (unit)}
    {@const diagnosis = results[unit]}
    {@const expanded = open[unit] ?? (diagnosis ? !diagnosis.harmless : false)}
    <li class="border-b border-red-500/15 last:border-b-0">
      <div class="flex min-h-10 items-center gap-2.5 py-1.5 pr-1.5 pl-3 text-[13px]">
        <span
          class={[
            'size-1.5 shrink-0 rounded-full',
            diagnosis?.harmless || diagnosis?.active ? 'bg-zinc-500' : 'bg-red-500'
          ]}
        ></span>
        <span class="font-mono text-xs text-zinc-100">{name(unit)}</span>
        {#if loading[unit]}
          <span class="flex items-center gap-1.5 text-xs text-zinc-500">
            <Spinner size={11} />
            {t('Mendiagnosa...')}
          </span>
        {:else if diagnosis?.harmless}
          <Badge tone="neutral">{t('Tidak penting')}</Badge>
        {:else if diagnosis?.active}
          <Badge tone="success">{t('Sudah jalan lagi')}</Badge>
        {:else if diagnosis}
          <Badge tone="danger">{t('Perlu diperbaiki')}</Badge>
        {/if}
        {#if diagnosis && !expanded}
          <span class="min-w-0 flex-1 truncate text-xs text-zinc-400" title={diagnosis.cause}>
            {diagnosis.cause}
          </span>
        {:else}
          <span class="flex-1"></span>
        {/if}
        {#if diagnosis}
          {#if diagnosis.fix && !expanded}
            <Button
              size="sm"
              variant="soft"
              loading={fixing === unit}
              disabled={fixing !== null}
              onclick={() => applyFix(diagnosis)}
            >
              {diagnosis.fix.label}
            </Button>
          {/if}
          <Button
            size="icon-sm"
            variant="ghost"
            icon="chevronDown"
            tooltip={expanded ? t('Tutup') : t('Detail')}
            class={expanded ? 'rotate-180' : ''}
            onclick={() => (open[unit] = !expanded)}
          />
        {:else if !loading[unit]}
          <Button size="sm" variant="ghost" icon="search" onclick={() => diagnose(unit, true)}>
            {t('Diagnosa')}
          </Button>
        {/if}
      </div>

      {#if errors[unit]}
        <p class="px-3 pb-2 text-xs text-red-300">
          {t('Gagal mendiagnosa: {error}', { error: errors[unit] })}
        </p>
      {/if}

      {#if diagnosis && expanded}
        <div class="flex flex-col gap-2.5 px-3 pb-3 pl-7">
          <p class="text-[13px] leading-relaxed text-zinc-200">{diagnosis.cause}</p>
          {#if diagnosis.evidence.length}
            <pre
              class="max-h-40 overflow-auto rounded-md border border-border bg-zinc-950/50 px-2.5 py-2 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-zinc-300">{diagnosis.evidence.join(
                '\n'
              )}</pre>
          {/if}
          <div class="flex flex-wrap items-center gap-1.5">
            {#if diagnosis.fix}
              <Button
                size="sm"
                variant="primary"
                icon="zap"
                loading={fixing === unit}
                disabled={fixing !== null}
                tooltip={diagnosis.fix.description}
                onclick={() => applyFix(diagnosis)}
              >
                {diagnosis.fix.label}
              </Button>
            {/if}
            <Button size="sm" variant="ghost" icon="bot" onclick={() => askAi(diagnosis, unit)}>
              {t('Tanya AI')}
            </Button>
            <Button size="sm" variant="ghost" icon="file" onclick={() => onnavigate('services')}>
              {t('Log lengkap')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon="refresh"
              disabled={loading[unit]}
              onclick={() => diagnose(unit, true)}
            >
              {t('Cek ulang')}
            </Button>
          </div>
          {#if diagnosis.fix}
            <p class="flex items-center gap-1.5 text-[11px] text-zinc-500">
              <Icon name="info" size={11} />
              {diagnosis.fix.description}
            </p>
          {/if}
        </div>
      {/if}
    </li>
  {/each}
</ul>
