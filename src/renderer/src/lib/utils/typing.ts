/** True bila pengguna sedang mengetik di form, editor, atau dialog, jadi pintasan dilewati. */
export function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  return Boolean(
    el?.closest?.('input, textarea, select, [contenteditable="true"], .cm-editor, [role="dialog"]')
  )
}
