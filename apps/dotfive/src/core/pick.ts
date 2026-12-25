/** Kept, because a browser may drop an input that nothing refers to while its dialog is open. */
let input: HTMLInputElement

export function pickFile(onFile: (file: File) => void) {
  input = document.createElement('input')
  input.type = 'file'
  input.accept = '.html,.htm,text/html'
  input.onchange = () => input.files![0] && onFile(input.files![0])
  input.click()
}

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
