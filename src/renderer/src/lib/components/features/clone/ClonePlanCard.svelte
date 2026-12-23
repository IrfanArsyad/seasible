<script lang="ts">
  import { tk } from '@shared/i18n'
  import { t } from '../../../i18n/index.svelte'
  import type { CloneConflict } from '@shared/types'
  import Alert from '../../ui/Alert.svelte'
  import Badge from '../../ui/Badge.svelte'
  import Button from '../../ui/Button.svelte'
  import Card from '../../ui/Card.svelte'
  import Icon from '../../ui/Icon.svelte'
  import Spinner from '../../ui/Spinner.svelte'
  import Textarea from '../../ui/Textarea.svelte'
  import { clone } from '../../../stores/clone.svelte'
  import { attempt } from '../../../utils/action'

  const SEVERITY: Record<
    CloneConflict['severity'],
    { tone: 'danger' | 'warning' | 'info'; label: string }
  > = {
    high: { tone: 'danger', label: tk('Penting') },
    medium: { tone: 'warning', label: tk('Sedang') },
    low: { tone: 'info', label: tk('Ringan') }
  }

  let stream = $state<HTMLPreElement | null>(null)
  // Ikuti tulisan AI yang sedang mengalir.
  $effect(() => {
    void clone.planText
    if (stream) stream.scrollTop = stream.scrollHeight
  })

  const plan = $derived(clone.plan)
</script>

<Card
  title={t('2. Rencana dari {agent}', { agent: clone.agentLabel })}
  description={t(
    'AI membaca kedua server, memilih yang perlu disalin, mencegah salinan ganda, dan membereskan bentrokan di server baru.'
  )}
>
  {#snippet actions()}
    {#if clone.planning}
      <Button size="sm" variant="ghost" icon="stop" onclick={() => clone.cancelPlan()}>
        {t('Batal')}
      </Button>
    {/if}
  {/snippet}

  {#if clone.planning}
    <div class="flex flex-col gap-2">
      <div class="flex items-center gap-2 text-[13px] text-zinc-300">
        <Spinner size={14} />
        {t('{agent} sedang menganalisis kedua server...', { agent: clone.agentLabel })}
      </div>
      <pre
        bind:this={stream}
        class="max-h-64 min-h-16 overflow-auto rounded-lg border border-border bg-black/30 p-3 font-sans text-[12.5px] leading-relaxed whitespace-pre-wrap text-zinc-300">{clone.planText ||
          t('Menunggu jawaban...')}</pre>
    </div>
  {:else if clone.planError}
    <Alert tone="danger" title={t('Rencana AI gagal disusun')}>
      {clone.planError}
      <div class="mt-2 flex gap-2">
        <Button
          size="sm"
          variant="secondary"
          icon="refresh"
          onclick={() => attempt(() => clone.makePlan())}
        >
          {t('Coba lagi')}
        </Button>
        <Button size="sm" variant="ghost" icon="hand" onclick={() => clone.setWorker('manual')}>
          {t('Pilih sendiri (manual)')}
        </Button>
      </div>
    </Alert>
  {:else if plan}
    <div class="flex flex-col gap-4">
      <div class="flex items-start gap-2.5">
        <Icon name="sparkle" size={16} class="mt-0.5 shrink-0 text-orange-400" />
        <p class="text-[13.5px] leading-relaxed text-zinc-200">
          {plan.summary || t('Rencana siap.')}
        </p>
      </div>

      {#if plan.analysis}
        <details class="group">
          <summary
            class="flex list-none items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300 [&::-webkit-details-marker]:hidden"
          >
            {t('Analisis lengkap')}
            <Icon name="chevronDown" size={12} class="transition-transform group-open:rotate-180" />
          </summary>
          <p class="mt-2 text-[12.5px] leading-relaxed whitespace-pre-line text-zinc-400">
            {plan.analysis}
          </p>
        </details>
      {/if}

      {#if plan.conflicts.length}
        <div>
          <h4 class="mb-2 text-xs font-semibold tracking-wide text-zinc-300 uppercase">
            {t('Bentrokan dan solusinya')}
          </h4>
          <ul class="flex flex-col gap-2">
            {#each plan.conflicts as conflict, i (i)}
              {@const look = SEVERITY[conflict.severity]}
              <li class="rounded-lg border border-border bg-white/[0.02] px-3 py-2.5">
                <div class="flex items-center gap-2">
                  <Badge tone={look.tone}>{t(look.label)}</Badge>
                  <span class="text-[13px] font-medium text-zinc-100">{conflict.title}</span>
                </div>
                {#if conflict.detail}
                  <p class="mt-1 text-xs text-zinc-400">{conflict.detail}</p>
                {/if}
                {#if conflict.resolution}
                  <p class="mt-1 flex gap-1.5 text-xs text-emerald-300/90">
                    <Icon name="check" size={12} class="mt-0.5 shrink-0" />
                    {conflict.resolution}
                  </p>
                {/if}
              </li>
            {/each}
          </ul>
        </div>
      {:else}
        <p class="flex items-center gap-1.5 text-xs text-emerald-400">
          <Icon name="check" size={13} />
          {t('Tidak ada bentrokan dengan isi server baru.')}
        </p>
      {/if}

      {#if plan.rejected.length}
        <Alert tone="warning" title={t('Usulan yang ditolak Seasible')}>
          <ul class="mt-1 flex list-disc flex-col gap-1 pl-4">
            {#each plan.rejected as item, i (i)}
              <li>{item.title}: {item.reason}</li>
            {/each}
          </ul>
        </Alert>
      {/if}

      <div class="flex flex-col gap-2 border-t border-border pt-3">
        <Textarea
          label={t('Ada yang perlu diubah?')}
          placeholder={t('Contoh: jangan salin /home/lama, database di Docker saja, pakai PHP 8.3')}
          rows={2}
          bind:value={clone.instructions}
        />
        <div class="flex justify-end">
          <Button
            size="sm"
            variant="secondary"
            icon="refresh"
            disabled={!clone.instructions.trim()}
            onclick={() => attempt(() => clone.makePlan())}
          >
            {t('Susun ulang rencana')}
          </Button>
        </div>
      </div>
    </div>
  {/if}
</Card>
