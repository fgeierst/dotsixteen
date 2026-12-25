// The preview tab: only the result, live, for as long as an editor in this browser has the dot open.
// Loaded on demand. It must not import from the entry, which is inlined in the page, so that hands over what is needed.
import type { Message, openChannel } from './mirror'
import type { createPreview } from '@dotsixteen/dot/preview'
import css from './follow.css?inline'

/** How long an editor gets to answer. A later answer still works. */
const PATIENCE = 500

const NO_EDITOR = `<style>${css}</style><main class="no-editor"><h1>This preview needs its editor</h1>
<p>It shows a dot while that is open in another tab of this browser. To share a dot, use “Copy link” in the editor.</p>
<a class="key dark" href="./">New dot</a></main>`

export function follow(host: HTMLElement, id: string, tools: { openChannel: typeof openChannel; createPreview: typeof createPreview; param: string }) {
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
        preview = tools.createPreview(host.firstElementChild as HTMLElement, ask)
      }
      preview.render(data.render)
    } else if ('moved' in data) {
      channel.close()
      history.replaceState(null, '', `#${tools.param}=${data.moved}`)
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
    channel = tools.openChannel(id)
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
