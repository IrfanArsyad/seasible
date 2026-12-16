/** MIME type untuk drag-and-drop node dari palette ke canvas. */
export const DRAG_TYPE = 'application/x-seasible-node'

export type PaletteDragPayload = { kind: 'target' } | { kind: 'recipe'; recipeId: string }

/** Ukuran kira-kira kartu node, dipakai untuk penempatan dan memusatkan viewport. */
export const NODE_SIZE = { width: 240, height: 64 } as const
