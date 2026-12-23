<script lang="ts">
  import { t } from '../../i18n/index.svelte'
  import logoMark from '../../../assets/logo-mark.png'
  import { layout } from '../../stores/layout.svelte'
  import { isMac, keys } from '../../utils/platform'
  import AiButton from '../features/ai/AiButton.svelte'
  import Icon from '../ui/Icon.svelte'
  import Kbd from '../ui/Kbd.svelte'
  import Tooltip from '../ui/Tooltip.svelte'
  import LanguageToggle from './LanguageToggle.svelte'
  import ThemeToggle from './ThemeToggle.svelte'
</script>

<!--
  Bilah judul aplikasi. Seluruh bilah bisa diseret untuk memindah jendela; tombol di dalamnya
  dikecualikan. Ruang kanan disisakan untuk tombol minimize/maximize/close milik Windows
  (Window Controls Overlay), di macOS ruang kiri untuk tombol lampu lalu lintas.
-->
<header
  class={[
    'relative flex h-10 shrink-0 items-center gap-1 border-b border-border bg-background [-webkit-app-region:drag]',
    isMac ? 'pl-20' : 'pl-3'
  ]}
  style:padding-right="calc(100% - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100%) + 8px)"
>
  <div class="flex items-center gap-2 pr-1">
    <img
      src={logoMark}
      alt=""
      class="size-[18px] rounded-[5px] ring-1 ring-border"
      draggable="false"
    />
    <span class="text-[13px] font-semibold tracking-tight text-zinc-50">Seasible</span>
  </div>
  <Tooltip
    content={layout.collapsed
      ? t('Lebarkan sidebar ({keys})', { keys: keys('Ctrl+B') })
      : t('Ciutkan sidebar ({keys})', { keys: keys('Ctrl+B') })}
  >
    {#snippet trigger(props)}
      <button
        {...props}
        type="button"
        onclick={() => layout.toggleSidebar()}
        class="flex size-7 items-center justify-center rounded-md text-zinc-500 transition-colors outline-none [-webkit-app-region:no-drag] hover:bg-white/[0.06] hover:text-zinc-200 focus-visible:ring-[3px] focus-visible:ring-ring"
        aria-label={layout.collapsed ? t('Lebarkan sidebar') : t('Ciutkan sidebar')}
      >
        <Icon name="panelLeft" size={15} />
      </button>
    {/snippet}
  </Tooltip>

  <button
    type="button"
    onclick={() => layout.openCommand()}
    class="absolute top-1/2 left-1/2 flex h-7 w-[min(440px,38vw)] -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-md border border-input px-2.5 text-[12.5px] text-zinc-500 transition-colors outline-none [-webkit-app-region:no-drag] hover:border-white/20 hover:text-zinc-300 focus-visible:ring-[3px] focus-visible:ring-ring"
    aria-label={t('Cari')}
  >
    <Icon name="search" size={14} />
    <span class="flex-1 truncate text-left">{t('Cari halaman, server, dan perintah…')}</span>
    <Kbd>{keys('Ctrl K')}</Kbd>
  </button>

  <div class="ml-auto flex items-center gap-0.5 [-webkit-app-region:no-drag]">
    <AiButton />
    <LanguageToggle />
    <ThemeToggle />
  </div>
</header>
