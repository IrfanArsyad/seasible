<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { router } from '../../../stores/router.svelte'
  import { runs } from '../../../stores/runs.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { workflows } from '../../../stores/workflows.svelte'
  import { attempt } from '../../../utils/action'
  import { keys } from '../../../utils/platform'
  import { Badge, Button, DropdownMenu, Tabs, type MenuItem } from '../../ui'
  import YamlPreviewModal from '../provisioning/YamlPreviewModal.svelte'
  import RunStatusBadge from '../runs/RunStatusBadge.svelte'
  import RunWorkflowModal from './RunWorkflowModal.svelte'
  import WorkflowSwitcher from './WorkflowSwitcher.svelte'

  /** Tanya dulu bila ada perubahan yang belum disimpan. */
  let { confirmLeave }: { confirmLeave: () => Promise<boolean> } = $props()

  let previewYaml = $state<string | null>(null)
  let busy = $state<'save' | 'run' | null>(null)
  let choosing = $state(false)

  /** Workflow yang masih kosong belum punya apa pun untuk disimpan atau dijalankan. */
  const editing = $derived(!workflows.guideVisible || !workflows.isEmpty)

  async function save(): Promise<void> {
    busy = 'save'
    await attempt(() => workflows.save(), t('Workflow disimpan.'))
    busy = null
  }

  async function preview(): Promise<void> {
    const yaml = await attempt(() => workflows.preview())
    if (yaml !== undefined) previewYaml = yaml
  }

  /** Server selalu dipilih atau dikonfirmasi di dialog; tidak pernah langsung ke semua server. */
  async function run(): Promise<void> {
    if (!workflows.chains.length) {
      toast.error(t('Tambahkan minimal satu langkah dulu.'))
      return
    }
    await attempt(() => workflows.check())
    const [first, ...others] = workflows.chains
    const incomplete = first.steps.find((s) => workflows.problems[s.id])
    if (!others.length && incomplete) {
      toast.error(
        t('Lengkapi dulu langkah "{name}".', { name: t(incomplete.data.label) }),
        workflows.problems[incomplete.id]
      )
      workflows.reveal(incomplete.id)
      return
    }
    choosing = true
  }

  async function start(limits: Record<string, string>): Promise<void> {
    busy = 'run'
    await attempt(
      () => workflows.run(limits),
      workflows.checkMode ? t('Simulasi dimulai.') : t('Workflow dijalankan.')
    )
    busy = null
  }

  async function remove(): Promise<void> {
    if (!workflows.currentId) return
    const ok = await confirmDialog.ask({
      title: t('Hapus workflow?'),
      message: t('Workflow "{name}" akan dihapus permanen.', { name: workflows.name }),
      confirmLabel: t('Hapus'),
      danger: true
    })
    if (ok) await attempt(() => workflows.remove(workflows.currentId!), t('Workflow dihapus.'))
  }

  function openLog(): void {
    if (!workflows.activeRun) return
    runs.selectedId = workflows.activeRun.id
    router.go('runs')
  }

  const menu = $derived.by((): MenuItem[] => [
    {
      label: t('Panduan dan contoh workflow'),
      icon: 'info',
      onselect: () => (workflows.guide = 'open')
    },
    { label: t('Lihat YAML hasil kompilasi'), icon: 'eye', onselect: () => void preview() },
    ...(workflows.currentId
      ? ([
          { separator: true },
          {
            label: t('Hapus workflow'),
            icon: 'trash',
            danger: true,
            onselect: () => void remove()
          }
        ] satisfies MenuItem[])
      : [])
  ])
</script>

<header
  class="@container flex min-h-14 shrink-0 flex-wrap items-center gap-2 border-b border-border bg-background px-3 py-2 sm:px-4"
>
  <WorkflowSwitcher {confirmLeave} />

  {#if editing}
    <input
      class="h-8 min-w-24 flex-1 truncate rounded-md border border-transparent bg-transparent px-2 text-[15px] font-semibold text-zinc-50 transition-colors outline-none hover:border-border focus:border-input focus:bg-white/[0.03]"
      bind:value={workflows.name}
      aria-label={t('Nama workflow')}
      placeholder={t('Nama workflow')}
    />

    {#if workflows.dirty}
      <span class="hidden @2xl:inline-flex">
        <Badge tone="warning" dot>{t('Belum disimpan')}</Badge>
      </span>
      <span
        class="size-2 shrink-0 rounded-full bg-amber-400 @2xl:hidden"
        title={t('Belum disimpan')}
      ></span>
    {/if}

    {#if workflows.activeRun}
      <button
        type="button"
        class="flex shrink-0 items-center gap-2 rounded-md px-1.5 py-1 transition-colors hover:bg-white/[0.04]"
        onclick={openLog}
        title={t('Lihat log run')}
      >
        <RunStatusBadge status={workflows.activeRun.status} />
        <span class="hidden text-xs text-zinc-400 @3xl:inline">{t('Lihat log')}</span>
      </button>
    {/if}

    <div class="shrink-0">
      <Tabs
        tabs={[
          { id: 'steps', label: t('Langkah') },
          { id: 'canvas', label: 'Canvas' }
        ]}
        bind:active={() => workflows.view, (view) => workflows.setView(view)}
      />
    </div>

    <div class="ml-auto flex shrink-0 items-center gap-2">
      <DropdownMenu items={menu}>
        {#snippet trigger(props)}
          <Button
            {...props}
            size="icon-sm"
            variant="ghost"
            icon="more"
            aria-label={t('Menu workflow')}
          />
        {/snippet}
      </DropdownMenu>
      <Button
        size="sm"
        icon="save"
        tooltip={t('Simpan ({keys})', { keys: keys('Ctrl+S') })}
        loading={busy === 'save'}
        onclick={save}
      >
        <span class="hidden @3xl:inline">{t('Simpan')}</span>
      </Button>
      <Button
        size="sm"
        variant="primary"
        icon="play"
        loading={busy === 'run' || workflows.running}
        onclick={run}
      >
        {workflows.running ? t('Berjalan') : t('Jalankan')}
      </Button>
    </div>
  {/if}
</header>

<svelte:window
  onkeydown={(event) => {
    if (editing && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault()
      void save()
    }
  }}
/>

<RunWorkflowModal
  bind:open={choosing}
  onrun={(limits) => void start(limits)}
  onfix={(id) => workflows.reveal(id)}
/>

{#if previewYaml !== null}
  <YamlPreviewModal yaml={previewYaml} onclose={() => (previewYaml = null)} />
{/if}
