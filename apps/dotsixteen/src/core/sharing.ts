// Whether replays are shared: if the undo steps of a dot go along with its links, and into the account. They show what
// was deleted, so only if someone has asked for it. In localStorage: `on`, or `remove` while they are still to be taken
// out of the account, see sync.ts.
const KEY = 'history'

const state = () => {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null // Blocked.
  }
}
export const sharesReplays = () => state() === 'on'
export const isToRemove = () => state() === 'remove'

/** False if storage is blocked. */
export function shareReplays(on: boolean, hasAccount: boolean): boolean {
  try {
    if (on || hasAccount) localStorage.setItem(KEY, on ? 'on' : 'remove')
    else localStorage.removeItem(KEY)
  } catch {
    return false
  }
  dispatchEvent(new Event('dots')) // So that it syncs.
  return true
}
/** They are out of the account now. */
export const setRemoved = () => {
  if (isToRemove()) localStorage.removeItem(KEY) // If not, it was turned on again in the meantime.
}
