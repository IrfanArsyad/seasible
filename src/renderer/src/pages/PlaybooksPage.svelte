<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import Page from '../lib/components/layout/Page.svelte'
  import PlaybookList from '../lib/components/features/playbooks/PlaybookList.svelte'
  import PlaybookNameModal from '../lib/components/features/playbooks/PlaybookNameModal.svelte'
  import { Button, Card, CodeEditor, EmptyState } from '../lib/components/ui'
  import { confirmDialog } from '../lib/stores/confirm.svelte'
  import { clip, providePageContext } from '../lib/stores/page-context.svelte'
  import { playbooks } from '../lib/stores/playbooks.svelte'
  import { router } from '../lib/stores/router.svelte'
  import { runs } from '../lib/stores/runs.svelte'
  import { attempt } from '../lib/utils/action'

  const NEW_TEMPLATE = `- name: Playbook baru
  hosts: all
  become: true
  tasks:
    - name: Contoh task
      ansible.builtin.debug:
        msg: "Halo dari {{ inventory_hostname }}"
`

  let selected = $state<string | null>(null)
  let content = $state('')
  let saved = $state('')
  let saving = $state(false)
  let nameModal = $state<'create' | 'rename' | null>(null)

  const dirty = $derived(content !== saved)

  providePageContext('playbooks', () => [
    `Daftar playbook: ${playbooks.items.map((p) => p.name).join(', ') || 'kosong'}`,
    selected
      ? `File terbuka: ${selected}${dirty ? ' (ada perubahan yang belum disimpan)' : ''}. Isi di editor:\n\`\`\`yaml\n${clip(content)}\n\`\`\``
      : 'Belum ada file yang dibuka.'
  ])

  onMount(async () => {
    await attempt(() => playbooks.load())
    if (!selected && !playbooks.requested && playbooks.items[0]) await open(playbooks.items[0].name)
  })

  // Buka file yang diminta dari luar halaman ini, misalnya tombol "Buka" di chat AI.
  $effect(() => {
    const name = playbooks.requested
    if (!name) return
    playbooks.requested = null
    untrack(() => void open(name))
  })

  // AI mengubah file yang sedang terbuka: muat ulang bila belum ada perubahan di editor.
  $effect(() => {
    const { name, n } = playbooks.externalChange
    if (!n) return
    untrack(() => {
      if (name === selected && !dirty) void open(name)
    })
  })

  async function open(name: string): Promise<void> {
    if (dirty && !(await confirmDiscard())) return
    const file = await attempt(() => playbooks.read(name))
    if (!file) return
    selected = file.name
    content = saved = file.content
  }

  function confirmDiscard(): Promise<boolean> {
    return confirmDialog.ask({
      title: 'Buang perubahan?',
      message: 'Perubahan yang belum disimpan akan hilang.',
      confirmLabel: 'Buang',
      danger: true
    })
  }

  async function save(): Promise<void> {
    if (!selected || !dirty) return
    saving = true
    const ok = await attempt(
      () => playbooks.save({ name: selected!, content }, selected!),
      'Playbook disimpan.'
    )
    saving = false
    if (ok) saved = content
  }

  async function create(name: string): Promise<boolean> {
    const ok = await attempt(
      () => playbooks.save({ name, content: NEW_TEMPLATE }),
      'Playbook dibuat.'
    )
    if (!ok) return false
    selected = name
    content = saved = NEW_TEMPLATE
    return true
  }

  async function rename(name: string): Promise<boolean> {
    if (!selected) return false
    const ok = await attempt(
      () => playbooks.save({ name, content }, selected!),
      'Playbook di-rename.'
    )
    if (!ok) return false
    selected = name
    saved = content
    return true
  }

  async function remove(): Promise<void> {
    if (!selected) return
    const ok = await confirmDialog.ask({
      title: 'Hapus playbook?',
      message: `File ${selected} akan dihapus permanen.`,
      confirmLabel: 'Hapus',
      danger: true
    })
    if (!ok) return
    if (await attempt(() => playbooks.remove(selected!).then(() => true), 'Playbook dihapus.')) {
      selected = null
      content = saved = ''
    }
  }

  function runSelected(): void {
    if (!selected) return
    runs.prefill({ playbook: selected })
    router.go('runs')
  }
</script>

<Page title="Playbooks" description="Tulis dan kelola playbook Ansible." layout="fill">
  {#snippet actions()}
    <Button icon="folder" onclick={() => attempt(() => playbooks.openFolder())}>Buka folder</Button>
    <Button variant="primary" icon="plus" onclick={() => (nameModal = 'create')}>
      Playbook baru
    </Button>
  {/snippet}

  <div class="grid min-h-0 flex-1 grid-cols-[260px_1fr] gap-6">
    <Card padded={false} class="overflow-y-auto">
      <PlaybookList items={playbooks.items} {selected} onselect={open} />
    </Card>

    <Card padded={false} class="min-h-0">
      {#if selected}
        <div class="flex h-full min-h-0 flex-col">
          <div
            class="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-2.5"
          >
            <div class="flex items-center gap-2">
              <span class="font-mono text-xs text-zinc-200">{selected}</span>
              {#if dirty}<span class="text-[11px] text-amber-400">belum disimpan</span>{/if}
            </div>
            <div class="flex gap-2">
              <Button
                size="sm"
                variant="ghost"
                icon="pencil"
                onclick={() => (nameModal = 'rename')}
              >
                Rename
              </Button>
              <Button size="sm" variant="ghost" icon="trash" onclick={remove}>Hapus</Button>
              <Button size="sm" icon="play" onclick={runSelected}>Jalankan</Button>
              <Button
                size="sm"
                variant="primary"
                icon="save"
                loading={saving}
                disabled={!dirty}
                onclick={save}
              >
                Simpan
              </Button>
            </div>
          </div>
          <div class="min-h-0 flex-1 p-3">
            <CodeEditor bind:value={content} onsave={save} />
          </div>
        </div>
      {:else}
        <EmptyState
          icon="file"
          title="Pilih playbook"
          description="Pilih playbook di kiri, atau buat yang baru."
        />
      {/if}
    </Card>
  </div>
</Page>

{#if nameModal === 'create'}
  <PlaybookNameModal
    title="Playbook baru"
    confirmLabel="Buat"
    onsubmit={create}
    onclose={() => (nameModal = null)}
  />
{:else if nameModal === 'rename' && selected}
  <PlaybookNameModal
    title="Rename playbook"
    initialName={selected}
    confirmLabel="Rename"
    onsubmit={rename}
    onclose={() => (nameModal = null)}
  />
{/if}
