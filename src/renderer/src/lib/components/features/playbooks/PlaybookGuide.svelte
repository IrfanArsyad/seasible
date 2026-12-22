<script lang="ts">
  import { GUIDE, PLAYBOOK_SKELETON, type AnsibleSnippet } from '../../../editor/ansible'
  import { Button, Icon } from '../../ui'

  /**
   * Panel panduan di samping editor: struktur playbook, modul populer yang bisa disisipkan
   * dengan sekali klik, variabel/Jinja, dan tips. Potongan kode masuk di bawah baris kursor.
   */
  let { oninsert, onclose }: { oninsert: (text: string) => void; onclose: () => void } = $props()

  let query = $state('')
  let openSection = $state<string | null>(GUIDE[0].title)

  const words = $derived(query.toLowerCase().split(/\s+/).filter(Boolean))
  const matches = (item: AnsibleSnippet): boolean =>
    words.every((w) => `${item.label} ${item.info}`.toLowerCase().includes(w))
  const sections = $derived(
    GUIDE.map((s) => ({ ...s, items: s.items.filter(matches) })).filter((s) => s.items.length)
  )

  const VARIABLES: [string, string][] = [
    ['{{ inventory_hostname }}', 'Nama host di Inventory'],
    ['{{ ansible_default_ipv4.address }}', 'IP utama server'],
    ['{{ ansible_distribution }}', 'Nama OS, mis. Ubuntu'],
    ['{{ ansible_memtotal_mb }}', 'Total RAM (MB)'],
    ['{{ item }}', 'Item saat ini di dalam loop'],
    ['{{ hasil.stdout }}', 'Output task yang di-register'],
    ["{{ var | default('x') }}", 'Nilai cadangan bila variabel kosong']
  ]

  async function copy(text: string): Promise<void> {
    await navigator.clipboard.writeText(text)
  }
</script>

<aside class="flex h-full min-h-0 w-72 shrink-0 flex-col border-l border-border bg-card">
  <header class="flex items-center gap-2 border-b border-border px-3 py-2.5">
    <Icon name="book" size={15} class="text-sky-400" />
    <p class="flex-1 text-[13px] font-semibold text-zinc-50">Panduan</p>
    <Button size="icon-sm" variant="ghost" icon="x" tooltip="Tutup panduan" onclick={onclose} />
  </header>

  <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
    <section class="flex flex-col gap-2">
      <p class="text-[11px] font-medium tracking-wide text-zinc-500 uppercase">Struktur</p>
      <div
        class="rounded-md border border-border bg-[var(--code-bg)] p-2.5 font-mono text-[11px] leading-relaxed"
      >
        <p>
          <span class="text-[var(--code-punct)]">-</span>
          <span class="text-[var(--code-key)]">name</span>:
          <span class="font-semibold text-[var(--code-task)]">Judul play</span>
        </p>
        <p>
          &nbsp; <span class="text-[var(--code-key)]">hosts</span>:
          <span class="text-[var(--code-value)]">all</span>
          <span class="text-[var(--code-comment)] italic"># server tujuan</span>
        </p>
        <p>
          &nbsp; <span class="text-[var(--code-key)]">become</span>:
          <span class="text-[var(--code-number)]">true</span>
          <span class="text-[var(--code-comment)] italic"># sebagai root</span>
        </p>
        <p>&nbsp; <span class="text-[var(--code-key)]">tasks</span>:</p>
        <p>
          &nbsp; &nbsp; <span class="text-[var(--code-punct)]">-</span>
          <span class="text-[var(--code-key)]">name</span>:
          <span class="font-semibold text-[var(--code-task)]">Langkah</span>
        </p>
        <p>
          &nbsp; &nbsp; &nbsp; <span class="font-semibold text-[var(--code-module)]">
            ansible.builtin.apt
          </span>:
        </p>
        <p>
          &nbsp; &nbsp; &nbsp; &nbsp; <span class="text-[var(--code-key)]">name</span>:
          <span class="text-[var(--code-value)]">nginx</span>
        </p>
      </div>
      <Button size="sm" icon="plus" onclick={() => oninsert(PLAYBOOK_SKELETON)}>
        Sisipkan kerangka playbook
      </Button>
    </section>

    <section class="flex flex-col gap-2">
      <p class="text-[11px] font-medium tracking-wide text-zinc-500 uppercase">Modul & pola</p>
      <div class="flex h-8 items-center gap-2 rounded-md border border-input px-2.5">
        <Icon name="search" size={13} class="text-zinc-500" />
        <input
          bind:value={query}
          placeholder="Cari: apt, file, loop…"
          aria-label="Cari panduan"
          class="min-w-0 flex-1 bg-transparent text-[12.5px] text-zinc-100 outline-none placeholder:text-zinc-500"
        />
      </div>
      {#each sections as section (section.title)}
        {@const expanded = words.length > 0 || openSection === section.title}
        <div class="overflow-hidden rounded-md border border-border">
          <button
            type="button"
            class="flex w-full items-center gap-2 px-2.5 py-2 text-left text-[12.5px] font-medium text-zinc-200 hover:bg-white/[0.03]"
            aria-expanded={expanded}
            onclick={() => (openSection = openSection === section.title ? null : section.title)}
          >
            <Icon name={section.icon} size={13} class="text-zinc-400" />
            <span class="flex-1">{section.title}</span>
            <span class="text-[11px] text-zinc-500">{section.items.length}</span>
            <Icon
              name="chevronDown"
              size={13}
              class={['text-zinc-500 transition-transform', expanded && 'rotate-180']}
            />
          </button>
          {#if expanded}
            <ul class="divide-y divide-border border-t border-border">
              {#each section.items as item (item.label)}
                <li class="group flex items-start gap-2 px-2.5 py-2">
                  <div class="min-w-0 flex-1">
                    <p
                      class="truncate font-mono text-[11.5px] font-semibold text-[var(--code-module)]"
                    >
                      {item.label}
                    </p>
                    <p class="mt-0.5 text-[11.5px] leading-snug text-zinc-500">{item.info}</p>
                  </div>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    icon="plus"
                    tooltip="Sisipkan di bawah kursor"
                    onclick={() => oninsert(item.task)}
                  />
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {:else}
        <p class="py-2 text-center text-xs text-zinc-500">Tidak ada yang cocok.</p>
      {/each}
    </section>

    <section class="flex flex-col gap-1.5">
      <p class="text-[11px] font-medium tracking-wide text-zinc-500 uppercase">Variabel & Jinja</p>
      {#each VARIABLES as [code, info] (code)}
        <button
          type="button"
          title="Klik untuk menyalin"
          onclick={() => copy(code)}
          class="flex flex-col items-start rounded-md px-2 py-1 text-left hover:bg-white/[0.04]"
        >
          <code class="bg-transparent p-0 text-[11px] text-[var(--code-jinja)]">{code}</code>
          <span class="text-[11px] text-zinc-500">{info}</span>
        </button>
      {/each}
    </section>

    <section class="flex flex-col gap-1.5 text-[11.5px] leading-relaxed text-zinc-400">
      <p class="text-[11px] font-medium tracking-wide text-zinc-500 uppercase">Tips</p>
      <p>• Indentasi YAML memakai 2 spasi; garis tipis vertikal membantu meluruskan.</p>
      <p>• Ketik nama modul atau kunci lalu pilih saran (Ctrl+Spasi untuk memunculkan).</p>
      <p>
        • Perintah yang hanya membaca: tambahkan <code class="text-[11px]">
          changed_when: false
        </code>.
      </p>
      <p>• Coba dulu dengan Check mode di halaman Runs sebelum menjalankan sungguhan.</p>
      <p>• Simpan cepat dengan Ctrl+S; cari dengan Ctrl+F.</p>
    </section>
  </div>
</aside>
