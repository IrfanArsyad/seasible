<script lang="ts">
  import { tk } from '@shared/i18n'
  import { t } from '../../i18n/index.svelte'
  import { Command, Dialog } from 'bits-ui'
  import { layout } from '../../stores/layout.svelte'
  import { router, type PageId } from '../../stores/router.svelte'
  import { workflows } from '../../stores/workflows.svelte'
  import { attempt } from '../../utils/action'
  import { keys } from '../../utils/platform'
  import Icon, { type IconName } from '../ui/Icon.svelte'
  import Kbd from '../ui/Kbd.svelte'
  import { overlayClass } from '../ui/styles'
  import { NAV_ITEMS } from './nav'

  interface Action {
    id: string
    label: string
    icon: IconName
    keywords?: string[]
    run: () => void | Promise<void>
  }

  const actions: Action[] = [
    {
      id: 'new-workflow',
      label: tk('Buat workflow baru'),
      icon: 'plus',
      keywords: ['canvas', 'n8n'],
      run: () => {
        workflows.newWorkflow()
        router.go('workflow')
      }
    },
    {
      id: 'db',
      label: tk('Kelola user database'),
      icon: 'users',
      keywords: ['postgres', 'mysql', 'mariadb'],
      run: () => router.go('database')
    },
    {
      id: 'install',
      label: tk('Pasang paket ke server'),
      icon: 'package',
      keywords: ['nginx', 'node', 'php', 'firewall'],
      run: () => router.go('provisioning')
    },
    {
      id: 'sidebar',
      label: tk('Ciutkan / lebarkan sidebar'),
      icon: 'panelLeft',
      keywords: ['ctrl b'],
      run: () => layout.toggleSidebar()
    }
  ]

  $effect(() => {
    if (layout.commandOpen) void workflows.loadList().catch(() => undefined)
  })

  function run(task: () => void | Promise<void>): void {
    layout.commandOpen = false
    void attempt(async () => task())
  }

  function go(page: PageId): void {
    run(() => router.go(page))
  }

  const itemClass =
    'flex h-9 cursor-default items-center gap-3 rounded-md px-2.5 text-sm text-zinc-300 outline-none select-none data-selected:bg-white/[0.07] data-selected:text-zinc-50'
  const headingClass =
    'px-2.5 pt-3 pb-1.5 text-[11px] font-medium tracking-wide text-zinc-500 uppercase'
</script>

<Dialog.Root bind:open={layout.commandOpen}>
  <Dialog.Portal>
    <Dialog.Overlay class={overlayClass} />
    <Dialog.Content
      class={[
        'fixed top-[18%] left-1/2 z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-popover shadow-popover outline-none',
        'state-open:animate-in state-open:fade-in-0 state-open:zoom-in-95 state-open:slide-in-from-top-2',
        'state-closed:animate-out state-closed:fade-out-0 state-closed:zoom-out-95'
      ]}
    >
      <Dialog.Title class="sr-only">{t('Cari perintah')}</Dialog.Title>
      <Command.Root class="flex flex-col" loop>
        <div class="flex items-center gap-2 border-b border-border px-4">
          <Icon name="search" size={16} class="text-zinc-500" />
          <Command.Input
            placeholder={t('Cari halaman, workflow, atau aksi...')}
            class="h-12 flex-1 bg-transparent text-sm text-zinc-100 outline-none placeholder:text-zinc-500"
          />
          <Dialog.Close
            class="flex h-7 items-center gap-1.5 rounded-md border border-input px-2 text-xs text-zinc-400 outline-none hover:bg-muted hover:text-zinc-100 focus-visible:ring-[3px] focus-visible:ring-ring"
            aria-label={t('Tutup')}
          >
            {t('Tutup')}
            <Kbd>Esc</Kbd>
          </Dialog.Close>
        </div>
        <Command.List class="max-h-[min(60vh,420px)] overflow-y-auto p-2">
          <Command.Viewport>
            <Command.Empty class="py-10 text-center text-sm text-zinc-500">
              {t('Tidak ada hasil.')}
            </Command.Empty>

            <Command.Group>
              <Command.GroupHeading class={headingClass}>{t('Halaman')}</Command.GroupHeading>
              <Command.GroupItems>
                {#each NAV_ITEMS as item (item.id)}
                  <Command.Item
                    value={`page-${item.id}`}
                    keywords={[item.label, item.description, t(item.label), t(item.description)]}
                    onSelect={() => go(item.id)}
                    class={itemClass}
                  >
                    <Icon name={item.icon} size={15} class="text-zinc-400" />
                    <span class="flex-1">{t(item.label)}</span>
                    <span class="text-xs text-zinc-500">{t(item.description)}</span>
                  </Command.Item>
                {/each}
              </Command.GroupItems>
            </Command.Group>

            <Command.Group>
              <Command.GroupHeading class={headingClass}>{t('Aksi')}</Command.GroupHeading>
              <Command.GroupItems>
                {#each actions as action (action.id)}
                  <Command.Item
                    value={`action-${action.id}`}
                    keywords={[action.label, t(action.label), ...(action.keywords ?? [])]}
                    onSelect={() => run(action.run)}
                    class={itemClass}
                  >
                    <Icon name={action.icon} size={15} class="text-zinc-400" />
                    <span class="flex-1">{t(action.label)}</span>
                  </Command.Item>
                {/each}
              </Command.GroupItems>
            </Command.Group>

            {#if workflows.list.length > 0}
              <Command.Group>
                <Command.GroupHeading class={headingClass}>Workflow</Command.GroupHeading>
                <Command.GroupItems>
                  {#each workflows.list as item (item.id)}
                    <Command.Item
                      value={`workflow-${item.id}`}
                      keywords={[item.name, 'workflow']}
                      onSelect={() =>
                        run(async () => {
                          router.go('workflow')
                          await workflows.open(item.id)
                        })}
                      class={itemClass}
                    >
                      <Icon name="workflow" size={15} class="text-zinc-400" />
                      <span class="flex-1 truncate">{item.name}</span>
                    </Command.Item>
                  {/each}
                </Command.GroupItems>
              </Command.Group>
            {/if}
          </Command.Viewport>
        </Command.List>
        <div
          class="flex items-center gap-4 border-t border-border px-4 py-2 text-[11px] text-zinc-500"
        >
          <span class="flex items-center gap-1.5"><Kbd>↑</Kbd><Kbd>↓</Kbd> {t('pilih')}</span>
          <span class="flex items-center gap-1.5"><Kbd>Enter</Kbd> {t('buka')}</span>
          <span class="ml-auto flex items-center gap-1.5"><Kbd>{keys('Ctrl B')}</Kbd> sidebar</span>
        </div>
      </Command.Root>
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>
