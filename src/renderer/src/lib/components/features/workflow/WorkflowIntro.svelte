<script lang="ts">
  import { tk } from '@shared/i18n'
  import { t } from '../../../i18n/index.svelte'
  import { ai } from '../../../stores/ai.svelte'
  import { provisioning } from '../../../stores/provisioning.svelte'
  import { workflows } from '../../../stores/workflows.svelte'
  import { attempt } from '../../../utils/action'
  import { formatDateTime } from '../../../utils/format'
  import { HUE_TILE } from '../../../utils/hues'
  import { WORKFLOW_TEMPLATES } from '../../../utils/workflow-templates'
  import { Button, Card, Icon } from '../../ui'

  interface Props {
    /** Mulai dari workflow kosong, atau tutup halaman awal ini. */
    onclose: () => void
    /** Tanya dulu bila ada perubahan yang belum disimpan. */
    confirmLeave: () => Promise<boolean>
  }

  let { onclose, confirmLeave }: Props = $props()

  const STEPS = [
    {
      title: tk('Pilih langkahnya'),
      text: tk('Ambil contoh di bawah, susun sendiri, atau minta AI.')
    },
    {
      title: tk('Isi yang ditandai kuning'),
      text: tk('Misalnya nama domain. Sisanya sudah terisi.')
    },
    {
      title: tk('Jalankan, lalu pilih servernya'),
      text: tk('Bisa simulasi dulu tanpa mengubah server.')
    }
  ]

  async function useTemplate(index: number): Promise<void> {
    if (!(await confirmLeave())) return
    workflows.useTemplate(WORKFLOW_TEMPLATES[index], provisioning.catalog)
    onclose()
  }

  async function open(id: string): Promise<void> {
    if (id === workflows.currentId) return onclose()
    if (await confirmLeave()) await attempt(() => workflows.open(id))
  }

  async function blank(): Promise<void> {
    if (!workflows.isEmpty) {
      if (!(await confirmLeave())) return
      workflows.newWorkflow()
    }
    onclose()
  }

  function askAi(): void {
    ai.panelOpen = true
    onclose()
  }
</script>

<div class="absolute inset-0 z-20 overflow-y-auto bg-base">
  <div class="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-6">
    <div class="flex items-start justify-between gap-4">
      <div>
        <h1 class="text-lg font-semibold tracking-tight text-zinc-50">Workflow</h1>
        <p class="mt-1 text-[13px] text-zinc-500">
          {t(
            'Beberapa langkah yang dijalankan berurutan di server. Susun sekali, pakai berulang kali.'
          )}
        </p>
      </div>
      {#if !workflows.isEmpty}
        <Button size="icon-sm" variant="ghost" icon="x" tooltip={t('Tutup')} onclick={onclose} />
      {/if}
    </div>

    <ol class="grid gap-3 sm:grid-cols-3">
      {#each STEPS as step, i (step.title)}
        <li class="flex gap-2.5 rounded-xl border border-border bg-card p-3.5 shadow-card">
          <span
            class="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary-500 text-[11px] font-semibold text-on-primary"
          >
            {i + 1}
          </span>
          <div>
            <p class="text-[13px] font-medium text-zinc-100">{t(step.title)}</p>
            <p class="mt-0.5 text-xs leading-relaxed text-zinc-500">{t(step.text)}</p>
          </div>
        </li>
      {/each}
    </ol>

    {#if workflows.list.length}
      <Card title={t('Workflow tersimpan')} padded={false}>
        <ul class="max-h-64 divide-y divide-border overflow-y-auto">
          {#each workflows.list as item (item.id)}
            <li>
              <button
                type="button"
                class="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/[0.03]"
                onclick={() => open(item.id)}
              >
                <Icon name="workflow" size={15} class="shrink-0 text-primary-400" />
                <span class="min-w-0 flex-1 truncate text-[13px] font-medium text-zinc-100">
                  {item.name}
                </span>
                <span class="shrink-0 text-[11px] text-zinc-500">
                  {formatDateTime(item.updatedAt)}
                </span>
                <Icon name="chevronRight" size={14} class="shrink-0 text-zinc-500" />
              </button>
            </li>
          {/each}
        </ul>
      </Card>
    {/if}

    <Card title={t('Buat baru dari contoh')} padded={false}>
      {#snippet actions()}
        <Button size="sm" icon="bot" onclick={askAi}>{t('Minta AI buatkan')}</Button>
        <Button size="sm" icon="plus" onclick={blank}>{t('Mulai kosong')}</Button>
      {/snippet}
      <div class="divide-y divide-border">
        {#each WORKFLOW_TEMPLATES as template, i (template.id)}
          <button
            type="button"
            class="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/[0.03]"
            onclick={() => useTemplate(i)}
          >
            <span
              class={[
                'flex size-8 shrink-0 items-center justify-center rounded-md',
                HUE_TILE[template.hue]
              ]}
            >
              <Icon name={template.icon} size={15} />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block text-[13px] font-medium text-zinc-100">{t(template.title)}</span>
              <span class="block truncate text-xs text-zinc-500">{t(template.description)}</span>
            </span>
            <span class="hidden text-[11px] text-zinc-500 sm:block">
              {t('{n} langkah', { n: template.steps.length })}
            </span>
            <Icon name="chevronRight" size={14} class="text-zinc-500" />
          </button>
        {/each}
      </div>
    </Card>
  </div>
</div>
