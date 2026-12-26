// Makes the table of the browser's own types, for src/types, from TypeScript's lib files: 45 kB instead of 3 MB.
// One line per interface:  [*]Name<T,U>:Base,Base<T>;TYPE name name;TYPE name   (* = a global class: `new Name` gives Name)
// `.Name;...` is the static side, `!;...` the globals. Types: s n b i y (primitives), Ref<A>, T[], [A,B], A|B, M[K], .Static,
// {TYPE name;...}, functions <K:Map,E=Default>(param,param,*rest)result, overloads joined by &. Empty = not known.
// Special names: new, () = call, @ = iteration element, # = number index, $ = string index.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join as path } from 'node:path'
import type * as TS from '@typescript/typescript6'
import { listener, tableOf, type Face, type Type } from '../src/types/table.ts'

const require = createRequire(import.meta.url)
// Version 7 has no parser that other programs can call. This one brings a `tsc` too, so `npm run check` calls the right one by its path.
const ts: typeof TS = require('@typescript/typescript6')

/** What a type is read in: its namespace (ns), what the type parameters stand for (tp, and names for those of an interface),
 *  whether to keep string literals (lit), and whether it is a parameter of a callback, whose own parameters all matter (cb). */
type Context = { ns: string; tp: Map<string, string>; names?: string[]; lit?: boolean; cb?: boolean; depth?: number }
/** By name: the types of its overloads as text, and whether all are deprecated. */
type Members = Map<string, { t: string[]; old?: boolean }>
// But its files know the newest of the browser. They come with its program, which is a package for each system.
const LIB = path(dirname(createRequire(require.resolve('typescript/package.json')).resolve(`@typescript/typescript-${process.platform}-${process.arch}/package.json`)), 'lib')

/** The areas of the browser that few dots use, by how the names of their interfaces start. */
const RARE = [
  'WebGL', 'ANGLE_', 'EXT_', 'KHR_', 'OES_', 'OVR_', 'WEBGL_', 'GPU', 'SVG', 'MathML', // Other graphics
  'RTC', 'Media[CDKRS]', 'Video', 'Encoded', 'Audio(Data|Decoder|Encoder|Worklet)', 'InputDevice', 'CanvasCapture', 'Speech', 'VTT', 'TextTrack', 'Remote', // Media
  'IDB', 'FileSystem', 'Cookie', 'Lock', 'Readable', 'Writable', 'Transform', 'WebTransport', // Data
  'CryptoKey', 'Subtle', 'Authenticator', 'Credential', 'PublicKey', 'Password', 'Digital', 'Payment', 'Security', 'Trusted', // Safety
  'MIDI', 'Serial', 'USB', 'Service', 'Push', 'Report', 'Navigat(ion|e)', 'Performance(?!EventMap)[A-Z]', 'LargestContentfulPaint', 'Shared', // The system
  'CSS(?!Style|Grouping|Rule)[A-Z]', 'ViewTransition', 'FontFace(?!Source)', 'XPath(?!EvaluatorBase)', 'XSLT', // Styles and documents
  'Temporal', 'Intl', 'WebAssembly', // The language
]
/** Two parts: the second is a file of its own, for when it is needed. See src/types/index.ts. */
export const splitTypes = (table: string) => {
  const isRare = new RegExp(`^\\W?(${RARE.join('|')})`), lines = table.split('\n')
  return { common: lines.filter((l) => !isRare.test(l)).join('\n'), rare: lines.filter((l) => isRare.test(l)).join('\n') }
}

export function makeTypes(): string {
  const seen = new Set<string>(), files: TS.SourceFile[] = []
  const load = (name: string) => {
    if (seen.has(name)) return; seen.add(name)
    // The memory below arrays of numbers is an ArrayBuffer here. The other kind only works on pages with special headers.
    const source = readFileSync(path(LIB, `lib.${name}.d.ts`), 'utf8').replace(/<TArrayBuffer\b[^>]*>|(?<=Array|DataView)<ArrayBuffer(Like)?>/g, '').replace(/\bTArrayBuffer\b/g, 'ArrayBuffer')
    const sf = ts.createSourceFile(name + '.d.ts', source, ts.ScriptTarget.Latest, true)
    for (const r of sf.libReferenceDirectives) load(r.fileName)
    files.push(sf)
  }
  load('esnext'); load('dom')
  const K = ts.SyntaxKind
  const ifaces = new Map<string, any[]>(), aliases = new Map<string, any>(), vars = new Map<string, any>(), funcs = new Map<string, any[]>(), spaces = new Map<string, true>()
  const add = <T>(m: Map<string, T[]>, k: string, v: T) => { m.get(k)?.push(v) ?? m.set(k, [v]) }
  const dep = (n: any) => !!ts.getJSDocDeprecatedTag(n)
  const collect = (statements: readonly any[], ns: string) => { for (const s of statements) {
    if (ts.isInterfaceDeclaration(s)) add(ifaces, ns + s.name.text, s)
    else if (ts.isTypeAliasDeclaration(s)) aliases.set(ns + s.name.text, s)
    else if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations as any) { vars.set(ns + d.name.text, d); if (dep(s)) d.old = true }
    else if (ts.isFunctionDeclaration(s)) add(funcs, ns + s.name!.text, s)
    else if (ts.isModuleDeclaration(s) && s.body && ts.isModuleBlock(s.body)) {
      const outside = s.flags & ts.NodeFlags.GlobalAugmentation || s.name.text === 'global'
      if (!outside) spaces.set(ns + s.name.text, true)
      collect(s.body.statements, outside ? '' : ns + s.name.text + '.')
    }
  } }
  for (const f of files) collect(f.statements, '')

  const find = (map: Map<string, unknown>, name: string, ns: string): string | undefined => { for (let n = ns; ; n = n.replace(/[^.]+\.$/, '')) { if (map.has(n + name)) return n + name; if (!n) return } }
  const SAME: Record<string, string> = { ReadonlyArray: 'Array', ReadonlyMap: 'Map', ReadonlySet: 'Set', PromiseLike: 'Promise', IterableIterator: 'IteratorObject', AsyncIterableIterator: 'AsyncIteratorObject', ConcatArray: 'Array', ReadonlySetLike: 'Set', TemplateStringsArray: 'Array' }
  const FIRST = new Set(['Partial', 'Readonly', 'Required', 'NonNullable', 'Omit', 'Pick', 'NoInfer', 'Extract', 'Exclude', 'ThisType'])
  const PRIM: Record<number, string> = { [K.StringKeyword]: 's', [K.NumberKeyword]: 'n', [K.BooleanKeyword]: 'b', [K.BigIntKeyword]: 'i', [K.SymbolKeyword]: 'y' }
  const union = (parts: any[]): string[] => [...new Set(parts.flat().filter(Boolean))]
  const split = (t: string, by: string) => { const out = []; let d = 0, s = 0; for (let i = 0; i < t.length; i++) { if ('<([{'.includes(t[i])) d++; else if ('>)]}'.includes(t[i])) d--; else if (t[i] === by && !d) { out.push(t.slice(s, i)); s = i + 1 } } out.push(t.slice(s)); return out }
  const params = (d: any, args: string[], c: Context) => new Map<string, string>((d.typeParameters ?? []).map((p: any, i: number) => [p.name.text, args[i] ?? T(p.default, c)]))
  function T(n: any, c: Context): string {
    if (!n) return ''
    if (PRIM[n.kind]) return PRIM[n.kind]
    if (ts.isParenthesizedTypeNode(n)) return T(n.type, c)
    if (ts.isTypeOperatorNode(n)) return n.operator === K.KeyOfKeyword ? 's' : n.operator === K.UniqueKeyword ? 'y' : T(n.type, c)
    if (ts.isArrayTypeNode(n)) { const e = T(n.elementType, c); return /[|(&]/.test(e) ? `Array<${e}>` : e ? e + '[]' : 'Array' }
    if (ts.isTupleTypeNode(n)) return `[${n.elements.map((e) => T(ts.isNamedTupleMember(e) ? e.type : e, c)).join(',')}]`
    if (ts.isLiteralTypeNode(n)) { const l = n.literal; if (ts.isStringLiteral(l)) return c.lit ? `"${l.text}"` : 's'; return l.kind === K.NullKeyword ? '' : l.kind === K.NumericLiteral || l.kind === K.PrefixUnaryExpression ? 'n' : 'b' }
    if (ts.isTemplateLiteralTypeNode(n)) return 's'
    if (ts.isUnionTypeNode(n)) return union(n.types.map((t) => split(T(t, c), '|'))).join('|')
    if (ts.isIntersectionTypeNode(n)) return union(n.types.map((t) => T(t, c)))[0] ?? ''
    if (ts.isTypePredicateNode(n)) return n.assertsModifier ? '' : 'b'
    if (n.kind === K.ThisType) return 'this'
    if (ts.isFunctionTypeNode(n)) { const f = sig(n, { ...c, cb: true }); return f === '()' ? '' : f }
    if (ts.isIndexedAccessTypeNode(n)) { const o = T(n.objectType, c), i = T(n.indexType, { ...c, lit: true }); return /^[\w.]+$/.test(o) && /^[A-Z]\w*$/.test(i) ? `${o}[${i}]` : '' }
    if (ts.isTypeLiteralNode(n)) return `{${group(members([n], c))}}`
    if (ts.isTypeReferenceNode(n) || ts.isExpressionWithTypeArguments(n)) {
      const name = (ts.isTypeReferenceNode(n) ? n.typeName : n.expression).getText(), args = (n.typeArguments ?? []).map((a) => T(a, c))
      if (c.tp.has(name)) return c.tp.get(name)!
      if (FIRST.has(name)) return args[0]
      if (name === 'Awaited' || name === 'FlatArray') return args[0] ? `${name}<${args[0]}>` : ''
      if (name === 'Record') return args[1] ? `{${args[1]} $}` : ''
      if (SAME[name]) return ref(SAME[name], args)
      const alias = find(aliases, name, c.ns)
      if (alias) {
        if ((c.depth ?? 0) > 8) return ''
        const d = aliases.get(alias)!
        return T(d.type, { ...c, ns: alias.replace(/[^.]+$/, ''), depth: (c.depth ?? 0) + 1, tp: params(d, args, c) })
      }
      const full = find(ifaces, name, c.ns)
      if (!full || /^(EventListenerObject|\w+Resolver)$/.test(full)) return ''
      const decls = ifaces.get(full)!
      // An interface that is only a function
      if (decls.every((d: any) => d.members.length && d.members.every(ts.isCallSignatureDeclaration))) {
        const f = sig(decls[0].members[0], { ...c, cb: true, tp: params(decls[0], args, c) })
        return f === '()' ? '' : f
      }
      const all = decls[0].typeParameters ?? []
      while (args.length < all.length) args.push(T(all[args.length].default, { ...c, tp: new Map(all.map((p: any) => [p.name.text, ''])) }))
      return ref(full, args)
    }
    if (ts.isTypeQueryNode(n)) { const name = n.exprName.getText(); return vars.has(name) || spaces.has(name) ? '.' + name : '' }
    return ''
  }
  const ref = (name: string, args: string[]) => { while (args.length && !args.at(-1)) args.pop(); return args.length ? `${name}<${args.join(',')}>` : name }
  /** An options object that holds callbacks. */
  const hasFn = (name: string) => !vars.has(name) && !SAME[name] && !!ifaces.get(name)?.some((d: any) => d.members.some((m: any) => m.name && !ts.isComputedPropertyName(m.name) && (/Callback\b|=>/.test(m.type?.getText() ?? '') || ts.isMethodSignature(m) && m.parameters.length)))
  /** A function: only the parameters that tell something: callbacks, type parameters, and what picks an overload. */
  function sig(n: any, c: Context, overloads = 1): string {
    const own = new Map(c.tp), names: string[][] = [], outer = new Set(c.tp.keys()), mine = new Set<string>()
    for (const p of n.typeParameters ?? []) {
      const x = p.constraint, inner = { ...c, tp: own }
      const key = x && ts.isTypeOperatorNode(x) && x.operator === K.KeyOfKeyword && T(x.type, inner)
      own.set(p.name.text, p.name.text); mine.add(p.name.text)
      const def = key ? '' : p.default ? T(p.default, inner) : x?.kind === K.TypeReference ? T(x, inner) : ''
      names.push([p.name.text, key ? ':' + key : def ? '=' + def : ''])
    }
    // `flat(this: A)`: A is the list itself.
    const on = n.parameters.find((p: any) => p.name.getText() === 'this')?.type?.getText()
    if (mine.has(on)) { own.set(on, 'this'); names.splice(names.findIndex(([x]) => x === on), 1) }
    const inner = { ...c, cb: false, tp: own }
    const mentions = (t: string, set: Set<string>) => (t.match(/[A-Z]\w*/g) ?? []).some((w) => set.has(w))
    const list = n.parameters.filter((p: any) => p.name.getText() !== 'this').map((p: any) => {
      let t = T(p.type, { ...inner, lit: !c.cb })
      if (!c.cb) t = split(t, '|').filter((x) => x && (x.includes('(') || mentions(x, mine) || overloads > 1 && (x[0] === '"' || mentions(x, outer)) || hasFn(/^[\w.]*/.exec(x)![0]))).join('|')
      return t && p.dotDotDotToken ? '*' + t : t
    })
    while (list.length && !list.at(-1)) list.pop()
    const ret = T(n.type, inner), text = list + ')' + ret
    const used = names.filter(([x]) => new RegExp(`\\b${x}\\b`).test(text)).map((x) => x.join(''))
    return (used.length ? `<${used}>` : '') + '(' + text
  }
  function members(decls: any[], c0: Context): Members {
    const types: Members = new Map()
    for (const d of decls) {
      const c = { ...c0, cb: false, lit: false, tp: new Map<string, string>([...c0.tp, ...(d.typeParameters ?? []).map((p: any, i: number) => [p.name.text, c0.names?.[i] ?? p.name.text])]) }
      const count: Record<string, number> = {}, key = (m: any) => m.name?.getText() ?? m.kind
      for (const m of d.members) count[key(m)] = (count[key(m)] ?? 0) + 1
      for (const m of d.members) {
        let name: string = m.name?.text, t: string, old = dep(m)
        if (ts.isConstructSignatureDeclaration(m)) [name, t] = ['new', sig(m, c, count[m.kind])]
        else if (ts.isCallSignatureDeclaration(m)) [name, t] = ['()', sig(m, c, count[m.kind])]
        else if (ts.isIndexSignatureDeclaration(m)) [name, t] = [m.parameters[0].type!.kind === K.NumberKeyword ? '#' : '$', T(m.type, c)]
        else if (ts.isComputedPropertyName(m.name)) { if (!/iterator/i.test(key(m))) continue; [name, t] = ['@', m.type?.typeArguments ? T(m.type.typeArguments[0], c) : ''] }
        else if (ts.isMethodSignature(m)) { if (m.type && ts.isTypePredicateNode(m.type) && count[key(m)] > 1) continue; t = sig(m, m.questionToken ? { ...c, cb: true } : c, count[key(m)]) }
        else if (ts.isSetAccessorDeclaration(m)) continue
        else { t = T(m.type, c); if (t.includes('(')) t = split(t, '|').find((x) => x.includes('('))! }
        if (name === 'prototype' || /\s/.test(name)) continue
        let e = types.get(name); if (!e) types.set(name, e = { t: [], old: true })
        if (e.old && !old) { e.old = false; e.t = [] }
        if (e.old === old && !e.t.includes(t)) e.t.push(t)
      }
    }
    for (const e of types.values()) e.t = one(worth(e.t))
    return types
  }
  // `Promise` next to `Promise<T>` says nothing.
  const result = (t: string) => /\)([\w.]+)(<|\[|$)[^()]*$/.exec(t) ?? []
  const worth = (t: string[]) => t.filter((x) => { const [, name, more] = result(x); return !name || more || /"/.test(x) || !t.some((y) => y !== x && result(y)[1] === name && result(y)[2] === '<') })
  // Overloads that differ only in what the table leaves out, are one.
  const one = (t: string[]) => t.length > 1 && t.every((x) => /^\([^()<]*\)[^()]*$/.test(x) && x.split(')')[1] === t[0].split(')')[1]) ? ['()' + t[0].split(')')[1]] : t
  const join = (t: string[]) => t.length > 1 ? t.join('&') : t[0] === '()' ? '' : t[0]
  function group(types: Members) {
    const groups = new Map<string, string[]>()
    for (const [name, { t, old }] of types) {
      if (old) continue
      const text = name === 'new' ? t.join('&') : join(t)
      if (text || !/^(new|\(\)|[@#$])$/.test(name)) add(groups, text, name)
    }
    return [...groups].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([t, names]) => t + ' ' + names.join(' ')).join(';')
  }

  const inherited = (name: string, out = new Set<string>()): Set<string> => { for (const d of ifaces.get(name) ?? []) { for (const m of d.members) out.add(m.name?.text); for (const h of d.heritageClauses ?? []) for (const t of h.types) inherited(t.expression.getText(), out) } return out }
  const stat = new Map<string, Members>(), globals: Members = new Map(), stars = new Set<string>()
  const side = (name: string): Members => { const i = name.lastIndexOf('.'); if (i < 0) return globals; const k = name.slice(0, i); if (!stat.has(k)) stat.set(k, new Map()); return stat.get(k)! }
  for (const [name, d] of vars) {
    if (d.old) continue
    const ns = name.replace(/[^.]+$/, ''), c: Context = { ns, tp: new Map() }
    const decls = d.type && ts.isTypeLiteralNode(d.type) ? [d.type] : d.type && ts.isTypeReferenceNode(d.type) && /Constructor$/.test(d.type.typeName.getText()) ? ifaces.get(find(ifaces, d.type.typeName.getText(), ns)!) : null
    if (!decls) { side(name).set(name.slice(ns.length), { t: [T(d.type, c)] }); continue }
    const m = members(decls!, c), n = m.get('new'), own = ifaces.has(name)
    if (n && own && n.t.every((t) => t === `()${name}`)) { m.delete('new'); stars.add(name) }
    // Constants are on the instances too.
    if (own) { const on = inherited(name); for (const k of m.keys()) if (/^[A-Z][A-Z0-9_]+$/.test(k) && on.has(k)) m.delete(k) }
    stat.set(name, new Map([...stat.get(name) ?? [], ...m]))
    if (ns) side(name).set(name.slice(ns.length), { t: ['.' + name] })
  }
  for (const [name, ds] of funcs) { const ns = name.replace(/[^.]+$/, ''); side(name).set(name.slice(ns.length), { t: [...new Set(ds.map((d: any) => sig(d, { ns, tp: new Map() }, ds.length)))], old: ds.every(dep) }) }
  const win = members([...ifaces.get('Window')!, ...ifaces.get('Window')![0].heritageClauses[0].types.flatMap((t: any) => ifaces.get(t.expression.getText()) ?? [])], { ns: '', tp: new Map() })
  for (const [k, e] of globals) if (win.has(k) && join(win.get(k)!.t) === join(e.t)) globals.delete(k)

  // Only what can be reached.
  const lines = new Map<string, string>(), queue: string[] = []
  const mark = (text: string) => { for (const m of text.matchAll(/"[^"]*"|\.?[A-Z][\w.]*/g)) if (m[0][0] !== '"') queue.push(m[0]) }
  const line = (name: string) => {
    if (lines.has(name)) return
    if (name[0] === '.') { const m = stat.get(name.slice(1)); if (!m) return; const g = group(m); if (g || !ifaces.has(name.slice(1))) { lines.set(name, `${name};${g}`); mark(g) } return }
    const ds = ifaces.get(name); if (!ds || SAME[name]) return
    const tp: string[] = ds[0].typeParameters?.map((p: any) => p.name.text) ?? []
    const c: Context = { ns: name.replace(/[^.]+$/, ''), tp: new Map(tp.map((t) => [t, t])), names: tp }
    const bases = name === 'Function' ? [] : union(ds.flatMap((d: any) => (d.heritageClauses ?? []).flatMap((h: any) => h.types.map((t: any) => T(t, c)))))
    const g = group(members(ds, c))
    lines.set(name, `${stat.has(name) ? stars.has(name) ? '*' : '-' : ''}${name}${tp.length ? `<${tp}>` : ''}${bases.length ? ':' + bases : ''}${g ? ';' + g : ''}`)
    mark(bases + ';' + g)
  }
  const g = group(globals)
  mark(g); queue.push('Window', 'Array', 'String', 'Number', 'Boolean', 'BigInt', 'Symbol', 'Object', 'Function', 'Promise', 'Generator', 'AsyncGenerator', 'RegExp', 'ImportMeta', 'Error')
  for (const n of vars.keys()) if (stat.has(n) && !vars.get(n).old) queue.push('.' + n, n)
  for (const n of spaces.keys()) queue.push('.' + n)
  while (queue.length) line(queue.pop()!)
  // The arrays of numbers differ in little more than their name. They share a base, as they do in the browser.
  for (const [name, l] of lines) if (/^(Big)?(Int|Uint|Float)\d+(Clamped)?Array$/.test(name)) {
    lines.set(name, l.replace(';', `:TypedArray<${name.startsWith('Big') ? 'i' : 'n'}>;`).replace(new RegExp(`(?<!^.)\\b${name}\\b`, 'g'), 'this'))
  }
  lines.set('TypedArray', lines.get('BigInt64Array')!.replace(/^[^;]*/, 'TypedArray<N>').replace(/\bi\b/g, 'N'))
  // The browser lists its CSS properties, and we take all but the old names from it (complete.ts). All of them are strings.
  lines.set('CSSStyleProperties', lines.get('CSSStyleProperties')!.replace(/ (?!webkit)\w+/g, '') + ' $')
  const bare = (x: string) => x.replace(/^\./, '')
  const text = ['!;' + g, ...[...lines].sort((a, b) => bare(a[0]) < bare(b[0]) ? -1 : 1).map((x) => x[1])].join('\n')

  // Left out is what the engine works out itself: what a base has as well, the event of `onclick`, which is the one of 'click',
  // that an event which is not in the map is an Event, and `addEventListener` where there is a map of the events.
  // And the constants of WebGL, which the browser lists (table.ts).
  const whole = tableOf(text)
  /** f gets the interface, and then those above it with what is given for their type parameters, until it gives something. */
  const climb = <T>(name: string, f: (face: Face, args: string[]) => T | undefined, args: string[] = []): T | undefined => {
    const face = whole.face(name)
    return face && (f(face, args) ?? above(face, f))
  }
  const above = <T>(face: Face, f: (face: Face, args: string[]) => T | undefined): T | undefined => {
    for (const base of face.bases) { const found = climb(base.n, f, base.a.map((a: Type) => a && !a.a?.length ? a.n : '?')); if (found !== undefined) return found }
  }
  const eventOf = (name: string, event: string) => {
    const map = climb(name, (f) => /<K:(\w+)>/.exec(f.m.get('addEventListener') ?? '')?.[1]) ?? 'GlobalEventHandlersEventMap'
    return climb(map, (f) => f.m.get(event)) ?? 'Event'
  }
  const worksOut = (face: Face, key: string, type: string) => {
    const same = (f: Face, args: string[]) => f.m.has(key) ? f.tp.reduce((t, p, i) => t.replace(new RegExp(`\\b${p}\\b`, 'g'), args[i] ?? ''), f.m.get(key)!) === type : undefined
    return (face.n === '!' ? climb('Window', same) : above(face, same))
      || face.n.endsWith('EventMap') && type === 'Event'
      || /^(add|remove)EventListener$/.test(key) && type === listener(`${face.n}EventMap`)
      || /^\.?WebGL2?RenderingContext/.test(face.n) && /^[A-Z][A-Z\dx_]+$/.test(key)
  }
  const shorten = (l: string) => {
    if (!l.includes(';')) return l
    const head = l.slice(0, l.indexOf(';')), face = whole.face(/[\w.!]+/.exec(head)![0])!, groups = new Map<string, string[]>()
    for (const [key, type] of face.m) {
      if (!worksOut(face, key, type)) add(groups, /^on/.test(key) && type === `(${eventOf(face.n, key.slice(2))})` ? '' : type, key)
    }
    return [head, ...[...groups].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([t, names]) => t + ' ' + names.join(' '))].join(';')
  }
  return text.split('\n').map(shorten).join('\n')
}
