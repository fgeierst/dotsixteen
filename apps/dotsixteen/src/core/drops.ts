/** Files may be dropped anywhere. Without this the browser would leave the app to show them. */
export function acceptDrops(onFiles: (files: File[]) => void) {
  const dropping = (kind: string | false) => {
    if (kind === false) document.documentElement.removeAttribute('data-dropping')
    else document.documentElement.setAttribute('data-dropping', kind)
  }
  const isExternalFiles = (e: DragEvent) =>
    !!e.dataTransfer?.types.includes('Files') && !e.dataTransfer.types.includes('application/x-dot16-file')
  const kindOf = (e: DragEvent) => {
    const items = [...(e.dataTransfer?.items ?? [])].filter((i) => i.kind === 'file')
    if (!items.length) return ''
    if (items.every((i) => i.type === 'image/jpeg' || i.type === 'image/svg+xml')) return 'image'
    if (items.some((i) => i.type === 'text/html')) return 'html'
    return ''
  }
  addEventListener('dragover', (e) => {
    if (!isExternalFiles(e)) return
    e.preventDefault()
    dropping(kindOf(e))
  })
  addEventListener('dragleave', (e) => e.relatedTarget ?? dropping(false))
  addEventListener('drop', (e) => {
    dropping(false)
    if (!isExternalFiles(e)) return
    const files = [...(e.dataTransfer?.files ?? [])]
    if (!files.length) return
    e.preventDefault()
    onFiles(files)
  })
}
