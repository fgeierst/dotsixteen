// Whether the replay of a dot is shared: if its undo steps go along with its links, and into its record in the account.
// They show what was deleted, so only if someone has asked for it. Each dot remembers it, in localStorage under
// `replays`. With an account its record says so too, see sync.ts, and so one's other devices know it.
const KEY = 'replays'

type Choices = {
  /** What was chosen for single ones, by id. */
  dots: Record<string, boolean>
  /** What was chosen for all, in the account. Holds for those that are not in there. */
  all?: boolean
  /** That is still to be done in the account, also for dots that this browser does not have. */
  waiting?: boolean
}

const read = (): Choices => {
  try {
    return { dots: {}, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return { dots: {} } // Blocked.
  }
}
/** False if storage is blocked or full. */
const write = (choices: Choices): boolean => {
  try {
    localStorage.setItem(KEY, JSON.stringify(choices))
    return true
  } catch {
    return false
  }
}
/** Tells sync.ts that there is something to do. */
const changed = (done: boolean) => done && dispatchEvent(new Event('dots'))

const isIn = ({ dots, all }: Choices, id: string) => (Object.hasOwn(dots, id) ? dots[id] : !!all)

export const isShared = (id: string) => isIn(read(), id)
export const sharesAll = () => !!read().all
/** What is still to be done for all dots of the account, if there is something: share their replays, or take them out. */
export const waiting = (): boolean | undefined => (read().waiting ? sharesAll() : undefined)
export const setDone = (all: boolean) => waiting() === all && write({ ...read(), waiting: false })

/** What its record says. Nobody has to hear of that. */
export function setShared(id: string, on: boolean): boolean {
  const choices = read()
  return isIn(choices, id) === on || write({ ...choices, dots: { ...choices.dots, [id]: on } })
}
export const share = (id: string, on: boolean): boolean => changed(setShared(id, on))
/** What was chosen for single dots is forgotten. `waiting`: also change what is in the account already. */
export const shareAll = (all: boolean, waiting = true): boolean => changed(write({ dots: {}, all, waiting }))
