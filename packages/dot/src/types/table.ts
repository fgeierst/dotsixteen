// Reads the table that build/types.ts makes. Lines are kept as text, and read when something asks for that interface.
/**
 * A type. What `k` says it is decides what else it has:
 * p a primitive (n; v: its value) · r an interface of the table (n) with arguments (a) · c its static side (n) ·
 * t a tuple (e) · u a union (t) · f functions of the table (f) · o an object type of the table (m) ·
 * fn a function as written in the table (tp, p, r) · over several of them (f) · rest, this, at (M[K]): parts of those ·
 * j a function, l an object literal, x a class, i an instance of a class of this code (node) · b a function as this code calls it (uses)
 */
export type Type = { k: 'p' | 'r' | 'c' | 't' | 'u' | 'f' | 'o' | 'fn' | 'over' | 'rest' | 'this' | 'at' | 'j' | 'l' | 'x' | 'i' | 'b'; [more: string]: any }
type Maybe = Type | undefined
/** An interface: its type parameters, what it extends, and its members by name, as text. */
export type Face = { n: string; ctor: string; tp: string[]; bases: Type[]; m: Map<string, string> }

/** Type text to a tree. Also reads the simple types of JSDoc, once those are put in the table's short form. */
const read = (s: string, i = 0): Type => {
  const word = () => { const m = /[\w$.]+/y; m.lastIndex = i; const w = m.exec(s)?.[0] ?? ''; i += w.length; return w }
  const list = (end: string) => { const out: Maybe[] = []; while (s[i] !== end) { if (i >= s.length) throw new SyntaxError(s); out.push(union()); if (s[i] === ',') { i++; if (s[i] === end) out.push(undefined) } } i++; return out }
  const union = (): Type => {
    const parts: Type[] = []
    do { if (s[i] === '|') i++; const t = one(); if (t) parts.push(t) } while (s[i] === '|')
    return parts.length > 1 ? { k: 'u', t: parts } : parts[0]
  }
  const one = (): Maybe => {
    let t: Maybe
    const c = s[i]
    if (c === '*') { i++; return { k: 'rest', t: one() } }
    if (c === '"') { const end = s.indexOf('"', i + 1); t = { k: 'p', n: 's', v: s.slice(i + 1, end) }; i = end + 1 }
    else if (c === '[') { i++; t = { k: 't', e: list(']') } }
    else if (c === '{') { i++; const start = i; for (let d = 1; d; i++) { if (i >= s.length) throw new SyntaxError(s); d += (s[i] === '{' ? 1 : s[i] === '}' ? -1 : 0) } t = { k: 'o', m: groups(s.slice(start, i - 1)) } }
    else if (c === '(' || c === '<') {
      const tp: { n: string; key?: string; def?: Type }[] = []
      if (c === '<') do { i++; const n = word(); const e: { n: string; key?: string; def?: Type } = { n }; if (s[i] === ':') { i++; e.key = word() } else if (s[i] === '=') { i++; e.def = union() } tp.push(e) } while (s[i] === ',')
      if (c === '<') i++
      i++
      const p = list(')')
      return { k: 'fn', tp, p, r: union() }
    } else {
      const n = word()
      if (!n) return
      t = /^[snbiy]$/.test(n) ? { k: 'p', n } : n === 'this' ? { k: 'this' } : n[0] === '.' ? { k: 'c', n: n.slice(1) } : { k: 'r', n, a: [] }
      if (s[i] === '<') { i++; t!.a = list('>') }
    }
    while (s[i] === '[') { if (s[i + 1] === ']') { i += 2; t = { k: 'r', n: 'Array', a: [t] } } else { i++; t = { k: 'at', o: t!.n, i: one() }; i++ } }
    return t
  }
  const first = union()
  if (s[i] !== '&') return first
  const all = [first]
  while (s[i] === '&') { i++; all.push(union()) }
  return { k: 'over', f: all }
}
export const readType = read
/** `TYPE a b;TYPE c` to name -> type text. */
const groups = (text: string) => {
  const m = new Map<string, string>()
  let at = 0
  // A type can hold `;` in braces.
  for (let i = 0, d = 0; i <= text.length; i++) {
    const c = text[i]
    if (c === '{') d++; else if (c === '}') d--
    else if (i === text.length || c === ';' && !d) {
      let s = at, b = 0
      for (; s < i && (b || text[s] !== ' '); s++) b += (text[s] === '{' ? 1 : text[s] === '}' ? -1 : 0)
      const type = text.slice(at, s)
      for (const n of text.slice(s + 1, i).split(' ')) if (n) m.set(n, type)
      at = i + 1
    }
  }
  return m
}
/** The type of `addEventListener`, with the map of the events. */
export const listener = (map: string) => `<K:${map}>(K,(${map}[K]))&(,(Event))`
/** Of a class, such as `gl.ARRAY_BUFFER`. The table does not have those of WebGL: they are many, and a worker has WebGL too. */
const constants = (name: string) => Object.keys((globalThis as unknown as Record<string, object | undefined>)[name] ?? {})
export const tableOf = (text: string) => {
  const lines = new Map<string, string>(), cache = new Map<string, Face>(), types = new Map<string, Type>()
  const add = (text: string) => { for (const l of text.split('\n')) lines.set(/^[*-]?([.\w!]+)/.exec(l)![1], l) }
  add(text)
  const missing = new Set<string>()
  const has = (name: string) => {
    if (lines.has(name)) return true
    // A class can have only one of its sides here. Then there is no more of it.
    if (/^\.?[A-Z]/.test(name) && !lines.has(name[0] === '.' ? name.slice(1) : '.' + name)) missing.add(name)
    return false
  }
  const face = (name: string) => {
    let f = cache.get(name)
    if (!f && has(name)) {
      const l = lines.get(name)!, end = l.indexOf(';')
      const [, ctor, , tp, bases] = /^([*-]?)([.\w!]+)(?:<([^>]*)>)?(?::(.*))?$/.exec(end < 0 ? l : l.slice(0, end))!
      const m = end < 0 ? new Map<string, string>() : groups(l.slice(end + 1))
      if (lines.has(name + 'EventMap')) for (const key of ['addEventListener', 'removeEventListener']) if (!m.has(key)) m.set(key, listener(name + 'EventMap'))
      if (/^WebGL2?RenderingContext$/.test(name)) for (const key of constants(name)) m.set(key, 'n')
      cache.set(name, f = { n: name, ctor, tp: tp?.split(',') ?? [], bases: bases ? read(`[${bases}]`).e : [], m })
    }
    return f
  }
  const type = (t: string) => { if (!types.has(t)) types.set(t, read(t)); return types.get(t)! }
  return { add, missing, face, type, has, statics: () => [...lines.keys()].filter((n) => n[0] === '.' ? !n.includes('.', 1) : /^[*-]/.test(lines.get(n)!)).map((n) => n.replace('.', '')) }
}
