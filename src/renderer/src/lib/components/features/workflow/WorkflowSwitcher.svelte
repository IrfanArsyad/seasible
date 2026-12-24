<script lang="ts">
  import { Popover } from 'bits-ui'
  import { t } from '../../../i18n/index.svelte'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { workflows } from '../../../stores/workflows.svelte'
  import { attempt } from '../../../utils/action'
  import { formatDateTime } from '../../../utils/format'
  import { Button, Icon } from '../../ui'
  import { popoverClass } from '../../ui/styles'

  /** Tanya dulu bila ada perubahan yang belum disimpan. */
  let { confirmLeave }: { confirmLeave: () => Promise<boolean> } = $props()

  let open = $state(false)
  let query = $state('')

  const items = $derived(
    workflows.list.filter((w) => w.name.toLowerCase().includes(query.trim().toLowerCase()))
  )

  async function choose(id: string): Promise<void> {
    if (id && id === workflows.currentId) {
      open = false
      return
    }
    if (!(await confirmLeave())) return
    open = false
    if (id === '') workflows.newWorkflow()
    else await attempt(() => workflows.open(id))
  }

  async function remove(id: string, name: string): Promise<void> {
    const ok = await confirmDialog.ask({
      title: t('Hapus workflow?'),
      message: t(
        'Workflow "{name}" akan dihapus permanen. Riwayat run-nya tetap ada di halaman Runs.',
        { name }
      ),
      confirmLabel: t('Hapus'),
      danger: true
    })
    if (ok) await attempt(() => workflows.remove(id), t('Workflow "{name}" dihapus.', { name }))
  }
</script>

<Popover.Root bind:open onOpenChange={(value) => value && (query = '')}>
  <Popover.Trigger
    aria-label={t('Kelola workflow')}
    class="flex h-8 shrink-0 items-center gap-2 rounded-md border border-input bg-field px-2.5 text-[13px] text-zinc-300 transition-colors outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring state-open:bg-muted"
  >
    <Icon name="workflow" size={15} class="text-primary-400" />
    <span class="hidden @3xl:inline">Workflow</span>
    {#if workflows.list.length}
      <span class="rounded bg-white/[0.06] px-1 text-[11px] text-zinc-500 tabular-nums">
        {workflows.list.length}
      </span>
    {/if}
    <Icon name="chevronUpDown" size={13} class="text-zinc-500" />
  </Popover.Trigger>
  <Popover.Portal>
    <Popover.Content
      align="start"
      sideOffset={6}
      class={[popoverClass, 'flex w-80 flex-col gap-1 p-1.5']}
    >
      <div class="relative">
        <Icon
          name="search"
          size={13}
          class="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-zinc-500"
        />
        <!-- svelte-ignore a11y_autofocus -->
        <input
          autofocus
          bind:value={query}
          placeholder={t('Cari workflow')}
          class="h-8 w-full rounded-md border border-input bg-field pr-2 pl-8 text-[13px] text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-primary-500/60"
        />
      </div>

      <button
        type="button"
        class="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-primary-400 hover:bg-white/[0.06]"
        onclick={() => choose('')}
      >
        <Icon name="plus" size={14} />{t('Workflow baru')}
      </button>

      <div class="my-0.5 h-px bg-border"></div>

      <ul class="flex max-h-80 flex-col overflow-y-auto">
        {#each items as item (item.id)}
          {@const current = item.id === workflows.currentId}
          <li
            class={[
              'group flex items-center gap-1 rounded-md pr-1 transition-colors',
              current ? 'bg-primary-500/10' : 'hover:bg-white/[0.05]'
            ]}
          >
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left outline-none"
              onclick={() => choose(item.id)}
            >
              <Icon
                name={current ? 'check' : 'workflow'}
                size={14}
                class={current ? 'text-primary-400' : 'text-zinc-500'}
              />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-[13px] text-zinc-100">{item.name}</span>
                <span class="block truncate text-[11px] text-zinc-500">
                  {t('{n} langkah', { n: item.stepCount })} · {formatDateTime(item.updatedAt)}
                </span>
              </span>
            </button>
            <Button
              size="icon-sm"
              variant="ghost"
              icon="trash"
              tooltip={t('Hapus workflow')}
              aria-label={t('Hapus workflow {name}', { name: item.name })}
              class="opacity-60 group-hover:opacity-100 hover:bg-red-500/10 hover:text-red-400"
              onclick={() => remove(item.id, item.name)}
            />
          </li>
        {:else}
          <li class="px-2 py-4 text-center text-xs text-zinc-500">
            {workflows.list.length
              ? t('Tidak ada yang cocok.')
              : t('Belum ada workflow tersimpan.')}
          </li>
        {/each}
      </ul>
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>
