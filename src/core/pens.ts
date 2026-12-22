// The pens edited in this browser, in localStorage:
//   pens         a small index, newest first, so that listing does not read every pen
//   pen:<id>     what the link holds
//   undo:<id>    its undo steps
// A tab knows its pen by the id in history.state, which survives a reload and Back.
export type Entry = { id: string; title: string; time: number; size: number }

const INDEX = 'pens'
const LIMIT = 50

/** Storage may be blocked or full. The link still holds the pen, so carry on without. */
const attempt = <T>(fn: () => T): T | undefined => {
  try {
    return fn()
  } catch {}
}

export const recentPens = (): Entry[] => attempt(() => JSON.parse(localStorage.getItem(INDEX) ?? '[]')) ?? []

/** The pen in this tab. A link that was opened by hand is recognized by what it holds. */
export function penId(link: string | null): string {
  if (history.state?.id) return history.state.id
  const known = link && recentPens().find((p) => p.size === link.length && attempt(() => localStorage.getItem(`pen:${p.id}`)) === link)
  const id = known ? known.id : crypto.randomUUID()
  history.replaceState({ id }, '')
  return id
}

const forget = ({ id }: Entry) => {
  localStorage.removeItem(`pen:${id}`)
  localStorage.removeItem(`undo:${id}`)
}

export function rememberPen(id: string, title: string, link: string) {
  attempt(() => {
    // Copying the link saves too, but does not make a pen newer.
    if (localStorage.getItem(`pen:${id}`) === link) return
    const others = recentPens().filter((p) => p.id !== id)
    others.splice(LIMIT - 1).forEach(forget)
    for (;;) {
      try {
        localStorage.setItem(`pen:${id}`, link)
        localStorage.setItem(INDEX, JSON.stringify([{ id, title, time: Date.now(), size: link.length }, ...others]))
        return
      } catch (error) {
        // Full: make room, oldest first.
        const oldest = others.pop()
        if (!oldest) throw error
        forget(oldest)
      }
    }
  })
}

/** Loads a pen into this tab. Back returns to the one before. */
export function openPen(id: string) {
  const link = attempt(() => localStorage.getItem(`pen:${id}`))
  if (!link) return
  history.pushState({ id }, '', `${location.pathname}#pen=${link}`)
  location.reload()
}

export const saveUndo = (id: string, steps: string) =>
  attempt(() => {
    if (localStorage.getItem(`pen:${id}`)) localStorage.setItem(`undo:${id}`, steps)
  })
export const loadUndo = (id: string) => attempt(() => localStorage.getItem(`undo:${id}`)) ?? null

const UNITS = [['day', 86_400_000], ['hour', 3_600_000], ['minute', 60_000]] as const

export function timeAgo(time: number): string {
  const passed = Date.now() - time
  const [unit, ms] = UNITS.find(([, ms]) => passed >= ms) ?? []
  return unit ? new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(-Math.floor(passed / ms!), unit) : 'just now'
}
