<script lang="ts">
  import type { AiMemoryNote } from '@shared/types'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { inventory } from '../../../stores/inventory.svelte'
  import { memory } from '../../../stores/memory.svelte'
  import { attempt } from '../../../utils/action'
  import { formatRelative } from '../../../utils/format'
  import { Badge, Button, EmptyState, Input, Modal, Select, Spinner, Textarea } from '../../ui'

  let { open = $bindable(false) }: { open?: boolean } = $props()

  const GENERAL = '__umum__'

  let query = $state('')
  let saving = $state(false)
  /** Catatan yang sedang disunting; id kosong berarti catatan baru. */
  let draft = $state<{ id?: string; host: string; text: string } | null>(null)

  $effect(() => {
    if (!open) return
    void attempt(() => memory.load())
    if (!inventory.hosts.length) void attempt(() => inventory.load())
  })

  const hostOptions = $derived([
    { value: GENERAL, label: 'Umum (semua server)' },
    ...inventory.hosts.map((h) => ({ value: h.name, label: h.name, description: h.address }))
  ])

  const groups = $derived.by(() => {
    const q = query.trim().toLowerCase()
    const notes = q
      ? memory.notes.filter((n) => `${n.host ?? ''} ${n.text}`.toLowerCase().includes(q))
      : memory.notes
    const byHost: Record<string, AiMemoryNote[]> = {}
    for (const n of notes) (byHost[n.host ?? ''] ??= []).push(n)
    return Object.entries(byHost).sort(([a], [b]) =>
      a === '' ? -1 : b === '' ? 1 : a.localeCompare(b)
    )
  })

  function create(): void {
    draft = { host: GENERAL, text: '' }
  }

  function edit(note: AiMemoryNote): void {
    draft = { id: note.id, host: note.host ?? GENERAL, text: note.text }
  }

  async function save(): Promise<void> {
    if (!draft) return
    saving = true
    const input = {
      id: draft.id,
      host: draft.host === GENERAL ? null : draft.host,
      text: draft.text
    }
    const ok = await attempt(() => memory.save(input))
    saving = false
    if (ok) draft = null
  }

  async function remove(note: AiMemoryNote): Promise<void> {
    const yes = await confirmDialog.ask({
      title: 'Hapus catatan?',
      message: `"${note.text.slice(0, 120)}" tidak akan diingat asisten lagi.`,
      confirmLabel: 'Hapus',
      danger: true
    })
    if (yes) await attempt(() => memory.remove(note.id))
  }
</script>

<Modal
  bind:open
  title="Memori asisten"
  description="Fakta yang diingat asisten lintas percakapan, misalnya lokasi aplikasi, port, cara deploy, dan aturan Anda. Dengan memori, asisten tidak perlu mengecek ulang hal yang sama, jadi lebih hemat token."
  size="lg"
>
  <div class="flex h-[min(60vh,600px)] min-h-0 flex-col gap-3">
    <div class="flex gap-2">
      <Input bind:value={query} icon="search" placeholder="Cari catatan…" class="flex-1" />
      <Button icon="plus" variant="soft" onclick={create}>Catatan baru</Button>
    </div>

    {#if draft}
      <div class="flex flex-col gap-3 rounded-lg border border-primary-500/40 p-3">
        <Select label="Berlaku untuk" bind:value={draft.host} options={hostOptions} />
        <Textarea
          label="Catatan"
          bind:value={draft.text}
          rows={3}
          placeholder="Aplikasi kasir ada di /var/www/kasir, dijalankan oleh PM2 di port 3001."
          hint="Satu fakta, singkat. Jangan tulis password atau token."
        />
        <div class="flex justify-end gap-2">
          <Button variant="ghost" onclick={() => (draft = null)}>Batal</Button>
          <Button variant="primary" icon="save" loading={saving} onclick={save}>Simpan</Button>
        </div>
      </div>
    {/if}

    <div class="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
      {#if !memory.loaded}
        <div class="flex justify-center py-6"><Spinner /></div>
      {:else if !memory.notes.length && !draft}
        <div class="py-8">
          <EmptyState
            icon="brain"
            title="Belum ada yang diingat"
            description="Asisten menyimpan fakta penting sendiri saat bekerja. Anda juga bisa menambah catatan, misalnya aturan seperti “aplikasi X tidak boleh dipasang di server Y”."
          />
        </div>
      {:else}
        {#each groups as [host, notes] (host)}
          <p class="px-1 pt-2 pb-1 text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
            {host || 'Umum'} · {notes.length}
          </p>
          {#each notes as note (note.id)}
            <div class="group flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-white/[0.04]">
              <p class="min-w-0 flex-1 text-[13px] leading-snug text-zinc-200">{note.text}</p>
              <Badge tone={note.source === 'ai' ? 'primary' : 'neutral'}>
                {note.source === 'ai' ? 'AI' : 'Anda'}
              </Badge>
              <div
                class="flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100"
              >
                <Button
                  size="icon"
                  variant="ghost"
                  icon="pencil"
                  aria-label="Ubah catatan"
                  onclick={() => edit(note)}
                />
                <Button
                  size="icon"
                  variant="ghost"
                  icon="trash"
                  aria-label="Hapus catatan"
                  onclick={() => remove(note)}
                />
              </div>
            </div>
          {/each}
        {/each}
      {/if}

      {#if memory.facts.length}
        <p class="px-1 pt-4 pb-1 text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
          Pengenalan server tersimpan · berlaku 12 jam
        </p>
        {#each memory.facts as f (f.host)}
          <div
            class="flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-white/[0.04]"
          >
            <span class="font-medium text-zinc-200">{f.host}</span>
            <span class="min-w-0 flex-1 truncate text-zinc-500">{f.summary}</span>
            <span class="shrink-0 text-[11.5px] text-zinc-500">{formatRelative(f.at)}</span>
            <Button
              size="sm"
              variant="ghost"
              icon="refresh"
              onclick={() => attempt(() => memory.forgetFacts(f.host))}
            >
              Pindai ulang
            </Button>
          </div>
        {/each}
      {/if}
    </div>
  </div>
</Modal>
