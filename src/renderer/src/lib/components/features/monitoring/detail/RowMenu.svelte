<script lang="ts">
  import { DropdownMenu, Icon, Spinner, type MenuItem } from '../../../ui'

  /** Tombol titik tiga di ujung baris tabel, dengan daftar aksi. */
  let {
    items,
    label,
    busy = false
  }: { items: MenuItem[]; label: string; busy?: boolean } = $props()
</script>

<DropdownMenu {items}>
  {#snippet trigger(props)}
    <button
      {...props}
      type="button"
      aria-label={label}
      disabled={busy}
      class="inline-flex size-7 items-center justify-center rounded-md text-zinc-500 transition-colors outline-none hover:bg-white/[0.06] hover:text-zinc-100 focus-visible:ring-[3px] focus-visible:ring-ring disabled:opacity-60 state-open:bg-white/[0.06] state-open:text-zinc-100"
    >
      {#if busy}<Spinner size={13} />{:else}<Icon name="more" size={14} />{/if}
    </button>
  {/snippet}
</DropdownMenu>
