// What is the type of the expression before the dot? Asks only what that question needs, over an acorn tree.
// A type that is not known is undefined. The kinds of types are in table.ts.
import type { parse as Parse } from 'acorn'
import { recover } from './recover.ts'
import { readType, tableOf, type Face, type Type } from './table.ts'

type Maybe = Type | undefined
type Args = Maybe[]
/** A type parameter to what it stands for. */
type Env = Map<string, Maybe>
/** Of acorn, with its parent and scope. Every kind of node has other fields. */
type Node = any
type Get = () => Maybe
type Variable = { name: string; gets: Get[]; node: Node }
type Scope = { names: Map<string, Variable>; up?: Scope; node?: Node }
/** An overload that fits a call. */
type Made = { sig: Type; env: Env; vars: Set<string>; self: Maybe }
export type Options = {
  /** The HTML of the dot, to look up elements in. */
  html?: string
  /** Also guesses what is nearly always true: that elements are HTML elements, for example. */
  loose?: boolean
}

const S: Type = { k: 'p', n: 's' }, N: Type = { k: 'p', n: 'n' }, B: Type = { k: 'p', n: 'b' }
const BOX: Record<string, string> = { s: 'String', n: 'Number', b: 'Boolean', i: 'BigInt', y: 'Symbol' }
const R = (n: string, ...a: Args): Type => ({ k: 'r', n, a }), list = (t?: Type) => R('Array', t)
const isFn = (n: Node) => /Function/.test(n?.type), isClass = (n: Node) => /^Class[DE]/.test(n?.type)
const keyOf = (p: Node) => p.computed ? p.key.type === 'Literal' ? String(p.key.value) : undefined : (p.key.type === 'PrivateIdentifier' ? '#' : '') + (p.key.name ?? p.key.value)
const propOf = (m: Node) => m.computed ? typeof m.property.value === 'string' ? m.property.value : undefined : (m.property.type === 'PrivateIdentifier' ? '#' : '') + m.property.name
const same = (a: Node, b: any) => a.k === b.k && (a.k === 'u' || a.k === 't' || a.k === 'f' || a.k === 'o' ? a === b : a.n === b.n && a.node === b.node)
/** One of these. Two of the same kind become one. */
const union = (...types: Args): Maybe => {
  const out: Type[] = []
  for (const t of types.flatMap((t) => t?.k === 'u' ? t.t : t ? [t] : [])) {
    const i = out.findIndex((o) => same(o, t))
    if (i < 0) out.push(t)
    else if (t.k === 'p' && out[i].v !== t.v) out[i] = { k: 'p', n: t.n }
    else if (t.k === 'r' && t.a.length) out[i] = R(t.n, ...Array.from({ length: Math.max(t.a.length, out[i].a.length) }, (_, j) => t.a[j] === out[i].a[j] ? t.a[j] : union(out[i].a[j], t.a[j])))
    if (t.on && i >= 0) out[i] = { ...out[i], on: union(out[i].on, t.on) }
    if (out.length > 12) break
  }
  return out.length > 1 ? { k: 'u', t: out } : out[0]
}
const parts = (t: Maybe) => t?.k === 'u' ? t.t : t ? [t] : []
const each = (t: Maybe, f: (t: Type) => Maybe): Maybe => t?.k === 'u' ? union(...t.t.map(f)) : t && f(t)

export const engine = (table: string, parse: typeof Parse) => {
  const lib = tableOf(table)
  /** Walks up the bases of an interface: f gets each with its type arguments, until it gives something. */
  const climb = <T>(name: string, args: Args, f: (face: Face, env: Env) => T | undefined, depth = 0): T | undefined => {
    const face = lib.face(name)
    if (!face || depth > 9) return
    const env = new Map(face.tp.map((p, i) => [p, args[i]]))
    const found = f(face, env)
    if (found !== undefined) return found
    for (const b of face.bases) if (b?.k === 'r') { const r = climb(b.n, b.a.map((a: Node) => make(a, env)), f, depth + 1); if (r !== undefined) return r }
  }
  const isA = (name: string, base: string) => !!climb(name, [], (f: any) => f.n === base || undefined)
  /** A type of the table, with its type parameters filled in. */
  const make = (t: Maybe, env?: Env, self?: Type): Maybe => {
    if (!t) return
    switch (t.k) {
      case 'p': case 'c': return t
      case 'this': return self
      case 'u': return union(...t.t.map((x: Type) => make(x, env, self)))
      case 't': return { k: 't', e: t.e.map((x: Type) => make(x, env, self)) }
      case 'fn': return { k: 'f', f: [t], env, self }
      case 'over': return { k: 'f', f: t.f, env, self }
      case 'o': return { k: 'o', m: t.m, env }
      case 'at': { const key = make(t.i, env); return key?.v !== undefined ? climb(t.o, [], (f: any) => f.m.has(key.v) ? make(lib.type(f.m.get(key.v)), new Map()) : undefined) : undefined }
      case 'r':
        if (env?.has(t.n)) return env.get(t.n)
        if (t.n === 'Awaited') return awaited(make(t.a[0], env, self))
        if (t.n === 'FlatArray') return each(element(make(t.a[0], env, self)), (x: Type) => element(x) && (x.k === 't' || x.n === 'Array') ? element(x) : x)
        return lib.has(t.n) ? { k: 'r', n: t.n, a: t.a.map((x: Type) => make(x, env, self)) } : undefined
    }
  }
  const libMember = (name: string, args: any, key: any, self?: Type): Maybe | null => climb<Maybe | null>(name, args, (f, env) => f.m.has(key) ? make(lib.type(f.m.get(key)!), env, self) ?? (key[0] === 'o' && key[1] === 'n' && f.m.get(key) === '' ? handler(name, key) ?? null : null) : undefined)
  /** Elements whose events come from themselves, not from something in them. */
  const LEAF = /^HTML(Input|TextArea|Select|Image|Video|Audio|Media|Canvas|IFrame)Element$/
  const awaited = (t: Maybe): Maybe => each(t, (x: Type) => x.k === 'r' && x.n === 'Promise' ? awaited(x.a[0]) : x)
  /** What iterating gives. */
  const element = (t: Maybe): Maybe => each(t, (x: Type) => x.k === 't' ? union(...x.e) : x.k === 'p' ? x.n === 's' ? S : undefined : x.k === 'r' ? libMember(x.n, x.a, '@', x) ?? libMember(x.n, x.a, '#', x) ?? undefined : undefined)
  /** `onclick`: a function with the event of 'click'. */
  const handler = (name: string, key: string): Maybe => {
    const map = climb(name, [], (f: any) => /<K:(\w+)>/.exec(f.m.get('addEventListener') ?? '')?.[1])
    return !map ? undefined : { k: 'f', f: [{ k: 'fn', tp: [], p: [libMember(map, [], key.slice(2)) ?? R('Event')] }], env: new Map() }
  }

  /** Everything about one text. `elements`: from the HTML, [{ tag, id, classes }]. */
  const analyse = (text: string, { html, loose = true }: Options, caret: number) => {
    const comments = new Map()
    const ast = recover(parse, text, caret, (block, value, start, end) => { if (block && value[0] === '*') comments.set(end, value) })
    if (!ast) return
    const code = ast.code
    const refs = new Map(), props = new Map(), returns = new Map(), expandos = new Map()
    const push = (m: Node, k: any, v: any) => m.has(k) ? m.get(k).push(v) : m.set(k, [v])
    let caretNode: Node

    // One walk: parents, scopes, and where each name is used.
    const declare = (scope: Scope, pattern: Node, get: Get, node: Node) => {
      if (!pattern) return
      if (pattern.type === 'Identifier') { const old = scope.names.get(pattern.name); if (old) old.gets.push(get); else scope.names.set(pattern.name, { name: pattern.name, gets: [get], node }) }
      else if (pattern.type === 'AssignmentPattern') declare(scope, pattern.left, () => get() ?? type(pattern.right), node)
      else if (pattern.type === 'RestElement') declare(scope, pattern.argument, get, node)
      else if (pattern.type === 'ObjectPattern') for (const p of pattern.properties) declare(scope, p.type === 'RestElement' ? p.argument : p.value, p.type === 'RestElement' ? get : () => member(get(), keyOf(p)), node)
      else if (pattern.type === 'ArrayPattern') pattern.elements.forEach((e: Node, i: number) => e && declare(scope, e, e.type === 'RestElement' ? () => list(element(get())) : () => at(get(), i), node))
    }
    const walk = (n: Node, parent: Node, scope: Scope, fn: Node) => {
      n.parent = parent
      n.scope = scope
      const t = n.type
      if (t === 'Identifier') { push(refs, n.name, n); return }
      if (t === 'Literal') return
      if (isFn(n)) {
        if (n.id && t === 'FunctionDeclaration') declare(scope, n.id, () => ({ k: 'j', node: n }), n)
        scope = { names: new Map(), up: scope }
        if (n.id && t === 'FunctionExpression') declare(scope, n.id, () => ({ k: 'j', node: n }), n)
        n.params.forEach((p: Node, i: number) => declare(scope, p, () => param(n, i), { param: i, fn: n }))
        fn = scope
        fn.node = n
        returns.set(n, n.expression ? [n.body] : [])
      } else if (isClass(n)) {
        if (n.id) declare(scope, n.id, () => ({ k: 'x', node: n }), n)
      } else if (t === 'BlockStatement' && !isFn(parent) || /^For|^Switch/.test(t) || t === 'CatchClause') {
        scope = { names: new Map(), up: scope }
        if (t === 'CatchClause') declare(scope, n.param, () => R('Error'), n)
      } else if (t === 'VariableDeclaration') {
        const into = n.kind === 'var' ? fn : scope
        for (const d of n.declarations) {
          const loop = /^For(Of|In)/.test(parent.type) && parent.left === n
          declare(into, d.id, () => doc(n, 'type') ?? (loop ? parent.type === 'ForInStatement' ? S : parent.await ? awaited(element(type(parent.right))) : element(type(parent.right)) : type(d.init)), d)
        }
      } else if (t === 'ReturnStatement') { if (n.argument && fn.node) returns.get(fn.node).push(n.argument) }
      else if (t === 'YieldExpression') { if (fn.node) push(returns, 'yield' + fn.node.start, n) }
      else if (t === 'MemberExpression') {
        const key = propOf(n)
        if (key) push(props, key, n); else push(props, '[]', n)
        if (n.property.start === caret && !n.computed) caretNode = n
        if (parent.type === 'AssignmentExpression' && parent.left === n && key && n !== caretNode) push(expandos, n.object.type === 'ThisExpression' ? 'this' : n.object.name ?? n.object.property?.name, n)
      }
      else if (t === 'ImportDeclaration') for (const s of n.specifiers) declare(scope, s.local, () => undefined, n)
      for (const k in n) {
        if (k === 'parent' || k === 'scope' || k === 'type') continue
        const v = n[k]
        if (Array.isArray(v)) for (const x of v) x?.type && walk(x, n, scope, fn)
        else if (v?.type && !((k === 'property' || k === 'key') && !n.computed && v.type === 'Identifier' && !(t === 'Property' && n.shorthand)) && !(t === 'Property' && n.shorthand && k === 'key')) walk(v, n, scope, fn)
      }
    }
    const top = { names: new Map() }
    walk(ast, null, top, top)

    // Asked for again and again: remembered. A question that needs its own answer gets "not known".
    const memo = new Map(), busy = new Map()
    let low = Infinity, steps = 0
    const once = <T>(key: unknown, f: () => T): T | undefined => {
      if (memo.has(key)) return memo.get(key)
      if (busy.has(key)) { low = Math.min(low, busy.get(key)); return }
      const depth = busy.size
      if (depth > 150 || ++steps > 20000) return
      busy.set(key, depth)
      const before = low
      low = Infinity
      const t = f()
      busy.delete(key)
      // An answer that a circle cut short is only for who asked.
      if (low >= depth) { memo.set(key, t); low = before } else low = Math.min(low, before)
      return t
    }

    const binding = (n: Node) => { for (let s = n.scope; s; s = s.up) if (s.names.has(n.name)) return s.names.get(n.name) }
    /** The JSDoc type for a node: @type, @returns, or @param with this name. */
    const doc = (n: Node, tag: string, name?: string): Maybe => {
      if (!comments.size) return
      for (let at = n; at; at = at.parent) {
        if (/^(Export|VariableDeclaration$|MethodDefinition|Property|ExpressionStatement|AssignmentExpression)/.test(at.type) || at === n) {
          const c = comments.get(code.slice(0, at.start).trimEnd().length)
          if (c) {
            const re = new RegExp(`@${tag}\\s*\\{`, 'g')
            while (re.exec(c)) {
              let end = re.lastIndex, d = 1
              for (; d && end < c.length; end++) d += (c[end] === '{' ? 1 : c[end] === '}' ? -1 : 0)
              if (name && !new RegExp(`^\\s*\\[?${name.replace('$', '\\$')}\\b`).test(c.slice(end))) continue
              return written(c.slice(re.lastIndex, end - 1), n)
            }
          }
        }
        if (at !== n && /Statement$|Declaration$|Function|^Class/.test(at.type)) return
      }
    }
    const SHORT = { __proto__: null, string: 's', number: 'n', boolean: 'b', bigint: 'i', symbol: 'y', any: '', unknown: '', null: '', undefined: '', void: '', object: '', Object: '', String: 's', Number: 'n', Boolean: 'b' } as unknown as Record<string, string>
    const written = (t: string, n: Node): Maybe => {
      t = t.replace(/[\s?!=]|\.(?=<)/g, '').replace(/'/g, '"').replace(/[\w$]+/g, (w: string) => SHORT[w] ?? w).replace(/\{([^{}]*)\}/g, (_: any, x: Type) => `{${x.replace(/(\w+):([^,;]*)[,;]?/g, (_: any, k: any, v: any) => `${v} ${k};`)}}`)
      try {
        const own = n.scope && /^[\w$]+$/.test(t) && binding({ name: t, scope: n.scope })
        if (own) return instance(own.gets[0]())
        return make(readType(t), new Map())
      } catch {}
    }

    // An element of a page is nearly always an HTML element, and that has all that Element has.
    const soft = (t: Maybe) => loose ? each(t, (x: Type) => x.k === 'r' && /^(Element|ParentNode)$/.test(x.n) ? { ...x, n: 'HTMLElement' } : x) : t
    const type = (n: Node): Maybe => n && once(n, () => soft(narrow(n, infer(n))))

    const variable = (n: Node) => {
      const b = binding(n)
      if (!b) return n.name === 'undefined' ? undefined : global(n.name)
      return once(b, () => {
        const first = union(...b.gets.map((g: any) => g()))
        // `const` and most `let`s are done here.
        const later = (refs.get(b.name) ?? []).filter((r: Node) => r.parent.type === 'AssignmentExpression' && r.parent.left === r && r !== caretNode && /^(=|\?\?=|\|\|=)$/.test(r.parent.operator) && binding(r) === b)
        return later.length ? union(first, ...later.map((r: Node) => type(r.parent.right))) : first
      })
    }
    const global = (name: string): Maybe => {
      const own = lib.face('!')!.m.get(name)
      if (own !== undefined) return make(lib.type(own), new Map())
      if (lib.has('.' + name) || lib.face(name)?.ctor) return { k: 'c', n: name }
      return libMember('Window', [], name) ?? undefined
    }

    /** Tests that must hold where the node is: `x instanceof C`, `typeof x === 'string'`. */
    const narrow = (n: Node, t: Maybe) => {
      if (n.type !== 'Identifier' && n.type !== 'MemberExpression' || !/instanceof|typeof|matches|tagName/.test(code)) return t
      const key = code.slice(n.start, n.end)
      const test = (c: Node, yes: boolean): any => {
        if (!c || n.start >= c.start && n.end <= c.end) return
        if (c.type === 'UnaryExpression' && c.operator === '!') return test(c.argument, !yes)
        if (c.type === 'LogicalExpression' && c.operator === (yes ? '&&' : '||')) return test(c.left, yes) ?? test(c.right, yes)
        if (c.type === 'BinaryExpression' && /^[=!]==?$/.test(c.operator)) {
          if ((c.operator[0] === '=') !== yes) yes = false; else yes = true
          const l = c.left, v = c.right.value
          if (l.type === 'UnaryExpression' && l.operator === 'typeof' && code.slice(l.argument.start, l.argument.end) === key) { const x = ({ string: S, number: N, boolean: B, function: R('Function') } as Record<string, Type>)[v]; return x && (yes ? x : { not: x }) }
          if (!yes) return
          if (l.type === 'MemberExpression' && propOf(l) === 'tagName' && code.slice(l.object.start, l.object.end) === key && typeof v === 'string') return tag(v.toLowerCase())
          return
        }
        if (c.type === 'BinaryExpression' && c.operator === 'instanceof' && code.slice(c.left.start, c.left.end) === key) { const x = instance(type(c.right)); return x && (yes ? x : { not: x }) }
        if (!yes) return
        if (loose && c.type === 'CallExpression' && c.callee.type === 'MemberExpression' && propOf(c.callee) === 'matches' && code.slice(c.callee.object.start, c.callee.object.end) === key) return bySelector(c.arguments[0]?.value) ?? R('HTMLElement')
      }
      for (let at = n, p = n.parent; p; at = p, p = p.parent) {
        let found
        if (p.type === 'IfStatement' || p.type === 'ConditionalExpression') { if (at !== p.test) found = test(p.test, at === p.consequent) }
        else if (p.type === 'LogicalExpression') { if (at === p.right && p.operator !== '??') found = test(p.left, p.operator === '&&') }
        else if (p.type === 'WhileStatement') { if (at === p.body) found = test(p.test, true) }
        else if (p.type === 'BlockStatement' || p.type === 'Program') for (const s of p.body) {
          if (s === at) break
          if (s.type === 'IfStatement' && !s.alternate && /^(Return|Throw|Continue|Break)/.test((s.consequent.type === 'BlockStatement' ? s.consequent.body.at(-1) : s.consequent)?.type)) found = test(s.test, false) ?? found
        }
        if (found?.not) { if (t?.k === 'u') t = union(...t.t.filter((x: Type) => !same(x, found.not))) }
        else if (found) {
          // Narrower than what is known, or not known at all.
          if (t?.k === 'u') return union(...t.t.filter((x: Type) => same(x, found))) ?? found
          return found
        }
        if (isFn(p) && p.type === 'FunctionDeclaration') break
      }
      return t
    }

    // The page's own elements.
    const elements = html === undefined ? undefined : once('html', () => [...html.matchAll(/<([a-z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*))?)*)/gi)].map(([, name, attributes]) => {
      const get = (a: Node) => { const m = new RegExp(`\\s${a}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]*))`, 'i').exec(attributes); return m ? m[1] ?? m[2] ?? m[3] : '' }
      return { tag: name.toLowerCase(), id: get('id'), classes: get('class').split(/\s+/) }
    }))
    const tag = (name: string) => name.includes('-') ? custom(name) : libMember('HTMLElementTagNameMap', [], name) ?? libMember('SVGElementTagNameMap', [], name) ?? undefined
    const custom = (name: string) => { for (const m of props.get('define') ?? []) if (m.parent.type === 'CallExpression' && m.parent.arguments[0]?.value === name) return instance(type(m.parent.arguments[1])) }
    /** The element for a selector: by its tag, or by its id or class in the HTML. */
    const bySelector = (selector: any) => {
      if (typeof selector !== 'string') return
      const found = selector.split(',').map((one) => {
        const last = /(?:^|[\s>+~])([^\s>+~]+)$/.exec(one.trim().replace(/\[[^\]]*\]|::?[\w-]+(\([^)]*\))?/g, ''))?.[1] ?? ''
        const name = /^[a-z][\w-]*/i.exec(last)?.[0]
        if (name) return tag(name.toLowerCase()) ?? null
        const id = /#([\w-]+)/.exec(last)?.[1], classes = [...last.matchAll(/\.([\w-]+)/g)].map((m) => m[1])
        if (!elements || !id && !classes.length) return null
        const tags = [...new Set(elements.filter((e: Node) => (!id || e.id === id) && classes.every((c) => e.classes.includes(c))).map((e: Node) => e.tag))]
        return tags.length ? tags.map((t) => tag(t) ?? null) : null
      }).flat()
      const all = [...new Set(found.map((t) => t?.n))]
      return all.length === 1 && found[0] ? found[0] : undefined
    }

    // Members
    const instance = (t: Maybe) => each(t, (x: Type) => x.k === 'x' ? { k: 'i', node: x.node } : x.k === 'j' ? { k: 'i', node: x.node } : x.k === 'c' ? R(x.n) : undefined)
    const methodsOf = (node: Node) => node.body.body ?? []
    /** The class or old-style constructor function that `this` belongs to. */
    const owner = (n: Node) => {
      let at = n
      for (let p = n.parent; p; at = p, p = p.parent) {
        if (p.type === 'PropertyDefinition') return p.value === at ? { side: p.static, node: p.parent.parent } : undefined
        if (p.type === 'StaticBlock') return { side: true, node: p.parent.parent }
        if (!isFn(p) || p.type === 'ArrowFunctionExpression') continue
        const q = p.parent
        if (q.type === 'MethodDefinition') return { side: q.static, node: q.parent.parent }
        if (q.type === 'Property' && (props.get(keyOf(q)) ?? []).some((m: Node) => m.parent.type === 'NewExpression' && m.parent.callee === m)) return { node: p }
        if (q.type === 'Property') return q.kind === 'init' && /^(get|set)$/.test(keyOf(q) ?? '') && q.parent.parent.type !== 'VariableDeclarator' ? undefined : { literal: q.parent }
        if (q.type === 'AssignmentExpression' && q.left.type === 'MemberExpression') {
          const o = q.left.object
          if (o.type === 'MemberExpression' && propOf(o) === 'prototype') { const f = type(o.object); if (f?.k === 'j' || f?.k === 'x') return { node: f.node } }
          return { on: o }
        }
        if (q.type === 'CallExpression' && q.callee.type === 'MemberExpression' && propOf(q.callee) === 'addEventListener') return { on: q.callee.object }
        return { node: p, loose: true }
      }
    }
    const self = (n: Node): Maybe => {
      const o = owner(n)
      if (!o) return
      if (o.literal) return type(o.literal)
      if (o.on) return type(o.on)
      if (o.loose && !(expandos.get('this') ?? []).some((m: Node) => owner(m.object)?.node === o.node)) return
      return { k: o.side ? 'x' : 'i', node: o.node }
    }
    /** name -> the ways its type is found, for a class (side 'x'), its instances ('i') or an object literal ('l'). */
    const table = (k: Type['k'], node: Node) => once(k + node.start, () => {
      const m = new Map<string, Get[]>()
      if (k === 'l') {
        for (const p of node.properties) {
          if (p.type === 'SpreadElement') { for (const name of names(type(p.argument), true)) m.set(name, [() => member(type(p.argument), name)]) }
          else { const key = keyOf(p); if (key !== undefined) m.set(key, [() => p.kind === 'get' ? result(p.value) : p.kind === 'set' ? undefined : type(p.value)]) }
        }
      } else if (isClass(node)) for (const p of methodsOf(node)) {
        if (!p.key || !!p.static !== (k === 'x') || p.kind === 'constructor') continue
        const key = keyOf(p)
        if (key !== undefined && !(p.kind === 'set' && m.has(key))) m.set(key, [() => p.kind === 'get' ? result(p.value) : p.kind === 'set' ? undefined : p.kind === 'method' ? { k: 'j', node: p.value } : p.value ? doc(p, 'type') ?? type(p.value) : doc(p, 'type')])
      }
      const put = (e: Node) => push(m, propOf(e), () => doc(e.parent, 'type') ?? type(e.parent.right))
      const fixed = new Set(m.keys())
      for (const e of expandos.get('this') ?? []) { if (k === 'j') break; const o = owner(e.object); if (o && (k === 'l' ? o.literal === node : o.node === node && !!o.side === (k === 'x')) && !(fixed.has(propOf(e)) && k === 'l')) put(e) }
      if (k === 'l' || k === 'x') {
        const name = named(node)
        if (name) for (const e of expandos.get(name) ?? []) if (e.object.type === 'Identifier' && isOf(e.object, node)) put(e)
      }
      if (k === 'i' && node.id) for (const e of expandos.get('prototype') ?? []) if (e.object.object?.name === node.id.name) put(e)
      return m
    }) ?? new Map<string, Get[]>()
    /** The variable a value is first given to. */
    const named = (node: Node) => node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration' ? node.id?.name : node.parent?.type === 'VariableDeclarator' ? node.parent.id.name : node.parent?.type === 'AssignmentExpression' ? node.parent.left.name ?? undefined : undefined
    const isOf = (ref: Node, node: Node) => { const b = binding(ref); return !!b && (b.node === node || b.node === node.parent || node.parent?.type === 'AssignmentExpression' && binding(node.parent.left) === b) }

    const parentOf = (node: Node) => isClass(node) && node.superClass ? type(node.superClass) : undefined
    const member = (t: Maybe, key?: string): Maybe => {
      if (!t || key === undefined) return
      const plain = (name: string, args: Args = []) => libMember(name, args, key, t) ?? undefined
      switch (t.k) {
        case 'u': return union(...t.t.map((x: Type) => member(x, key)))
        case 'p': return plain(BOX[t.n]) ?? plain('Object')
        case 't': return key === 'length' ? N : plain('Array', [union(...t.e)])
        case 'r': {
          if (loose && t.on && key === 'target') {
            const own = each(t.on, (x: Type) => x.k !== 'r' || LEAF.test(x.n) || !isA(x.n, 'Node') && x.n !== 'Window' ? x : undefined)
            return own ?? (/^(input|change)$/.test(t.ev) ? R('HTMLInputElement') : R('HTMLElement'))
          }
          if (t.on && key === 'currentTarget') return t.on
          const v = libMember(t.n, t.a, key, t) ?? libMember(t.n, t.a, '$', t)
          if (v || t.n !== 'Window') return v ?? plain('Object')
          return global(key) ?? union(...(expandos.get('window') ?? []).filter((e: Node) => propOf(e) === key).map((e: Node) => type(e.parent.right)))
        }
        case 'c': return (libMember('.' + t.n, [], key) ?? (key === 'prototype' ? R(t.n) : /^[A-Z_\d]+$/.test(key) ? libMember(t.n, [], key) : plain('Function'))) || undefined
        case 'o': { const v = t.m.get(key) ?? t.m.get('$'); return v === undefined ? undefined : make(lib.type(v), t.env, t) }
        case 'f': case 'j': case 'b': return t.k === 'j' && expandos.has(named(t.node)) && table('x', t.node).get(key)?.[0]() || plain('Function')
        case 'l': { const v = table('l', t.node).get(key); return v ? union(...v.map((f: any) => f())) : plain('Object') }
        case 'i': case 'x': {
          const v = table(t.k, t.node).get(key)
          if (v) return once(`${t.k}${t.node.start}.${key}`, () => union(...v.map((f: any) => f())))
          const up = parentOf(t.node)
          // Once, because a class can extend itself.
          return up ? once(`up${t.k}${t.node.start}.${key}`, () => each(t.k === 'i' ? instance(up) : up, (x: Type) => rebind(member(x, key), t))) : t.k === 'x' ? key === 'prototype' ? { k: 'i', node: t.node } : plain('Function') : plain('Object')
        }
      }
    }
    // `this` in a function of a base is the class that was asked.
    const rebind = (t: Maybe, self: Maybe) => t?.k === 'f' ? { ...t, self } : t
    /** A tuple's or list's item. */
    const at = (t: Maybe, i: number) => each(t, (x: Type) => x.k === 't' ? x.e[i] : element(x))
    /** All names, or with `own` only those that a spread copies. */
    const names = (t: Maybe, own = false, out = new Set<string>(), seen = new Set<Node>()) => {
      const from = (name: string) => { climb(name, [], (f: any) => { for (const k of f.m.keys()) if (/^[\w$]/.test(k) && !/^(new|\$)$/.test(k)) out.add(k) }) }
      switch (t?.k) {
        case 'u': t.t.forEach((x: Type) => names(x, own, out, seen)); break
        case 'p': if (!own) from(BOX[t.n]); break
        case 't': if (!own) from('Array'); break
        case 'r': from(t.n); if (t.n === 'Window') { from('!'); lib.statics().forEach((k) => out.add(k)); for (const e of expandos.get('window') ?? []) out.add(propOf(e)) } break
        case 'c': from('.' + t.n); if (lib.has(t.n)) { climb(t.n, [], (f: any) => { for (const k of f.m.keys()) if (/^[A-Z][A-Z_\d]+$/.test(k)) out.add(k) }); from('Function'); out.add('prototype') } break
        case 'o': for (const k of t.m.keys()) if (/^[\w$]/.test(k) && k !== '$') out.add(k); break
        case 'f': case 'j': case 'b': if (t.k === 'j') for (const k of table('x', t.node).keys()) out.add(k); if (!own) from('Function'); break
        case 'l': case 'i': case 'x':
          if (seen.has(t.node)) break
          seen.add(t.node)
          for (const k of table(t.k, t.node).keys()) if (k[0] !== '#' || inside(t.node)) out.add(k)
          if (t.k !== 'l') { const up = parentOf(t.node); if (up) names(t.k === 'i' ? instance(up) : up, own, out, seen); else if (t.k === 'x') { from('Function'); out.add('prototype') } }
      }
      return out
    }
    const inside = (node: Node) => caretNode?.start >= node.start && caretNode.end <= node.end

    // Functions
    const result = (fn: Node) => once('return' + fn.start, () => {
      const said = doc(fn, 'returns?')
      if (said) return said
      if (fn.generator) return R(fn.async ? 'AsyncGenerator' : 'Generator', union(...(returns.get('yield' + fn.start) ?? []).map((y: any) => y.delegate ? element(type(y.argument)) : type(y.argument))))
      const t = union(...returns.get(fn).map(type))
      return fn.async ? R('Promise', awaited(t)) : t
    })
    const param = (fn: Node, i: number) => once(`param${fn.start}.${i}`, () => {
      const p = fn.params[i], rest = p.type === 'RestElement'
      const name = p.name ?? p.left?.name ?? p.argument?.name
      const said = name && doc(fn, 'param', name)
      if (said) return said
      const given = expected(fn)
      if (given) { const t = paramOf(given, i, rest); if (t) return t }
      if (loose && !i && fn.parent.type === 'CallExpression' && fn.parent.callee.type === 'MemberExpression' && propOf(fn.parent.callee) === 'catch') return R('Error')
      const t = calledWith(fn, i, rest)
      return t ?? (p.type === 'AssignmentPattern' ? type(p.right) : rest ? list() : undefined)
    })
    /** Parameter i of a function type. */
    const paramOf = (t: Maybe, i: number, rest: boolean): Maybe => {
      for (const x of parts(t)) {
        if (x.k === 'f') {
          const f = x.f[0], last = f.p.at(-1)
          if (rest) return list(union(...f.p.slice(i).map((q: Node) => q?.k === 'rest' ? element(make(q.t, x.env, x.self)) : make(q, x.env, x.self))))
          const t = last?.k === 'rest' && i >= f.p.length - 1 ? at(make(last.t, x.env, x.self), i - f.p.length + 1) : make(f.p[i], x.env, x.self)
          return x.on && t?.k === 'r' && !i ? { ...t, on: x.on, ev: x.ev } : t
        }
        if (x.k === 'b') { const r = usedWith(x.uses(), i, rest); if (r) return r }
      }
    }
    /** What a function is called with, from where its name is used. */
    const calledWith = (fn: Node, i: number, rest: boolean): Maybe => {
      const p = fn.parent, up = p.type === 'MethodDefinition' || p.type === 'Property' || p.type === 'PropertyDefinition' ? p : null
      if (p.type === 'CallExpression' && p.callee === fn) return rest ? list(union(...p.arguments.slice(i).map(type))) : type(p.arguments[i])
      if (up?.kind === 'constructor') {
        const node = up.parent.parent
        return usedWith(uses(node), i, rest, 'NewExpression')
      }
      if (up?.kind === 'set') return union(...(props.get(keyOf(up)) ?? []).filter((m: Node) => m.parent.type === 'AssignmentExpression' && m.parent.left === m && holds(type(m.object), up)).map((m: Node) => type(m.parent.right)))
      if (up) return usedWith((props.get(keyOf(up)) ?? []).filter((m: Node) => m !== caretNode && holds(type(m.object), up)), i, rest)
      if (p.type === 'AssignmentExpression' && p.left.type === 'MemberExpression') return usedWith((props.get(propOf(p.left)) ?? []).filter((m: Node) => m !== p.left && m !== caretNode), i, rest)
      return usedWith(uses(fn), i, rest)
    }
    const uses = (node: Node) => { const name = node.id?.name ?? named(node); return (refs.get(name) ?? []).filter((r: Node) => isOf(r, node) && r.parent.id !== r) }
    const holds = (t: Maybe, p: Node) => parts(t).some((x: Type) => { const node = p.type === 'Property' ? p.parent : p.parent.parent; for (let c: Maybe = x, d = 0; c && d < 9; c = parentOf(c.node), d++) { if (c.node === node) return true; if (!c.node) return false } return false })
    const usedWith = (uses: Node[], i: number, rest: boolean, only = 'CallExpression'): Maybe => {
      const found = []
      for (let r of uses.slice(0, 20)) {
        // fn.bind(this) is the function too.
        if (r.parent.type === 'MemberExpression' && r.parent.object === r && propOf(r.parent) === 'bind' && r.parent.parent.type === 'CallExpression' && r.parent.parent.arguments.length < 2) r = r.parent.parent
        const p = r.parent
        if (p.type === only && p.callee === r) found.push(rest ? list(union(...p.arguments.slice(i).map(type))) : p.arguments.some((a: Node, k: any) => a.type === 'SpreadElement' && k <= i) ? undefined : type(p.arguments[i]))
        else if (only === 'CallExpression' && !(p.type === 'CallExpression' && p.callee === r)) { const t = expected(r); if (t) found.push(paramOf(t, i, rest)) }
      }
      return union(...found)
    }
    /** The type that the place of a node asks for: of a parameter, or of a property that gets it. */
    const expected = (n: Node): Maybe => {
      const p = n.parent
      switch (p.type) {
        case 'CallExpression': case 'NewExpression': { const i = p.arguments.indexOf(n); return i < 0 ? undefined : argument(p, i) }
        case 'AssignmentExpression':
          if (p.left.type === 'Identifier' && !binding(p.left)) { const f: Maybe = global(p.left.name); return f?.k === 'f' ? { ...f, on: R('Window'), ev: p.left.name.slice(2) } : undefined }
          return p.right === n && p.left.type === 'MemberExpression' ? each(type(p.left.object), (x: Type) => { const f = x.k === 'r' || x.k === 'i' ? member(x, propOf(p.left)) : undefined; return f?.k === 'f' ? { ...f, on: x, ev: propOf(p.left).slice(2) } : undefined }) : undefined
        case 'Property': return p.parent.type === 'ObjectExpression' ? member(expected(p.parent), keyOf(p)) : undefined
        case 'ArrayExpression': return element(expected(p))
        case 'ConditionalExpression': case 'LogicalExpression': return expected(p)
      }
    }
    /** What a function that is called wants for argument i. */
    const argument = (call: Node, i: number): Maybe => {
      const callee = type(call.callee)
      for (const f of parts(callee)) {
        if (f.k === 'j' || f.k === 'x' && isClass(f.node)) {
          const fn = f.k === 'j' ? f.node : methodsOf(f.node).find((m: Node) => m.kind === 'constructor')?.value
          const p = fn?.params[i], name = p?.name ?? p?.left?.name
          if (name) return { k: 'b', uses: () => (refs.get(name) ?? []).filter((r: Node) => r !== p && r !== p.left && binding(r)?.node?.fn === fn) }
          continue
        }
        const made = pick(call, call.type === 'NewExpression' ? member(f, 'new') : f.k === 'c' ? member(f, '()') : f)
        if (made) { const p = made.sig.p.at(-1)?.k === 'rest' && i >= made.sig.p.length - 1 ? made.sig.p.at(-1).t : made.sig.p[i]; const t = make(p, made.env, made.self); return t?.k === 'f' && call.callee.type === 'MemberExpression' && propOf(call.callee) === 'addEventListener' ? { ...t, on: type(call.callee.object), ev: call.arguments[0]?.value } : t?.k === 'f' && call.callee.name === 'addEventListener' ? { ...t, on: R('Window'), ev: call.arguments[0]?.value } : t }
      }
    }
    /** The overload that fits the arguments, with what they say about its type parameters. Functions among them are not looked into. */
    const pick = (call: Node, f: any) => {
      if (f?.k !== 'f') return
      const args = call.arguments, given = args.map((a: Node) => a.type === 'SpreadElement' ? undefined : a)
      const attempt = (sig: Type) => {
        const env: Env = new Map(f.env)
        for (const p of sig.tp) env.set(p.n, undefined)
        const keys = new Map<string, string>(sig.tp.filter((p: Node) => p.key).map((p: Node) => [p.n, p.key])), vars = new Set<string>(sig.tp.map((p: Node) => p.n))
        const fits = sig.p.every((p: Node, i: number) => {
          if (!p) return true
          const rest = p.k === 'rest'
          const some = rest ? args.slice(i) : given[i] ? [given[i]] : []
          return some.every((a: Node) => bind(rest ? p.t.k === 'r' && p.t.n === 'Array' ? p.t.a[0] : undefined : p, a.type === 'SpreadElement' ? element(type(a.argument)) : type(a), env, vars, keys))
        })
        return fits && { sig, env, vars, self: f.self }
      }
      let second
      for (const sig of f.f) {
        const made = attempt(sig)
        if (!made) continue
        if (f.f.length === 1 || sig.p.length === args.length || sig.p.length > args.length && !sig.p[args.length]) return made
        second ??= made
      }
      return second
    }
    /** Learns type parameters from an argument. False when the argument cannot be meant. */
    const bind = (p: Node, t: Maybe, env: Env, vars: Set<string>, keys = new Map<string, string>()): boolean => {
      if (!p || !t) return !(p?.k === 'p' && p.v !== undefined) && !(p?.k === 'r' && keys.has(p.n))
      if (p.k === 'r' && vars.has(p.n)) {
        const map = keys.get(p.n)
        if (map) { if (t.k !== 'p' || t.v === undefined || climb(map, [], (f: any) => f.m.has(t.v) || undefined) === undefined) return false }
        const old = env.get(p.n)
        env.set(p.n, old ? union(old, t) : t)
        return true
      }
      if (t.k === 'u') return t.t.map((x: Type) => bind(p, x, env, vars, keys)).some(Boolean)
      switch (p.k) {
        case 'p': return t.k === 'p' && t.n === p.n && (p.v === undefined || p.v === t.v)
        case 'u': {
          const sure = p.t.filter((x: Type) => !(x.k === 'r' && vars.has(x.n)))
          return sure.some((x: Type) => bind(x, t, env, vars, keys)) || p.t.some((x: Type) => x.k === 'r' && vars.has(x.n) && bind(x, t, env, vars, keys))
        }
        case 'fn': return t.k === 'j' || t.k === 'f' || t.k === 'b' || t.k === 'c' || t.k === 'x' || t.k === 'r' && t.n === 'Function'
        case 't': if (t.k === 't') { p.e.forEach((x: Type, i: number) => bind(x, t.e[i], env, vars, keys)); return true } if (t.k === 'r' && t.n === 'Array') { p.e.forEach((x: Type) => bind(x, t.a[0], env, vars, keys)); return true } return false
        case 'o': if (!p.m.has('$')) return true; if (t.k === 'p' || t.k === 't' || t.k === 'r' && t.n === 'Array') return false; bind(lib.type(p.m.get('$')), values(t), env, vars, keys); return true
        case 'r': {
          if (env.has(p.n)) { const w = env.get(p.n); return !w || parts(w).some((x: Type) => same(x, t) || x.k === 'r' && t.k === 'r' && isA(t.n, x.n) || x.k === 'l' && t.k === 'l' && [...names(x)].every((k) => names(t).has(k)) || x.k === 't' && t.n === 'Array') }
          const inner = p.a[0]
          if (p.n === 'Iterable' || p.n === 'AsyncIterable') { const has = t.k === 't' || t.k === 'p' && t.n === 's' || t.k === 'r' && !!climb(t.n, [], (f: any) => f.m.has('@') || undefined); if (!has) return false; bindInto(inner, element(t), t, env, vars, keys); return true }
          if (p.n === 'ArrayLike') { if (t.k === 't' || t.k === 'p' && t.n === 's' || t.k === 'r' && !!climb(t.n, [], (f: any) => f.m.has('#') || undefined) || t.k === 'r' && t.n === 'Array') { bind(inner, element(t), env, vars, keys); return true } return t.k === 'l' && table('l', t.node).has('length') }
          if (t.k === 't' && p.n === 'Array') { bind(inner, element(t), env, vars, keys); return true }
          if (t.k !== 'r') return t.k !== 'p' && !lib.face(p.n)?.ctor || !!t.k && 'li'.includes(t.k) && !lib.face(p.n)?.ctor
          if (t.n !== p.n) return isA(t.n, p.n)
          p.a.forEach((x: Type, i: number) => bind(x, t.a[i], env, vars, keys))
          return true
        }
      }
      return true
    }
    // Tuples in a list, as for `new Map([['a', 1]])`: item by item, not all in one.
    const bindInto = (p: Node, e: Node, t: Maybe, env: Env, vars: Set<string>, keys: Map<string, string>) => { if (p) for (const x of parts(e)) bind(p, x, env, vars, keys) }
    /** The types in an object. */
    const values = (t: Maybe) => each(t, (x: Type) => x.k === 'l' ? union(...[...table('l', x.node).values()].flat().map((f) => f())) : x.k === 'o' && x.m.has('$') ? member(x, '$') : x.k === 'r' ? libMember(x.n, x.a, '$', x) ?? undefined : undefined)
    /** What the function argument gives back, or calls its own parameter with, says the rest. */
    const learn = (made: Made, args: any) => made.sig.p.forEach((p: Node, i: number) => {
      const arg = args[p?.k === 'rest' ? Infinity : i]
      if (!arg || !p) return
      for (const f of p.k === 'u' ? p.t : [p]) if (f.k === 'fn') {
        const t = type(arg)
        if (f.r) { const r = returned(t); if (r) bind(f.r, r, made.env, made.vars) }
        if (t?.k === 'j') f.p.forEach((q: Node, k: any) => {
          if (q?.k !== 'fn' || !q.p[0]) return
          const name = t.node.params[k]?.name
          if (name) for (const r of refs.get(name) ?? []) if (r.parent.type === 'CallExpression' && r.parent.callee === r && binding(r)?.node?.fn === t.node) bind(q.p[0], type(r.parent.arguments[0]), made.env, made.vars)
        })
      }
    })
    const returned = (t: Maybe) => each(t, (x: Type) => x.k === 'j' ? result(x.node) : x.k === 'c' ? make(member(x, '()')?.f?.[0].r) : x.k === 'f' ? make(x.f[0].r, x.env, x.self) : undefined)
    const call = (n: Node, callee: Maybe): Maybe => each(callee, (f: any) => {
      if (f.k === 'j') return result(f.node)
      if (f.k === 'c') f = member(f, '()')
      const made = pick(n, f)
      if (!made) return
      learn(made, n.arguments)
      for (const p of made.sig.tp) if (made.env.get(p.n) === undefined && p.def) made.env.set(p.n, make(p.def, made.env, made.self))
      return make(made.sig.r, made.env, made.self)
    })
    const ELEMENT = /^(querySelector|querySelectorAll|closest|getElementById)$/
    const invoke = (n: Node) => {
      const c = n.callee
      if (c.type === 'Super') return
      if (c.type === 'MemberExpression') {
        const key = propOf(c), a = n.arguments[0]
        if (ELEMENT.test(key) && type(c.object)) {
          const v = type(a)?.v, t = v === undefined ? undefined : bySelector(key === 'getElementById' ? '#' + v : v)
          if (t || loose) { const e = t ?? R('HTMLElement'); return key === 'querySelectorAll' ? R('NodeListOf', e) : e }
        }
        const t = type(c.object)
        // Promise.all of a list written out: each its own type.
        if (t?.k === 'c' && t.n === 'Promise' && key === 'all' && a?.type === 'ArrayExpression' && a.elements.every((e: Node) => e && e.type !== 'SpreadElement')) return R('Promise', { k: 't', e: a.elements.map((e: Node) => awaited(type(e))) })
        if (t?.k === 'c' && t.n === 'Object' && key === 'assign') return union(...n.arguments.map((x: Type) => x.type === 'SpreadElement' ? undefined : type(x)))
        if (key === 'bind' && (t?.k === 'j' || t?.k === 'f')) return t
        if (loose && key === 'createElement' && typeof a?.value === 'string' && a.value.includes('-')) return custom(a.value) ?? R('HTMLElement')
        if (loose && key === 'cloneNode') return t
      }
      return call(n, type(c))
    }

    /** Empty lists and maps: what is put in later. */
    const filled = (n: Node, methods: string[], i = 0): Maybe => {
      const p = n.parent.type === 'LogicalExpression' ? n.parent.parent : n.parent
      let same
      if (p.type === 'VariableDeclarator' && p.id.type === 'Identifier') { const b = binding({ name: p.id.name, scope: p.scope }); same = (o: Node) => o.type === 'Identifier' && o.name === p.id.name && binding(o) === b }
      else {
        const key = p.type === 'PropertyDefinition' || p.type === 'Property' ? keyOf(p) : p.type === 'AssignmentExpression' ? p.left.type === 'MemberExpression' ? propOf(p.left) : p.left.name : undefined
        if (key === undefined) return
        same = p.left?.type === 'Identifier' ? (o: Node) => o.type === 'Identifier' && o.name === key && binding(o) === binding(p.left) : (o: Node) => o.type === 'MemberExpression' && propOf(o) === key
      }
      const found = []
      for (const name of methods) for (const m of props.get(name) ?? []) if (m !== caretNode && m.parent.type === 'CallExpression' && m.parent.callee === m && same(m.object)) { const a = m.parent.arguments; found.push(...(name === 'push' || name === 'unshift' ? a : a[i] ? [a[i]] : []).map((x: Type) => x.type === 'SpreadElement' ? element(type(x.argument)) : type(x))) }
      if (methods.includes('push')) for (const m of props.get('[]') ?? []) if (m.parent.type === 'AssignmentExpression' && m.parent.left === m && same(m.object)) found.push(type(m.parent.right))
      return union(...found)
    }

    const infer = (n: Node): Maybe => {
      switch (n.type) {
        case 'Literal': return n.regex ? R('RegExp') : typeof n.value === 'string' ? { k: 'p', n: 's', v: n.value } : typeof n.value === 'number' ? N : typeof n.value === 'boolean' ? B : typeof n.value === 'bigint' ? { k: 'p', n: 'i' } : undefined
        case 'TemplateLiteral': return n.expressions.length ? S : { k: 'p', n: 's', v: n.quasis[0].value.cooked }
        case 'Identifier': return variable(n)
        case 'ThisExpression': return self(n)
        case 'Super': { const o = owner(n), up = o?.node && parentOf(o.node); return o?.side ? up : instance(up) }
        case 'ObjectExpression': return { k: 'l', node: n }
        case 'ArrowFunctionExpression': case 'FunctionExpression': return { k: 'j', node: n }
        case 'ClassExpression': return { k: 'x', node: n }
        case 'ArrayExpression': {
          if (!n.elements.length) return list(filled(n, ['push', 'unshift']))
          const all = n.elements.slice(0, 12).map((e: Node) => e && (e.type === 'SpreadElement' ? element(type(e.argument)) : type(e)))
          // Pairs and lists of different things keep their places.
          const spread = n.elements.some((e: Node) => e?.type === 'SpreadElement')
          return !spread && all.length < 9 && (all.length > 1 && !all.every((t: Maybe) => t && all[0] && t.k === all[0].k && (t.k === 'l' || same(t, all[0]))) || all.length === 2 && n.parent.type === 'ArrayExpression') ? { k: 't', e: all } : list(union(...all))
        }
        case 'NewExpression': {
          const c = type(n.callee)
          return each(c, (x: Type) => {
            if (x.k === 'x' || x.k === 'j') return { k: 'i', node: x.node }
            if (x.k !== 'c') return
            const t = member(x, 'new')?.k === 'f' ? call(n, member(x, 'new')) : lib.face(x.n) ? R(x.n) : undefined
            if (t?.k === 'r' && !t.a.some(Boolean)) {
              if (/^(Weak)?Map$/.test(t.n)) return R(t.n, filled(n, ['set'], 0), filled(n, ['set'], 1))
              if (/^(Weak)?Set$/.test(t.n)) return R(t.n, filled(n, ['add'], 0))
              if (t.n === 'Array') return list(filled(n, ['push', 'unshift', 'fill'], 0))
            }
            return t
          })
        }
        case 'MemberExpression': {
          const t = type(n.object), key = propOf(n)
          if (key !== undefined) return member(t, key)
          const i = type(n.property)
          if (typeof n.property.value === 'number') return at(t, n.property.value)
          return each(t, (x: Type) => x.k === 'l' ? values(x) : x.k === 't' || x.k === 'p' || x.k === 'r' && x.n === 'Array' ? element(x) : i?.n === 'n' || !i ? x.k === 'r' ? libMember(x.n, x.a, '#', x) ?? libMember(x.n, x.a, '$', x) ?? undefined : member(x, '$') : member(x, '$'))
        }
        case 'ChainExpression': case 'ParenthesizedExpression': return type(n.expression)
        case 'CallExpression': return invoke(n)
        case 'TaggedTemplateExpression': return call({ ...n, arguments: [] }, type(n.tag))
        case 'AwaitExpression': return awaited(type(n.argument))
        case 'LogicalExpression': return n.operator === '&&' ? type(n.right) : union(type(n.left), type(n.right))
        case 'ConditionalExpression': return union(type(n.consequent), type(n.alternate))
        case 'AssignmentExpression': return /^(=|\?\?=|\|\|=)$/.test(n.operator) ? union(type(n.right), n.operator === '=' ? undefined : type(n.left)) : n.operator === '+=' ? sum(n) : N
        case 'SequenceExpression': return type(n.expressions.at(-1))
        case 'UpdateExpression': return N
        case 'UnaryExpression': return n.operator === '!' || n.operator === 'delete' ? B : n.operator === 'typeof' ? S : n.operator === 'void' ? undefined : N
        case 'BinaryExpression': return /^([=!]==?|[<>]=?|in|instanceof)$/.test(n.operator) ? B : n.operator === '+' ? sum(n) : N
        case 'ImportExpression': return R('Promise')
        case 'MetaProperty': return n.meta.name === 'import' ? R('ImportMeta') : undefined
      }
    }
    const sum = (n: Node) => { const a = type(n.left), b = type(n.right); return [a, b].some((t) => t?.k === 'p' && t.n === 's' || t && t.k !== 'p' && t.k !== 'u') ? S : a?.n === 'n' && b?.n === 'n' ? N : undefined }
    return { ast, type, names, member, caretNode }
  }
  return {
    analyse,
    /** Adds to the table. */
    add: lib.add,
    /** What the last answer would have needed, and the table does not have. */
    missing: lib.missing,
    /** The names that can follow the dot before `offset`; [] when not known. */
    names: (text: string, offset: number, options: Options = {}): string[] => {
      lib.missing.clear()
      let start = offset
      while (/[\w$]/.test(text[start - 1] ?? '')) start--
      if (text[start - 1] === '#') start--
      if (!/\.\s*$/.test(text.slice(0, start))) return []
      const a = analyse(text, options, start)
      if (!a?.caretNode) return []
      // Without those that cannot follow a dot: `{ 'a-b': 1 }`.
      return [...a.names(a.type(a.caretNode.object))].filter((name) => /^#?[\p{L}_$][\p{L}\p{N}_$]*$/u.test(name))
    },
  }
}
