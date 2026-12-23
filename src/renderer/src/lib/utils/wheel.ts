/** Jarak gulir untuk satu langkah. Satu takik roda mouse (100/120) selalu melewatinya. */
const STEP = 30
/** Perkiraan tinggi baris, untuk perangkat yang melaporkan gulir dalam baris. */
const LINE = 40

/**
 * Gulir jadi langkah zoom: 1 (perbesar), -1 (perkecil), atau 0. Cubitan trackpad datang sebagai
 * banyak gulir kecil; tanpa dikumpulkan dulu, ukuran huruf melompat ke batasnya.
 */
export function wheelZoom(): (event: Pick<WheelEvent, 'deltaY' | 'deltaMode'>) => number {
  let total = 0
  return ({ deltaY, deltaMode }) => {
    const delta = deltaMode === 0 ? deltaY : deltaY * LINE
    if (total * delta < 0) total = 0
    total += delta
    if (Math.abs(total) < STEP) return 0
    const step = total < 0 ? 1 : -1
    total = 0
    return step
  }
}
