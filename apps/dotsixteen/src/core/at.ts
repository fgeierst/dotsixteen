// Reads published dots from AT Protocol: whose server has it, and what is in it. No login, no library.
// Loaded when a link needs it. It must not import from the entry, which is inlined in the page.
import type { Dot, Field } from '@dotsixteen/dot/dot'
import type { Source } from './dots'
import { COLLECTION } from './site'

/** The two directories we ask. Bluesky's knows the handles of all accounts, not only its own. */
const ACCOUNTS = 'https://plc.directory'
const HANDLES = 'https://public.api.bsky.app'
const PATIENCE = 15_000
/** In characters. A server can send anything, and more could freeze the page. */
const MAX_CODE = 2_000_000
const MAX_TITLE = 300

const DID = /^did:(plc:[a-z2-7]{24}|web:[a-z0-9-]+(\.[a-z0-9-]+)+)$/
const LINK = /^(did:[^/]+)\/([\w.~:-]{1,512})$/

const FILES: Record<Field, string> = { html: 'index.html', css: 'style.css', js: 'script.js', md: 'README.md' }
type File = { name: string; contents: string }
export type DotRecord = { $type: string; title: string; files: File[]; /** Its history, packed, see docs/STEPS.md. Empty if there is none, but it is shared. */ steps?: string; forkedFrom?: Source; createdAt: string; updatedAt?: string }

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && !!value

async function getJson(url: string): Promise<Record<string, unknown>> {
  const response = await fetch(url, { signal: AbortSignal.timeout(PATIENCE) })
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok || !isObject(data)) throw new AtError(isObject(data) ? String(data.error) : '', response.status)
  return data
}

export class AtError extends Error {
  constructor(readonly code: string, readonly status: number) {
    super(code || `The server answered with ${status}`)
  }
}

export type Account = { did: `did:${string}:${string}`; handle: `${string}.${string}`; pds: string }

/** Whose account that is, and which server has it. */
export async function resolve(name: string): Promise<Account> {
  const handle = name.toLowerCase()
  const did = name.startsWith('did:') ? name : (await getJson(`${HANDLES}/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(handle)}`)).did
  if (typeof did !== 'string' || !DID.test(did)) throw new Error('Not an account')
  const doc = await getJson(did.startsWith('did:web:') ? `https://${did.slice(8)}/.well-known/did.json` : `${ACCOUNTS}/${did}`)
  if (doc.id !== did) throw new Error('Not the account asked for')
  const names = Array.isArray(doc.alsoKnownAs) ? doc.alsoKnownAs.map(String).filter((n) => n.startsWith('at://')).map((n) => n.slice(5)) : []
  // Anyone can point a name at any account. It only counts if the account says so too.
  if (name !== did && !names.includes(handle)) throw new Error('This handle and its account do not agree')
  const service = (Array.isArray(doc.service) ? doc.service : []).find((s) => isObject(s) && /^(did:.*)?#atproto_pds$/.test(String(s.id)))
  const pds = new URL(String(service?.serviceEndpoint))
  if (pds.protocol !== 'https:') throw new Error('The server of this account is not secure')
  return { did: did as Account['did'], handle: (names[0] ?? 'handle.invalid') as Account['handle'], pds: pds.origin }
}

export const uriOf = (did: string, key: string) => `at://${did}/${COLLECTION}/${key}`
/** What follows on `#at=`: whose, and which. */
export const linkOf = (uri: string) => uri.slice(5).replace(`/${COLLECTION}/`, '/')

async function getRecord(pds: string, did: string, key: string) {
  const { cid, value } = await getJson(`${pds}/xrpc/com.atproto.repo.getRecord?${new URLSearchParams({ repo: did, collection: COLLECTION, rkey: key })}`)
  return { cid: String(cid), value }
}
/** Nothing, if it has been deleted. */
export const findRecord = (pds: string, did: string, key: string) => getRecord(pds, did, key).catch((error) => {
  if (error instanceof AtError && error.code === 'RecordNotFound') return
  throw error
})

export type Listed = { uri: string; cid: string; value: unknown }

/** All dots of an account. */
export async function listRecords(pds: string, did: string): Promise<Listed[]> {
  const all: Listed[] = []
  let cursor = ''
  do {
    const page = await getJson(`${pds}/xrpc/com.atproto.repo.listRecords?${new URLSearchParams({ repo: did, collection: COLLECTION, limit: '100', ...(cursor && { cursor }) })}`)
    const records = page.records as Listed[]
    all.push(...records)
    cursor = records.length ? String(page.cursor ?? '') : ''
  } while (cursor)
  return all
}

/** Throws on anything that is not a dot: anyone can write records. */
export function fromRecord(value: unknown): Dot {
  if (!isObject(value) || value.$type !== COLLECTION || typeof value.title !== 'string' || !Array.isArray(value.files)) throw new Error('Not a dot')
  const files = value.files.map((file: unknown): File => {
    if (!isObject(file) || typeof file.name !== 'string' || typeof file.contents !== 'string') throw new Error('Not a dot')
    return file as File
  })
  if (files.reduce((sum, f) => sum + f.contents.length, value.title.length) > MAX_CODE) throw new Error('Too large')
  const code = (field: Field) => (files.find((f) => f.name === FILES[field])?.contents ?? '').replace(/\r\n?/g, '\n')
  return { title: value.title.replace(/\s+/g, ' '), html: code('html'), css: code('css'), js: code('js'), md: code('md') }
}

/** Of a record that is a dot. Whether they fit it shows when they are unpacked. */
export function stepsOf(value: unknown): string {
  const { steps } = value as DotRecord
  return typeof steps === 'string' && steps.length <= MAX_CODE ? steps : ''
}

export const hasReplay = (value: unknown) => (value as DotRecord).steps !== undefined

/** Half a character, as a cut emoji leaves behind, would be refused. */
export const toRecord = (dot: Dot, now: string): DotRecord => ({
  $type: COLLECTION,
  title: [...dot.title.toWellFormed()].slice(0, MAX_TITLE).join(''),
  files: (Object.keys(FILES) as Field[]).filter((f) => dot[f]).map((f) => ({ name: FILES[f], contents: dot[f].toWellFormed() })),
  createdAt: now,
  updatedAt: now,
})

export async function read(link: string): Promise<{ dot: Dot; source: Source; steps: string }> {
  const [, did, key] = LINK.exec(link) ?? []
  if (!did) throw new Error('Not a link to a dot')
  const { pds } = await resolve(did)
  const { cid, value } = await getRecord(pds, did, key)
  return { dot: fromRecord(value), source: { uri: uriOf(did, key), cid }, steps: stepsOf(value) }
}
