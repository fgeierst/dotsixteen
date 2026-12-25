// Connects an editor to the preview tabs of its dot, which show only the result.
// A BroadcastChannel only reaches tabs of this site in this browser. So a preview link holds
// no code: sent to someone else it shows nothing, and cannot pass off a stranger's page as ours.
import type { Dot } from '@dotsixteen/dot/dot'

export type Message =
  /** From a preview: send me the dot. `from` tells the answer apart from those to other previews. */
  | { hello: string }
  /** Run this. For all previews, or for the one that asked. */
  | { render: Dot; to?: string }
  /** Patch this into the running page. */
  | { patch: Pick<Dot, 'css'> & Partial<Dot> }
  | { title: string }
  /** The editor went on in a fork. */
  | { moved: string }

export const VIEW = 'view'
export const openChannel = (id: string) => new BroadcastChannel(`dot:${id}`)

export function createMirror(id: string) {
  let channel: BroadcastChannel
  /** What previews show now: the dot as it last ran, with the patches since. */
  let shown: Dot | undefined
  const send = (message: Message) => channel.postMessage(message)
  const connect = (id: string) => {
    channel = openChannel(id)
    channel.onmessage = ({ data }: MessageEvent<Message>) => {
      if ('hello' in data && shown) send({ render: shown, to: data.hello })
    }
  }
  connect(id)

  return {
    render: (dot: Dot) => send({ render: (shown = dot) }),
    update(css: string, html?: string) {
      if (!shown) return // The first render brings it.
      const patch = html === undefined ? { css } : { css, html }
      shown = { ...shown, ...patch }
      send({ patch })
    },
    title(title: string) {
      if (shown) shown = { ...shown, title }
      send({ title })
    },
    move(id: string) {
      send({ moved: id })
      channel.close()
      connect(id)
    },
  }
}
