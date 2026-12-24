<script lang="ts">
  import { onDestroy, tick } from 'svelte'
  import type { RecipeMeta, WorkflowNodeData } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { workflows, type FlowNode, type WorkflowChain } from '../../../stores/workflows.svelte'
  import { Alert, Button, Icon, Modal } from '../../ui'
  import ServerSelect from '../inventory/ServerSelect.svelte'
  import StepCard from './StepCard.svelte'
  import StepPicker from './StepPicker.svelte'

  /** Workflow sebagai daftar dari atas ke bawah. Isinya sama dengan yang tampil di Canvas. */

  /** Tujuan langkah yang sedang dipilih di dialog: alur dan posisi sesudah langkah mana. */
  let adding = $state<{ lane: string; after?: string } | null>(null)

  const lanes = $derived(workflows.lanes)
  const firstProblem = $derived(
    lanes.flatMap((l) => l.steps).find((step) => workflows.problems[step.id])
  )
  const problemCount = $derived(Object.keys(workflows.problems).length)

  function pick(recipe: RecipeMeta): void {
    if (!adding) return
    workflows.addStep(adding.lane, workflows.recipeData(recipe), adding.after)
    adding = null
  }

  /** Riwayat tepat sesudah penghapusan terakhir; berubah begitu ada perubahan lain. */
  let removal = $state.raw<string[] | null>(null)

  /** Hapus tanpa bertanya, tetapi bisa langsung dibatalkan dari notifikasinya. */
  function withUndo(message: string, action: () => void): void {
    workflows.commitHistory()
    action()
    workflows.commitHistory()
    const mark = workflows.past
    removal = mark
    toast.undoable(message, t('Urungkan'), () => {
      workflows.commitHistory()
      // Perubahan yang dibuat setelahnya tidak boleh ikut terhapus.
      if (workflows.past === mark) workflows.undo()
    })
  }

  // Sesudah ada perubahan lain, atau halaman ditinggalkan, tawaran membatalkan sudah basi.
  $effect(() => {
    if (!removal || workflows.past === removal) return
    toast.dismissUndoable()
    removal = null
  })
  onDestroy(() => {
    if (removal) toast.dismissUndoable()
  })

  function removeStep(step: FlowNode): void {
    withUndo(t('Langkah "{name}" dihapus.', { name: t(step.data.label) }), () =>
      workflows.removeNode(step.id)
    )
  }

  function removeLane(lane: WorkflowChain): void {
    withUndo(t('Alur "{name}" dihapus.', { name: t(lane.label) }), () =>
      workflows.removeLane(lane.id)
    )
  }

  let list = $state<HTMLElement | null>(null)

  async function addLane(): Promise<void> {
    workflows.addLane()
    await tick()
    const lane = [...(list?.querySelectorAll('[data-lane]') ?? [])].at(-1)
    lane?.scrollIntoView({ behavior: 'smooth' })
  }

  const attachTargets = (step: FlowNode): { label: string; onselect: () => void }[] =>
    lanes.map((lane, i) => ({
      label: t('Alur {n}: {name}', { n: i + 1, name: t(lane.label) }),
      onselect: () => workflows.attachStep(lane.id, step.id)
    }))

  /** Alur lain yang ikut mendapat langkah baru, karena langkah sebelumnya dipakai bersama. */
  const sharing = $derived(adding ? workflows.lanesSharing(adding.lane, adding.after) : [])

  const duplicate = (lane: WorkflowChain, step: FlowNode): string =>
    workflows.addStep(lane.id, step.data as WorkflowNodeData, step.id)
</script>

<div class="h-full overflow-y-auto bg-base">
  <div bind:this={list} class="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-6">
    {#if firstProblem}
      <Alert tone="warning" title={t('{n} langkah perlu diisi dulu', { n: problemCount })}>
        {t('Isi bagian yang ditandai kuning, lalu workflow siap dijalankan.')}
        {#snippet action()}
          <Button size="sm" onclick={() => workflows.reveal(firstProblem.id)}>
            {t('Lengkapi')}
          </Button>
        {/snippet}
      </Alert>
    {/if}

    {#each lanes as lane, laneIndex (lane.id)}
      <section
        class="rounded-xl border border-border bg-card shadow-card"
        aria-label={t(lane.label)}
        data-lane
      >
        <header
          class="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-3"
        >
          <div class="min-w-40 flex-1">
            <h2 class="text-sm font-semibold text-zinc-50">
              {lanes.length > 1
                ? t('Server tujuan, alur {n}', { n: laneIndex + 1 })
                : t('Server tujuan')}
            </h2>
            <p class="mt-0.5 text-xs text-zinc-500">
              {t('Boleh dikosongkan: Seasible akan bertanya setiap kali dijalankan.')}
            </p>
          </div>
          <div class="w-60">
            <ServerSelect
              value={lane.limit}
              onchange={(limit) => workflows.setTarget(lane.id, limit)}
            />
          </div>
          {#if lanes.length > 1}
            <Button
              size="icon-sm"
              variant="ghost"
              icon="trash"
              tooltip={t('Hapus alur ini')}
              onclick={() => removeLane(lane)}
            />
          {/if}
        </header>

        <div class="flex flex-col gap-3 p-4">
          <p class="text-xs text-zinc-500">
            {#if !lane.steps.length}
              {t('Belum ada langkah. Tambahkan yang mau dikerjakan di server.')}
            {:else if lane.linear}
              {t('Dijalankan dari atas ke bawah. Klik langkah untuk mengubah isinya.')}
            {:else}
              {t('Alur ini bercabang, jadi urutannya diatur di Canvas.')}
              <button
                type="button"
                class="font-medium text-primary-400 hover:underline"
                onclick={() => workflows.setView('canvas')}
              >
                {t('Buka Canvas')}
              </button>
            {/if}
          </p>

          {#if lane.steps.length}
            <ol class="flex flex-col gap-2">
              {#each lane.steps as step, i (step.id)}
                <StepCard
                  node={step}
                  order={i + 1}
                  onup={lane.linear && i > 0
                    ? () => workflows.moveStep(lane.id, step.id, -1)
                    : undefined}
                  ondown={lane.linear && i < lane.steps.length - 1
                    ? () => workflows.moveStep(lane.id, step.id, 1)
                    : undefined}
                  oninsert={lane.linear
                    ? () => (adding = { lane: lane.id, after: step.id })
                    : undefined}
                  onduplicate={lane.linear ? () => duplicate(lane, step) : undefined}
                  onremove={() => removeStep(step)}
                />
              {/each}
            </ol>
          {/if}

          <Button
            icon="plus"
            variant={lane.steps.length ? 'secondary' : 'primary'}
            class="w-fit"
            onclick={() => (adding = { lane: lane.id })}
          >
            {t('Tambah langkah')}
          </Button>
        </div>
      </section>
    {/each}

    {#if workflows.orphans.length}
      <section class="rounded-xl border border-amber-500/40 bg-card shadow-card">
        <header class="border-b border-border px-4 py-3">
          <h2 class="text-sm font-semibold text-zinc-50">{t('Belum tersambung')}</h2>
          <p class="mt-0.5 text-xs text-zinc-500">
            {t('Langkah ini tidak akan dijalankan sampai dimasukkan ke alur.')}
          </p>
        </header>
        <ul class="flex flex-col gap-2 p-4">
          {#each workflows.orphans as step (step.id)}
            <StepCard node={step} attach={attachTargets(step)} onremove={() => removeStep(step)} />
          {/each}
        </ul>
      </section>
    {/if}

    <button
      type="button"
      class="flex w-fit items-center gap-2 rounded-md px-2 py-1 text-xs text-zinc-500 transition-colors hover:bg-white/[0.04] hover:text-zinc-200"
      onclick={addLane}
    >
      <Icon name="plus" size={13} />
      {t('Tambah alur untuk server lain (langkah berbeda)')}
    </button>
  </div>
</div>

<Modal
  bind:open={() => adding !== null, (value) => !value && (adding = null)}
  title={t('Tambah langkah')}
  description={t('Pilih yang mau dikerjakan di server.')}
>
  {#if sharing.length}
    <Alert tone="warning" class="mb-3">
      {t(
        'Langkah sebelumnya juga dipakai alur lain, jadi langkah baru ikut berjalan di: {names}. Untuk cabang terpisah, pakai Canvas.',
        { names: sharing.map((lane) => t(lane.label)).join(', ') }
      )}
    </Alert>
  {/if}
  <div class="-mx-3 flex h-[min(26rem,60vh)] flex-col">
    <StepPicker onpick={pick} />
  </div>
</Modal>
