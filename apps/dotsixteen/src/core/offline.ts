let registration: ServiceWorkerRegistration | undefined
const buttons = new Set<HTMLButtonElement>()

function showUpdate() {
  const waiting = registration?.waiting
  for (const button of buttons) button.hidden = !waiting || !navigator.serviceWorker.controller
}

/** Keeps the app in the browser, see sw.ts. */
export function keepOffline() {
  // Not while developing: it would keep showing old code.
  if (!import.meta.env.PROD || !navigator.serviceWorker) return
  navigator.serviceWorker.addEventListener('controllerchange', showUpdate)
  navigator.serviceWorker.register('/sw.js').then((worker) => {
    registration = worker
    const watch = () => {
      worker.installing?.addEventListener('statechange', showUpdate)
      showUpdate()
    }
    worker.addEventListener('updatefound', watch)
    watch()
  }).catch(() => {})
}

export function checkForUpdate() {
  registration?.update().catch(() => {})
}

export function offerUpdate(button: HTMLButtonElement, save: () => Promise<boolean>) {
  buttons.add(button)
  showUpdate()
  button.addEventListener('click', async () => {
    const waiting = registration?.waiting
    if (!waiting || button.disabled) return
    button.disabled = true
    if (!(await save())) {
      button.disabled = false
      return
    }
    if (navigator.serviceWorker.controller === waiting) {
      location.reload()
      return
    }
    const reload = () => location.reload()
    navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true })
    const abandoned = () => {
      if (waiting.state !== 'redundant') return
      navigator.serviceWorker.removeEventListener('controllerchange', reload)
      button.disabled = false
      showUpdate()
    }
    waiting.addEventListener('statechange', abandoned)
    if (waiting.state === 'redundant') abandoned()
    else waiting.postMessage('update')
  })
}
