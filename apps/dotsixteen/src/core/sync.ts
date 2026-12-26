// Keeps the dots in this browser and those in the account the same. localStorage stays what the app works
// with, so it starts at once and works offline; the account is what lasts. A dot has the same id in both.
// What it needs of the app is passed in: importing it would split the app bundle.
import { AtError, fromRecord, getRecord, hasReplay, listRecords, stepsOf, toRecord, uriOf, type DotRecord, type Listed } from './at'
import type { App } from './commands'
import type { Entry, Source } from './dots'
import { isShared, setDone, setShared, waiting } from './sharing'
import { COLLECTION } from './site'
import type { Dot } from '@dotsixteen/dot/dot'

/** Servers take records of up to 1 MB. */
const MAX_RECORD = 1_000_000
/** Characters. Browsers give about 5 million to a site, and the next edits need room too. Older dots then are only in the account. */
const MAX_LOCAL = 3_000_000

export class TooLarge extends Error {}
/** The record is not the version we know. */
export class Changed extends Error {}

/** The account to sync with. `call` writes, and throws `Changed`. */
export type Remote = { did: string; pds: string; call: (method: string, input: object) => Promise<Record<string, unknown>> }

const keyOf = ({ uri }: { uri: string }) => uri.slice(uri.lastIndexOf('/') + 1)

const goneDots = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem('gone') ?? '{}')
  } catch {
    return {}
  }
}
const setGone = (uri: string, time?: number) => {
  const { [uri]: _, ...rest } = goneDots()
  localStorage.setItem('gone', JSON.stringify(time ? { ...rest, [uri]: time } : rest))
}

/** When it was last edited. Not in the future, whatever its author's clock says: it would win for ever. */
function timeOf(value: unknown): number {
  const { updatedAt, createdAt } = value as DotRecord
  return Math.min(Date.parse(updatedAt ?? '') || Date.parse(createdAt) || Date.now(), Date.now())
}

/** These two write what dots.ts reads. They only keep what is in the account, so they never make room by deleting other dots. */
function put(id: string, title: string, link: string, time: number, source?: Source, steps = '') {
  const index: Entry[] = JSON.parse(localStorage.getItem('dots') ?? '[]')
  localStorage.setItem(`dot:${id}`, link)
  localStorage.removeItem(`undo:${id}`)
  if (steps) try {
    localStorage.setItem(`undo:${id}`, steps)
  } catch {} // Full. The dot matters more.
  if (source) localStorage.setItem(`at:${id}`, JSON.stringify(source))
  else localStorage.removeItem(`at:${id}`)
  const all = [{ id, title, time, size: link.length }, ...index.filter((e) => e.id !== id)]
  localStorage.setItem('dots', JSON.stringify(all.sort((a, b) => b.time - a.time)))
}
function drop(id: string) {
  const index: Entry[] = JSON.parse(localStorage.getItem('dots') ?? '[]')
  localStorage.setItem('dots', JSON.stringify(index.filter((e) => e.id !== id)))
  for (const key of ['dot', 'undo', 'at']) localStorage.removeItem(`${key}:${id}`)
}

/** Signing out, or into another account: its dots stay there, and leave this browser. Those with edits that are not there yet stay here too. */
export function dropDots({ recentDots, loadSource }: App, did: string) {
  for (const { id, time } of recentDots()) {
    const source = loadSource(id)
    if (source?.cid && !source.fork && source.time === time && !!source.replay === isShared(id) && source.uri.startsWith(uriOf(did, ''))) drop(id)
  }
}

export function createSync(app: App, { did, pds, call }: Remote) {
  const { recentDots, loadSource, saveSource, currentDot, session, dotUrl, decodeDot, packDot, history, run, FIELDS } = app
  const same = (a: Dot, b: Dot) => a.title === b.title && FIELDS.every((f) => a[f] === b[f])

  /** Its record in this account. */
  const own = (source?: Source) => (source && !source.fork && source.uri.startsWith(uriOf(did, '')) ? source : undefined)
  /** It belongs to another account, which was signed in here before. Not to be put into this one. */
  const isOthers = (source?: Source) => !!source && source.time !== undefined && !own(source)
  const isEdited = ({ id, time }: Entry) => {
    const source = loadSource(id)
    return !isOthers(source) && !(own(source)?.cid && source!.time === time)
  }
  /** Its record is not as it should be. Also if only its replay is to be shared, or no longer. */
  const isDirty = (entry: Entry) => {
    const source = loadSource(entry.id)
    return isEdited(entry) || (!isOthers(source) && !!source!.replay !== isShared(entry.id))
  }
  /** Shares its replay if the record does, unless that was changed here since the last time. Returns what the record does. */
  const adopt = (id: string, value: unknown, before?: Source) => {
    const replay = hasReplay(value)
    const changed = before?.cid && !!before.replay !== isShared(id)
    // Else it could become public with the next edit.
    if (!changed && !setShared(id, waiting() ?? replay)) throw new Error('The browser does not allow storage')
    return replay
  }
  const load = async (id: string) => {
    const url = dotUrl(id)
    return url ? decodeDot(url.slice(url.indexOf('=') + 1)) : undefined
  }

  /** The history in a record, as dots.ts keeps it. Nothing, if there is none, or it does not fit. */
  const savedSteps = async (dot: Dot, value: unknown) => {
    const steps = stepsOf(value)
    return steps && run('unpackSaved', { steps, dot }).catch(() => '')
  }
  /** Of a dot that is about to go into the account. */
  const packedSteps = async (id: string, dot: Dot) => {
    const saved = id === currentDot() ? history.save() : localStorage.getItem(`undo:${id}`)
    // Those that do not lead to this text, for example because of an edit just now, are left out.
    return (saved && await run('packSaved', { saved, dot }).catch(() => '')) || ''
  }

  /** Puts one dot into the account, as it is now. */
  async function push(entry: Entry) {
    const { id, time } = entry
    const source = loadSource(id)
    const mine = own(source)
    const dot = await load(id).catch(() => undefined)
    if (!dot) return // Deleted in the meantime, or damaged.
    const rkey = mine ? keyOf(mine) : id
    const record = toRecord(dot, new Date(time).toISOString())
    if (mine?.cid) {
      const old = await getRecord(pds, did, rkey).catch((error) => {
        if (error instanceof AtError && error.code === 'RecordNotFound') throw new Changed()
        throw error
      })
      if (old.cid !== mine.cid) throw new Changed()
      const { createdAt, forkedFrom } = old.value as DotRecord
      Object.assign(record, { createdAt }, forkedFrom && { forkedFrom })
    } else if (source?.cid) record.forkedFrom = { uri: source.uri, cid: source.cid }
    const isTooLarge = () => new TextEncoder().encode(JSON.stringify(record)).length > MAX_RECORD
    const steps = isShared(id) ? await packedSteps(id, fromRecord(record)) : ''
    // Asked again: it may have been turned off just now.
    const replay = isShared(id)
    if (replay) record.steps = steps
    if (steps && isTooLarge()) record.steps = ''
    if (isTooLarge()) throw new TooLarge()
    // Without a version there must be no record yet.
    const { uri, cid } = await call('putRecord', { repo: did, collection: COLLECTION, rkey, record, swapRecord: mine?.cid || null })
    if (localStorage.getItem(`dot:${id}`) === null) setGone(String(uri), Date.now()) // Deleted while it was on its way.
    else saveSource(id, { uri: String(uri), cid: String(cid), time, replay })
  }

  /** Deletes there what was deleted here, unless it was edited there after that. */
  async function pushDeletions() {
    for (const [uri, time] of Object.entries(goneDots())) {
      if (!uri.startsWith(uriOf(did, ''))) continue
      const rkey = keyOf({ uri })
      const found = await getRecord(pds, did, rkey).catch((error) => {
        if (error instanceof AtError && error.code === 'RecordNotFound') return
        throw error
      })
      // Brought back in the meantime.
      if (goneDots()[uri] !== time) continue
      if (found && timeOf(found.value) <= time) await call('deleteRecord', { repo: did, collection: COLLECTION, rkey, swapRecord: found.cid })
      setGone(uri)
    }
  }

  /** Resolves with whether this page has to load again, because its own dot is a newer one now. */
  async function pull(): Promise<boolean> {
    let reload = false
    const listed = new Map<string, Listed>()
    for (const record of await listRecords(pds, did)) listed.set(keyOf(record), record)

    /** Whether nothing was edited here since we looked. If so, the next time will do. */
    const isStill = ({ id, time }: Entry) =>
      recentDots().some((e) => e.id === id && e.time === time) && !(id === currentDot() && session.unsaved())
    const take = async (entry: Entry, { uri, cid, value }: Listed, dot: Dot, copy?: { dot: Dot; time: number }) => {
      const link = await packDot(dot)
      const older = copy && await packDot(copy.dot)
      const steps = await savedSteps(dot, value)
      if (!isStill(entry)) return
      if (copy) putCopy(entry.id, copy.dot.title, older!, copy.time)
      const replay = adopt(entry.id, value, own(loadSource(entry.id)))
      put(entry.id, dot.title, link, timeOf(value), { uri, cid, time: timeOf(value), replay }, steps)
      // For other tabs with this dot. `storage` events do not reach this one.
      localStorage.setItem('taken', `${entry.id} ${cid}`)
      reload ||= entry.id === currentDot()
    }
    /** Shared as the dot that it is an older version of. */
    const putCopy = (of: string, title: string, link: string, time: number) => {
      const id = crypto.randomUUID()
      setShared(id, isShared(of))
      put(id, title, link, time)
    }
    const asOlder = (dot: Dot): Dot => ({ ...dot, title: `${dot.title || 'Untitled'} (older)` })

    for (const entry of recentDots()) {
      const source = loadSource(entry.id)
      if (isOthers(source)) continue
      const mine = own(source)
      const key = mine ? keyOf(mine) : entry.id
      const record = listed.get(key)
      listed.delete(key)
      if (!record) {
        if (!mine?.cid) continue
        // Deleted elsewhere. Asked once more, because the list may have been made before the last save.
        const there = await getRecord(pds, did, key).then(() => true, (error) => {
          if (error instanceof AtError && error.code === 'RecordNotFound') return false
          throw error
        })
        if (there || !isStill(entry)) continue
        if (isEdited(entry)) saveSource(entry.id, { ...mine, cid: '', time: 0 })
        else drop(entry.id)
        continue
      }
      if (record.cid === mine?.cid) {
        // Opened from its link, and edited before we have looked.
        if (mine.time === undefined && isStill(entry)) saveSource(entry.id, { ...mine, time: 0, replay: adopt(entry.id, record.value) })
        continue
      }
      let theirs: Dot
      try {
        theirs = fromRecord(record.value)
      } catch {
        continue // Written by some other app. Not ours to change.
      }
      const ours = await load(entry.id).catch(() => undefined)
      const known = { uri: record.uri, cid: record.cid }
      if (ours && same(ours, theirs)) {
        if (isStill(entry)) saveSource(entry.id, { ...known, time: entry.time, replay: adopt(entry.id, record.value, mine) })
      } else if (!ours || !isEdited(entry)) await take(entry, record, theirs)
      // Edited in both places: the newer one wins, and the other one stays as a copy.
      else if (timeOf(record.value) > entry.time) await take(entry, record, theirs, { dot: asOlder(ours), time: entry.time })
      else {
        const older = asOlder(theirs)
        const link = await packDot(older)
        if (!isStill(entry)) continue
        putCopy(entry.id, older.title, link, timeOf(record.value))
        saveSource(entry.id, { ...known, time: 0, replay: adopt(entry.id, record.value, mine) })
      }
    }

    // What is left is only in the account. The newest first, as far as there is room.
    const added: { id: string; link: string; dot: Dot; value: unknown }[] = []
    let room = MAX_LOCAL - recentDots().reduce((sum, e) => sum + e.size, 0)
    for (const { uri, cid, value } of [...listed.values()].sort((a, b) => timeOf(b.value) - timeOf(a.value))) {
      if (goneDots()[uri]) continue
      let dot: Dot
      try {
        dot = fromRecord(value)
      } catch {
        continue
      }
      const link = await packDot(dot).catch(() => '')
      room -= link.length
      if (room < 0) break
      const id = keyOf({ uri })
      // Opened from a link meanwhile, and edited.
      if (!link || recentDots().some((e) => e.id === id)) continue
      try {
        put(id, dot.title, link, timeOf(value), { uri, cid, time: timeOf(value), replay: adopt(id, value) })
        added.push({ id, link, dot, value })
      } catch {
        drop(id)
        break // Full.
      }
    }
    // Then their history, if there is still room.
    for (const { id } of recentDots()) room -= localStorage.getItem(`undo:${id}`)?.length ?? 0
    for (const { id, link, dot, value } of added) {
      const steps = await savedSteps(dot, value)
      if (!steps) continue
      room -= steps.length
      if (room < 0) break
      if (localStorage.getItem(`dot:${id}`) !== link || localStorage.getItem(`undo:${id}`)) continue
      try {
        localStorage.setItem(`undo:${id}`, steps)
      } catch {
        break // Full.
      }
    }
    return reload
  }

  /** After sharing was turned off for all dots: takes the history out of the records of those that are not here, and leaves the rest as it is. */
  async function removeHistory() {
    const all = waiting()
    if (all === undefined) return
    // Those that are here have been pushed. The others have no steps here that could be added.
    if (!all) for (const { uri, cid, value } of await listRecords(pds, did)) {
      const { steps, ...record } = value as DotRecord
      if (steps === undefined || recentDots().some(({ id }) => own(loadSource(id))?.uri === uri)) continue
      await call('putRecord', { repo: did, collection: COLLECTION, rkey: keyOf({ uri }), record, swapRecord: cid })
    }
    setDone(all)
  }

  /** Puts all edits into the account. Resolves with whether some did not fit. */
  async function pushAll() {
    let large = false
    await pushDeletions()
    for (const entry of recentDots().filter(isDirty)) {
      await push(entry).catch((error) => {
        if (!(error instanceof TooLarge)) throw error
        large = true
      })
    }
    return large
  }

  return {
    pull,
    pushAll,
    removeHistory,
    /** The address of the record of this dot, as it is now. Nothing, if it is none of this account's. */
    async push(id: string) {
      const entry = recentDots().find((e) => e.id === id)
      if (entry && isDirty(entry)) await push(entry)
      return own(loadSource(id))?.uri
    },
  }
}
