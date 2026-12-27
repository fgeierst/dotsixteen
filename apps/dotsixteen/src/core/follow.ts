// The preview tab: only the result, live, for as long as an editor in this browser has the dot open.
// Loaded on demand.
import { openChannel, VIEW, type Message } from './mirror'
import { createPreview } from '@dotsixteen/dot/preview'
import { find } from './ui'
import css from './follow.css?inline'

/** How long an editor gets to answer. A later answer still works. */
const PATIENCE = 500

const NO_EDITOR = `<style>${css}</style><main class="no-editor"><h1>This preview needs its editor</h1>
<p>It shows a dot while that is open in another tab of this browser. To share a dot, use “Copy link” in the editor.</p>
<a class="key ink" href="./">New dot</a></main>`

let pixel: OffscreenCanvasRenderingContext2D | undefined

/**
 * What the browser shows around the page, see tint.ts: here the background of the dot. That can be anything: drawing it
 * on white, which is what is behind a dot, leaves an opaque color, and white for what is none.
 */
function tintAsDot(color = '') {
  pixel ??= new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!
  for (const fill of ['#fff', color]) {
    pixel.fillStyle = fill
    pixel.fillRect(0, 0, 1, 1)
  }
  const [r, g, b] = pixel.getImageData(0, 0, 1, 1).data
  find<HTMLMetaElement>('[name=theme-color]').content = document.body.style.background = `rgb(${r}, ${g}, ${b})`
}

export function follow(host: HTMLElement, id: string) {
  // Nothing of the app, which index.html has hidden.
  host.innerHTML = ''
  host.hidden = false
  let channel: BroadcastChannel
  let preview: ReturnType<typeof createPreview> | undefined
  /** The question that is still open. */
  let asked = ''

  const ask = () => channel.postMessage({ hello: (asked = crypto.randomUUID()) } satisfies Message)
  const setTitle = (title: string) => {
    document.title = `${title || 'Untitled'} · Preview`
  }

  const onMessage = ({ data }: MessageEvent<Message>) => {
    if ('render' in data) {
      // An answer to another preview, or a second one: two editors may have this dot open.
      if (data.to && data.to !== asked) return
      asked = ''
      setTitle(data.render.title)
      if (preview) preview.prepare()
      else {
        clearTimeout(timer)
        if (host.childElementCount) document.ariaNotify(`Now showing ${data.render.title || 'Untitled'}`)
        host.innerHTML = '<main class="preview"></main>'
        preview = createPreview(host.firstElementChild as HTMLElement, ask, { onBackground: tintAsDot })
      }
      preview.render(data.render)
    } else if ('moved' in data) {
      channel.close()
      history.replaceState(null, '', `#${VIEW}=${data.moved}`)
      connect(data.moved)
    } else if (!preview) return
    else if ('title' in data) setTitle(data.title)
    else if ('patch' in data) {
      preview.prepare()
      // Still loading, or the dot has left its page: start over with what the editor shows.
      if (!preview.update(data.patch.css, data.patch.html)) ask()
    }
  }
  const connect = (id: string) => {
    channel = openChannel(id)
    channel.onmessage = onMessage
    ask()
  }

  document.title = 'Preview · dotsixteen'
  const timer = setTimeout(() => {
    host.innerHTML = NO_EDITOR
    document.ariaNotify('This preview needs its editor')
  }, PATIENCE)
  connect(id)
  // Another link pasted into this tab only changes the hash.
  addEventListener('hashchange', () => location.reload())
}
