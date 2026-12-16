<script lang="ts" module>
  export interface Column {
    key: string
    label: string
    class?: string
  }
</script>

<script lang="ts" generics="T">
  import type { Snippet } from 'svelte'

  interface Props {
    rows: T[]
    columns: Column[]
    rowKey: (row: T) => string
    cell: Snippet<[row: T, column: Column]>
    empty?: Snippet
    /** Baris lebih rapat, untuk tabel padat di panel detail. */
    dense?: boolean
  }

  let { rows, columns, rowKey, cell, empty, dense = false }: Props = $props()
</script>

{#if rows.length === 0 && empty}
  {@render empty()}
{:else}
  <div class="overflow-x-auto">
    <table class="w-full text-left text-sm">
      <thead>
        <tr class="border-b border-border">
          {#each columns as column (column.key)}
            <th
              class={[
                'font-medium whitespace-nowrap text-zinc-500',
                dense ? 'h-8 px-3 text-[11px]' : 'h-9 px-4 text-xs',
                column.class
              ]}
            >
              {column.label}
            </th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each rows as row (rowKey(row))}
          <tr
            class="group/row border-b border-border transition-colors last:border-0 hover:bg-white/[0.02]"
          >
            {#each columns as column (column.key)}
              <td
                class={[
                  'align-middle',
                  dense ? 'h-9 px-3 text-[13px] whitespace-nowrap' : 'h-11 px-4',
                  column.class
                ]}
              >
                {@render cell(row, column)}
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}
