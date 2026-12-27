// Our Emmet against the real one, which only the tests and the build use: the same text must come out, but for the
// differences at the end, which are on purpose.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import expand, { extract as realExtract } from 'emmet'
import * as fc from 'fast-check'
import { makeAbbreviations } from '../packages/dot/build/abbreviations.ts'
import { emmet, extract } from '../packages/dot/src/editor/emmet.ts'
import { check } from './fuzz.mjs'

const table = makeAbbreviations()
const own = emmet(table)
/** Null for what is no abbreviation. */
const orNull = (run) => {
  try {
    return run()
  } catch {
    return null
  }
}
const real = (language, abbreviation) => orNull(() => expand(abbreviation, {
  type: language === 'html' ? 'markup' : 'stylesheet',
  options: { 'output.indent': '  ', 'output.baseIndent': '  ', 'output.field': (_, placeholder) => placeholder || '\u0001' },
}))
const same = (language, abbreviations) => {
  for (const abbreviation of abbreviations) assert.equal(orNull(() => own[language](abbreviation, '  ')), real(language, abbreviation), abbreviation)
}
/** `|` is the caret. */
const show = (text) => text && text.replaceAll('\u0001', '|')
const gives = (language, list) => {
  for (const [abbreviation, expected] of Object.entries(list)) assert.equal(show(orNull(() => own[language](abbreviation))), expected, abbreviation)
}

test('expands all that the cheat sheet of Emmet has for HTML', () => same('html', [
  'nav>ul>li', 'div+p+bq', 'div+div>p>span+em', 'div+div>p>span+em^bq', 'div+div>p>span+em^^^bq',
  'div>(header>ul>li*2>a)+footer>p', '(div>dl>(dt+dd)*3)+footer>p',
  'ul>li*5', 'ul>li.item$*5', 'h$[title=item$]{Header $}*3', 'ul>li.item$$$*5', 'ul>li.item$@-*5', 'ul>li.item$@3*5', 'ul>li.item$@-3*5',
  '#header', '.title', 'form#search.wide', 'p.class1.class2.class3',
  'p[title="Hello world"]', 'td[rowspan=2 colspan=3 title]', `[a='value1' b="value2"]`,
  'a{Click me}', 'p>{Click }+a{here}+{ to continue}', '.class', 'em>.class', 'ul>.class', 'table>.row>.col',
]))
test('expands every name of Emmet for HTML', () => same('html', Object.keys(table.html).flatMap((names) => names.split('|'))))
test('expands what is less common in HTML', () => same('html', [
  '!>main>h1{Hi}', 'label>input:text+textarea', 'ul>(li>a)*2', 'ul*2>li.a$@^*2', 'a+b+i', 'a+b', 'p>a+div', 'c>p', 'table>thead>tr>th*3^^tbody>tr*2>td*3',
  'input[disabled]', 'input[foo.]', 'a[href=#$]{Link \\$$}*2', 'p{a\\{b\\}}', 'div{{{x}}}', '.w-1/2', 'a[title=""]', 'li*3{a}{b}', 'my-element:x>p', 'div/', 'select>opt$*2{$}',
]))

test('expands every name of Emmet for CSS', () => {
  const differs = ['animdur', 'cnt', 'cm']
  same('css', Object.keys(table.css).filter((name) => !differs.includes(name)))
})
test('expands numbers, colors, units and values in CSS', () => same('css', [
  'm-a', 'w100p', 'm10p30e5x', 'c#1', 'c#fc0', 'c#e0e0e0', 'c#f.5', 'c#t', 'p!+m10e!', 'bd5#0s', 'm10-20', 'm-10--20', 'm0-auto', 'fz1.5', 'lh1.5', 'op.5', 'z10', 'fw700', 't0+l0',
  'dib', 'dn', 'd:ib', 'jcsb', 'posa', 'pos-f', 'ovh', 'tac', 'tdn', 'whs:nw', 'bxsz:bb', 'bdrs50p', 'bgsz:cv', 'trf:r', 'trf:r(45deg)', 'trf:s(2)', 'lg', 'lg(#f)', 'margin10', 'gap10', 'nonsense5',
]))

test('lorem ipsum has as many words as asked for, and goes on in the next paragraph', () => gives('html', {
  'p*2>lorem5': '<p>Lorem ipsum dolor sit amet.</p>\n<p>Consectetur adipiscing elit, sed do.</p>',
  'ul>lorem2*2': '<ul>\n  <li>Lorem ipsum.</li>\n  <li>Dolor sit.</li>\n</ul>',
}))
test('lorem ipsum of any length', () => {
  const words = (abbreviation) => own.html(abbreviation).split(' ').length
  assert.equal(words('lorem'), 30)
  assert.equal(words('lorem500'), 500)
  for (let i = 0; i < 20; i++) assert.ok(words('lorem3-5') >= 3 && words('lorem3-5') <= 5)
})

test('is not an abbreviation', () => {
  for (const text of ['a>', '(a', 'a)', 'a[b', 'a{b', 'a&b', 'constructor', '__proto__', '']) assert.doesNotThrow(() => orNull(() => own.html(text)))
  gives('html', { '(a': null, 'a)': null, 'a[b': null, 'a&b': null })
  gives('css', { '10': null, '--gap:10': null, 'm(': null, 'm*2': null })
})

test('differs from Emmet on purpose', () => {
  gives('html', {
    'img*': '<img src="|" alt="|">', // Not `</img>`.
    'a[onclick=go()]': '<a href="|" onclick="go()">|</a>', // Not `go(}`.
    'p{* note}': '<p>* note</p>', // Emmet does not expand it.
  })
  gives('css', {
    animdur: 'animation-duration: 0s;', // Not `0 s`.
    cnt: "content: '|';", // Not `'${0}'`.
    'c--accent': 'color: var(--accent);', // Not `color: --accent`.
    'mt--10': 'margin-top: -10px;', // Not `--10`.
  })
})

test('finds the abbreviation at the end of a line', () => {
  const lines = ['ul>li', '<p>ul>li', '<br/>ul>li', '</p>a{b c}', 'some words p{x y}', '<a title="a>b">ul>li', 'a[b="c d"]>(e+f)*2', 'a (b)', ')a', '(a', '{a', '*a', 'x, m10', 'p { m10+p5', 'color: red; m10', '']
  for (const line of lines) for (const html of [true, false]) assert.equal(extract(line, html), realExtract(line, line.length, { type: html ? 'markup' : 'stylesheet' })?.abbreviation ?? '', line)
})

// What the generators leave out are the differences above.
const { constantFrom, tuple, array, oneof, constant, option } = fc
const joined = (...parts) => tuple(...parts).map((all) => all.join(''))
const many = (part, maxLength, minLength = 0) => array(part, { minLength, maxLength }).map((all) => all.join(''))
const tag = constantFrom('', 'div', 'ul', 'li', 'p', 'a', 'em', 'b', 'table', 'tr', 'select', 'label', 'input', 'img', 'body', 'bq', 'btn', 'btn:s', 'inp', 'link:css', 'my-tag')
const word = joined(constantFrom('a', 'item', 'box-1', 'x_y', 'w-1/2'), constantFrom('', '', '$', '$$', '$@3', '$@-', '$@^'))
const attribute = constantFrom('title', 'title=x', 'href="a b"', "alt='q'", 'data-x=$', 'checked', 'foo.', 'title=${1:x}', 'id=i', 'class=c', 'href=https://a.b/c', 'value=""')
const extra = oneof(
  word.map((name) => `.${name}`),
  word.map((name) => `#${name}`),
  constantFrom('{Text}', '{Item $}', '{a b, c!}', '{x{y}z}', '{}', `{it's "q"}`, '{a > b}'),
  array(attribute, { minLength: 1, maxLength: 2 }).map((all) => `[${all.join(' ')}]`),
  constantFrom('*2', '*3'),
)
const element = tuple(tag, many(extra, 2), extra).map(([name, extras, needed]) => name + (name || !extras.startsWith('*') && extras ? extras : needed.startsWith('*') ? '.x' : needed))
const { abbreviation } = fc.letrec((tie) => ({
  item: oneof({ weight: 6, arbitrary: element }, { weight: 1, arbitrary: joined(constant('('), tie('abbreviation'), constantFrom(')', ')*2')) }),
  abbreviation: tuple(tie('item'), array(joined(constantFrom('>', '>', '+', '^', '^^'), tie('item')), { maxLength: 4 })).map(([first, rest]) => first + rest.join('')),
}))
/** In a label, Emmet takes the empty `id` of `inp` out before it adds the given one, so that one comes later. */
const sameOrder = (text) => !/label.*inp\b.*(#|id=)/.test(text)
test('fuzz: the same HTML as Emmet', (t) => check(t, 2000, fc.property(abbreviation.filter(sameOrder), (text) => same('html', [text]))))

const names = Object.keys(table.css).filter((name) => !/^(animdur|cnt?|cm|lg|bg:n)$/.test(name))
const value = constantFrom('0', '10', '-5', '1.5', '.5', '20p', '2r', '3e', '100%', '12px', '#f', '#fc', '#abc', '#fafafa', '#t', '#f.5', 'a', 'n', 'auto', 'no', 'solid', 'x(45deg)')
const property = tuple(constantFrom(...names, 'margin', 'padding', 'display'), option(tuple(constantFrom('', ':', '-'), value, option(value))), constantFrom('', '', '!'))
  .map(([name, given, end]) => name + (given ? (/^[a-z]/.test(given[1]) ? given[0] || ':' : given[0]) + given[1] + (given[2] ? `:${given[2]}` : '') : '') + end)
  .filter((text) => !text.includes('--'))
test('fuzz: the same CSS as Emmet', (t) => check(t, 2000, fc.property(array(property, { minLength: 1, maxLength: 3 }), (all) => same('css', [all.join('+')]))))
