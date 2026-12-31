// The dots edited in this browser, in localStorage:
//   dots         a small index, newest first, so that listing does not read every dot
//   dot:<id>     what the link holds
//   undo:<id>    its undo steps
//   at:<id>      its record in the account, or what it was made from; see Source
//   account      who is signed in; then sync.ts keeps all of these in that account too
//   gone         records of deleted dots, by address, that are still to be deleted there, and when that was
// People's work is in here, so new versions must keep reading what older ones wrote:
// add keys and fields, or convert the old ones. test/app.test.mjs holds samples.
// A tab knows its dot by the id in history.state, which survives a reload and Back.
export type Entry = { id: string; title: string; time: number; size: number }
/**
 * A record on AT Protocol, in this version, or none yet if `cid` is empty. `fork`: the dot is a copy of it, also if
 * both are by the same person. `time`: that of the dot when the two were the same. If it has another one now, it was edited.
 */
export type Source = { uri: string; cid: string; fork?: true; time?: number }
/** `out`: the login has ended by itself. The dots are still that account's. */
export type Account = { did: string; handle: string; out?: true }

const INDEX = 'dots'
const LIMIT = 50
/** With an account, this is only a copy of what is there. */
const ACCOUNT_LIMIT = 1000
/** Characters for the undo steps of all dots. Browsers give about 5 million to a site. */
const UNDO_SPACE = 2_000_000

/** Storage may be blocked or full. The link still holds the dot, so carry on without. */
const attempt = <T>(fn: () => T): T | undefined => {
  try {
    return fn()
  } catch {}
}

/** Nothing if there is none, or storage is blocked. */
export const read = <T>(key: string): T | undefined => attempt(() => JSON.parse(localStorage.getItem(key) ?? 'null')) ?? undefined

export const savedAccount = () => read<Account>('account')
export function isSignedIn() {
  const account = savedAccount()
  return !!account && !account.out
}
/** Tells sync.ts that there is something to do. */
const changed = () => dispatchEvent(new Event('dots'))

export const recentDots = (): Entry[] => read(INDEX) ?? []
export const linkOf = (id: string) => attempt(() => localStorage.getItem(`dot:${id}`))

/** The dot in this tab. A link that was opened by hand is recognized by what it holds. */
export function dotId(link: string | null): string {
  if (history.state?.id) return history.state.id
  const known = recentDots().find((p) => p.size === link?.length && linkOf(p.id) === link)
  const id = known?.id ?? crypto.randomUUID()
  history.replaceState({ id }, '')
  return id
}

/**
 * What the dot in this tab holds now. An older entry of the history has an older link; then the
 * recent dots have the newer one. Not the other way round, for when storage refused the last save.
 */
export function latestLink(link: string | null): string | null {
  const { id, time = 0 } = history.state ?? {}
  return (recentDots().some((p) => p.id === id && p.time > time) && linkOf(id)) || link
}

const forget = ({ id }: Entry) => {
  localStorage.removeItem(`dot:${id}`)
  localStorage.removeItem(`undo:${id}`)
  localStorage.removeItem(`at:${id}`)
  localStorage.removeItem(`fork:${id}`)
}

/** Removes a browser-only dot without recording a remote deletion (used when a dot becomes empty). */
export const forgetDot = (id: string) =>
  attempt(() => {
    const dots = recentDots()
    if (dots.some((p) => p.id === id)) localStorage.setItem(INDEX, JSON.stringify(dots.filter((p) => p.id !== id)))
    forget({ id } as Entry)
  })

/**
 * Makes room by giving up the undo steps of one dot, the last of these that has any. False if none has.
 * Throws if storage refuses to write at all: then the problem is not space, and nothing may be deleted.
 */
function dropUndo(ids: string[]): boolean {
  const id = ids.findLast((id) => localStorage.getItem(`undo:${id}`) !== null)
  if (id === undefined) return false
  localStorage.setItem(INDEX, localStorage.getItem(INDEX) ?? '[]')
  localStorage.removeItem(`undo:${id}`)
  return true
}

export function rememberDot(id: string, title: string, link: string) {
  attempt(() => {
    // Copying the link saves too, but does not make a dot newer.
    if (localStorage.getItem(`dot:${id}`) === link) return
    const others = recentDots().filter((p) => p.id !== id)
    const limit = savedAccount() ? ACCOUNT_LIMIT : LIMIT
    const store = (list: Entry[]) => localStorage.setItem(INDEX, JSON.stringify(list))
    for (;;) {
      try {
        localStorage.setItem(`dot:${id}`, link)
        store([{ id, title, time: Date.now(), size: link.length }, ...others.slice(0, limit - 1)])
        others.slice(limit - 1).forEach(forget)
        return
      } catch (error) {
        // Full: make room, oldest first. Steps go before dots, also the own ones: they are written again on leaving.
        if (dropUndo([id, ...others.map((p) => p.id)])) continue
        const oldest = others.pop()
        if (!oldest) throw error
        // The shorter list goes first. If not even that can be written, the problem is not space: delete nothing.
        store(recentDots().filter((p) => p.id !== oldest.id))
        forget(oldest)
      }
    }
  })
  changed() // Not above: an error there would look like full storage.
}

/** Returns what puts it back where it was, with its undo steps. That returns whether it could. Nothing, if there was none to delete. */
export const deleteDot = (id: string): (() => boolean) | undefined =>
  attempt(() => {
    const dots = recentDots()
    const at = dots.findIndex((p) => p.id === id)
    const link = linkOf(id)
    const steps = loadUndo(id)
    const source = loadSource(id)
    if (at < 0 || !link) return
    localStorage.setItem(INDEX, JSON.stringify(dots.toSpliced(at, 1)))
    forget(dots[at])
    const gone = source?.cid && !source.fork && source.uri.startsWith(`at://${savedAccount()?.did}/`) ? source.uri : ''
    if (gone) localStorage.setItem('gone', JSON.stringify({ ...read('gone'), [gone]: Date.now() }))
    changed()
    return () => attempt(() => {
      // Edited in another tab since then: that is newer.
      if (linkOf(id)) return true
      try {
        localStorage.setItem(`dot:${id}`, link)
        localStorage.setItem(INDEX, JSON.stringify(recentDots().toSpliced(at, 0, dots[at])))
      } catch (error) {
        forget(dots[at])
        throw error
      }
      if (steps !== null) saveUndo(id, steps)
      if (source) {
        const { [gone]: waiting, ...rest } = read<Record<string, number>>('gone') ?? {}
        localStorage.setItem('gone', JSON.stringify(rest))
        // Already deleted in the account: then it is put there again.
        saveSource(id, gone && !waiting ? { ...source, cid: '', time: 0 } : source)
      }
      changed()
      return true
    }) ?? false
  })

export function dotUrl(id: string, link = linkOf(id)) {
  if (isPublicDot(id)) {
    const [, , did, , key] = loadSource(id)!.uri.split('/')
    if (did && key) return `${location.pathname}#at=${did}/${key}`
  }
  return link ? `${location.pathname}#dot=${link}` : undefined
}

/** Loads a dot into this tab. Back returns to the one before. */
export function openDot(id: string, link?: string) {
  const url = dotUrl(id, link)
  if (!url) return
  history.pushState({ id }, '', url)
  location.reload()
}

export const saveUndo = (id: string, steps: string) =>
  attempt(() => {
    if (!localStorage.getItem(`dot:${id}`)) return
    const others = recentDots().map((p) => p.id).filter((other) => other !== id)
    for (;;) {
      try {
        localStorage.setItem(`undo:${id}`, steps)
        break
      } catch (error) {
        if (!dropUndo(others)) throw error
      }
    }
    let room = UNDO_SPACE - steps.length
    for (const other of others) {
      room -= localStorage.getItem(`undo:${other}`)?.length ?? 0
      if (room < 0) localStorage.removeItem(`undo:${other}`)
    }
  })
export const loadUndo = (id: string) => attempt(() => localStorage.getItem(`undo:${id}`)) ?? null

export const saveSource = (id: string, source: Source | undefined) =>
  attempt(() => {
    if (!source) localStorage.removeItem(`at:${id}`)
    else if (localStorage.getItem(`dot:${id}`)) localStorage.setItem(`at:${id}`, JSON.stringify(source))
  })
export const loadSource = (id: string) => read<Source>(`at:${id}`)

/** Whether this dot is public in the signed-in account (or queued to be pushed there). */
export function isPublicDot(id: string): boolean {
  const did = savedAccount()?.did
  const source = loadSource(id)
  return !!did && !!source && !source.fork && source.uri.startsWith(`at://${did}/`)
}
