<script lang="ts">
  import type { AiChatSummary } from '@shared/types'
  import { ai } from '../../../stores/ai.svelte'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { attempt } from '../../../utils/action'
  import { Button, EmptyState, Icon } from '../../ui'

  /** `onpick`: dipanggil setelah percakapan dibuka (panel menutup daftarnya). */
  let { onpick }: { onpick?: () => void } = $props()

  let query = $state('')

  const groups = $derived.by(() => {
    const q = query.trim().toLowerCase()
    const items = q ? ai.history.filter((h) => h.title.toLowerCase().includes(q)) : ai.history
    const now = new Date()
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    const day = 86_400_000
    const order = ['Hari ini', 'Kemarin', '7 hari terakhir', 'Lebih lama']
    const buckets: Record<string, AiChatSummary[]> = {}
    for (const item of items) {
      const t = new Date(item.updatedAt).getTime()
      const label =
        t >= midnight
          ? order[0]
          : t >= midnight - day
            ? order[1]
            : t >= midnight - 7 * day
              ? order[2]
              : order[3]
      ;(buckets[label] ??= []).push(item)
    }
    return order.filter((l) => buckets[l]).map((label) => ({ label, items: buckets[label] }))
  })

  async function pick(id: string): Promise<void> {
    await attempt(() => ai.open(id))
    onpick?.()
  }

  async function remove(item: AiChatSummary): Promise<void> {
    const ok = await confirmDialog.ask({
      title: 'Hapus percakapan?',
      message: `"${item.title}" dihapus dari riwayat di komputer ini.`,
      confirmLabel: 'Hapus',
      danger: true
    })
    if (ok) await attempt(() => ai.remove(item.id))
  }

  function fresh(): void {
    ai.reset()
    onpick?.()
  }
</script>

<div class="flex h-full min-h-0 flex-col">
  <div class="flex flex-col gap-2 p-2">
    <Button icon="plus" class="w-full justify-start" disabled={ai.busy} onclick={fresh}>
      Percakapan baru
    </Button>
    <label
      class="flex h-8 items-center gap-2 rounded-md border border-input bg-field px-2.5 text-zinc-500 focus-within:border-primary-500/60"
    >
      <Icon name="search" size={13} />
      <input
        bind:value={query}
        placeholder="Cari percakapan"
        aria-label="Cari percakapan"
        class="min-w-0 flex-1 bg-transparent text-[13px] text-zinc-100 outline-none placeholder:text-zinc-500"
      />
    </label>
  </div>

  <div class="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
    {#each groups as group (group.label)}
      <p class="px-2 pt-3 pb-1 text-[11px] font-medium text-zinc-500">{group.label}</p>
      {#each group.items as item (item.id)}
        {@const current = item.id === ai.currentId}
        <div
          class={[
            'group flex items-center rounded-md transition-colors',
            current ? 'bg-white/[0.08] text-zinc-50' : 'text-zinc-300 hover:bg-white/[0.04]'
          ]}
        >
          <button
            type="button"
            class="min-w-0 flex-1 truncate px-2.5 py-1.5 text-left text-[13px] outline-none disabled:cursor-not-allowed"
            title={item.title}
            disabled={ai.busy && !current}
            onclick={() => pick(item.id)}
          >
            {item.title}
          </button>
          <button
            type="button"
            aria-label={`Hapus ${item.title}`}
            class="mr-1 flex size-6 shrink-0 items-center justify-center rounded text-zinc-500 opacity-0 group-hover:opacity-100 hover:bg-white/[0.08] hover:text-red-400 focus-visible:opacity-100"
            disabled={ai.busy && current}
            onclick={() => remove(item)}
          >
            <Icon name="trash" size={12} />
          </button>
        </div>
      {/each}
    {:else}
      <EmptyState
        compact
        icon="clock"
        title={query ? 'Tidak ditemukan' : 'Belum ada riwayat'}
        description={query
          ? 'Coba kata lain.'
          : 'Percakapan tersimpan otomatis di komputer ini dan bisa dilanjutkan kapan saja.'}
      />
    {/each}
  </div>
</div>
