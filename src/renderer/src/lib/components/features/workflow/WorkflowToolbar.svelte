<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { router } from '../../../stores/router.svelte'
  import { runs } from '../../../stores/runs.svelte'
  import { workflows } from '../../../stores/workflows.svelte'
  import { attempt } from '../../../utils/action'
  import { keys } from '../../../utils/platform'
  import { Badge, Button, Switch } from '../../ui'
  import YamlPreviewModal from '../provisioning/YamlPreviewModal.svelte'
  import RunStatusBadge from '../runs/RunStatusBadge.svelte'
  import RunChainsModal from './RunChainsModal.svelte'
  import WorkflowSwitcher from './WorkflowSwitcher.svelte'

  let previewYaml = $state<string | null>(null)
  let busy = $state<'save' | 'preview' | 'run' | null>(null)
  let picking = $state(false)
  let pickInitial = $state<string[]>([])

  async function confirmLeave(): Promise<boolean> {
    if (!workflows.dirty) return true
    return confirmDialog.ask({
      title: t('Buang perubahan?'),
      message: t('Workflow ini punya perubahan yang belum disimpan.'),
      confirmLabel: t('Buang'),
      danger: true
    })
  }

  async function save(): Promise<void> {
    busy = 'save'
    await attempt(() => workflows.save(), t('Workflow disimpan.'))
    busy = null
  }

  async function preview(): Promise<void> {
    busy = 'preview'
    const yaml = await attempt(() => workflows.preview())
    busy = null
    if (yaml !== undefined) previewYaml = yaml
  }

  async function run(): Promise<void> {
    // Lebih dari satu jalur: pengguna memilih jalur mana yang dijalankan.
    if (workflows.chains.length > 1) {
      pickInitial = workflows.chainsOfSelection()
      picking = true
      return
    }
    const ok = await confirmDialog.ask({
      title: t('Jalankan workflow?'),
      message: workflows.checkMode
        ? t('Workflow "{name}" akan dijalankan dalam check mode (simulasi).', {
            name: workflows.name
          })
        : t('Workflow "{name}" akan dijalankan.', { name: workflows.name }),
      confirmLabel: t('Jalankan')
    })
    if (!ok) return
    await start()
  }

  async function start(targets?: string[]): Promise<void> {
    busy = 'run'
    const message =
      targets && targets.length > 1
        ? t('{n} jalur dijalankan.', { n: targets.length })
        : t('Workflow dijalankan.')
    await attempt(() => workflows.run(targets), message)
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
</script>

<header
  class="@container flex h-14 shrink-0 items-center gap-2 overflow-hidden border-b border-border bg-background px-3 sm:px-4"
>
  <WorkflowSwitcher {confirmLeave} />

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
    <span class="size-2 shrink-0 rounded-full bg-amber-400 @2xl:hidden" title={t('Belum disimpan')}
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
      <span class="hidden text-xs text-zinc-400 @4xl:inline">{t('Lihat log')}</span>
    </button>
  {/if}

  <div class="mx-1 hidden h-6 w-px bg-white/[0.08] @xl:block"></div>

  <div class="hidden shrink-0 @4xl:block">
    <Switch label="Check mode" bind:checked={workflows.checkMode} />
  </div>
  <div class="shrink-0 @4xl:hidden">
    <Switch label="Check mode" hideLabel bind:checked={workflows.checkMode} />
  </div>

  <Button
    size="icon-sm"
    variant="ghost"
    icon="info"
    tooltip={t('Panduan dan contoh workflow')}
    onclick={() => (workflows.guide = workflows.guideVisible ? 'closed' : 'open')}
  />
  <Button
    size="sm"
    variant="ghost"
    icon="eye"
    tooltip={t('Lihat YAML hasil kompilasi')}
    loading={busy === 'preview'}
    onclick={preview}
  >
    <span class="hidden @4xl:inline">YAML</span>
  </Button>
  {#if workflows.currentId}
    <Button
      size="icon-sm"
      variant="ghost"
      icon="trash"
      tooltip={t('Hapus workflow')}
      onclick={remove}
    />
  {/if}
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
</header>

<svelte:window
  onkeydown={(event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault()
      void save()
    }
  }}
/>

<RunChainsModal
  bind:open={picking}
  initial={pickInitial}
  onrun={(targets) => void start(targets)}
/>

{#if previewYaml !== null}
  <YamlPreviewModal yaml={previewYaml} onclose={() => (previewYaml = null)} />
{/if}
