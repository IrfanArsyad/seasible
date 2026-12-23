<script lang="ts">
  import { tk } from '@shared/i18n'
  import { t } from '../../../i18n/index.svelte'
  import { ai } from '../../../stores/ai.svelte'
  import { provisioning } from '../../../stores/provisioning.svelte'
  import { workflows } from '../../../stores/workflows.svelte'
  import { HUE_TEXT, HUE_TILE } from '../../../utils/hues'
  import { WORKFLOW_TEMPLATES } from '../../../utils/workflow-templates'
  import { Button, Icon } from '../../ui'

  /** `onclose`: mulai dari canvas kosong (atau tutup panduan). */
  let { onclose }: { onclose: () => void } = $props()

  const FLOW = [
    { icon: 'server', label: 'Server', hint: tk('tujuan'), hue: 'mint' },
    { icon: 'refresh', label: 'Update', hint: tk('langkah 1'), hue: 'sky' },
    { icon: 'globe', label: 'Nginx', hint: tk('langkah 2'), hue: 'emerald' },
    { icon: 'lock', label: 'SSL', hint: tk('langkah 3'), hue: 'lime' }
  ] as const

  const POINTS = [
    {
      title: tk('Node Server = tujuan'),
      text: tk(
        'Pilih satu host, group, atau semua server. Satu workflow boleh punya beberapa node Server untuk server yang berbeda.'
      )
    },
    {
      title: tk('Langkah berurutan mengikuti panah'),
      text: tk(
        'Paket (Nginx, Docker, database, VPN...) atau aksi sendiri: perintah bash, tulis file, git clone, restart service.'
      )
    },
    {
      title: tk('Simpan, lalu jalankan kapan saja'),
      text: tk(
        'Nyalakan Check mode untuk simulasi dulu. Saat berjalan, status tiap node menyala hijau atau merah.'
      )
    }
  ]

  function useTemplate(index: number): void {
    workflows.useTemplate(WORKFLOW_TEMPLATES[index], provisioning.catalog)
    onclose()
  }

  function askAi(): void {
    ai.panelOpen = true
    onclose()
  }
</script>

<div class="absolute inset-0 z-20 overflow-y-auto bg-base/85 backdrop-blur-sm">
  <div class="mx-auto flex max-w-3xl flex-col gap-5 px-6 py-8">
    <div class="rounded-xl border border-border bg-card p-6 shadow-popover">
      <div class="flex items-start justify-between gap-4">
        <div>
          <h2 class="text-base font-semibold text-zinc-50">
            {t('Workflow: urutan langkah yang bisa dipakai ulang')}
          </h2>
          <p class="mt-1 text-[13px] text-zinc-500">
            {t(
              'Susun sekali, jalankan berulang kali ke server mana pun. Bedanya dengan Paket & Firewall: workflow disimpan, bisa mencampur paket dengan perintah sendiri, dan bisa menyasar beberapa server dalam satu alur.'
            )}
          </p>
        </div>
        <Button size="icon-sm" variant="ghost" icon="x" tooltip={t('Tutup')} onclick={onclose} />
      </div>

      <!-- Contoh alur -->
      <div class="mt-5 flex flex-wrap items-center gap-2">
        {#each FLOW as node, i (node.label)}
          {#if i > 0}<Icon name="chevronRight" size={14} class="text-zinc-600" />{/if}
          <div
            class={[
              'flex items-center gap-2 rounded-lg border px-3 py-2',
              i === 0 ? 'border-primary-500/30 bg-primary-500/10' : 'border-border bg-white/[0.03]'
            ]}
          >
            <Icon name={node.icon} size={14} class={HUE_TEXT[node.hue]} />
            <span class="text-xs font-medium text-zinc-100">{node.label}</span>
            <span class="text-[11px] text-zinc-500">{t(node.hint)}</span>
          </div>
        {/each}
      </div>

      <ol class="mt-5 grid gap-3 sm:grid-cols-3">
        {#each POINTS as point, i (point.title)}
          <li class="flex gap-2.5">
            <span
              class="flex size-5 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[11px] font-semibold text-zinc-300"
            >
              {i + 1}
            </span>
            <div>
              <p class="text-[13px] font-medium text-zinc-100">{t(point.title)}</p>
              <p class="mt-0.5 text-xs leading-relaxed text-zinc-500">{t(point.text)}</p>
            </div>
          </li>
        {/each}
      </ol>
    </div>

    <div class="rounded-xl border border-border bg-card shadow-popover">
      <div class="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
        <p class="text-sm font-semibold text-zinc-100">{t('Mulai dari contoh')}</p>
        <div class="flex gap-2">
          <Button size="sm" icon="bot" onclick={askAi}>{t('Minta AI buatkan')}</Button>
          <Button size="sm" variant="ghost" icon="plus" onclick={onclose}>
            {t('Canvas kosong')}
          </Button>
        </div>
      </div>
      <div class="divide-y divide-border">
        {#each WORKFLOW_TEMPLATES as template, i (template.id)}
          <button
            type="button"
            class="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-white/[0.03]"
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
    </div>
  </div>
</div>
