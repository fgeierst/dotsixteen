/** Files may be dropped anywhere. Without this the browser would leave the app to show them. */
export function acceptDrops(onFile: (file: File) => void) {
  const dropping = (on: boolean) => document.documentElement.toggleAttribute('data-dropping', on)
  addEventListener('dragover', (e) => {
    if (!e.dataTransfer?.types.includes('Files')) return
    e.preventDefault()
    dropping(true)
  })
  addEventListener('dragleave', (e) => e.relatedTarget ?? dropping(false))
  addEventListener('drop', (e) => {
    dropping(false)
    const file = e.dataTransfer?.files[0]
    if (!file) return
    e.preventDefault()
    onFile(file)
  })
}
