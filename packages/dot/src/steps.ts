// The steps of a dot, packed as small as we can, for a link or a record. How, and how small: docs/STEPS.md.
//
// Like git, this keeps only the newest texts whole, which a link has anyway, and goes back from there. A step back takes
// text out and puts text in. What it takes out is there to be seen, so only its place and its length are stored; what it
// puts in was deleted, and is stored. All of it is guessed first, by a model that learns on the way, and only what the
// guess got wrong takes room: a word typed after the one before it takes about a bit.
//
// Packing and unpacking are the same code, so they cannot disagree: `decide` gets a bit when packing, and gives one when
// unpacking. They must also agree between browsers. So no Math.exp or the like, whose last digits may differ, and any
// change to the model, however small, is another VERSION.
import { FIELDS } from './dot.ts'
import type { Edit } from './editor/history'

const VERSION = '1'
/** For each stack, as app-history.ts saves them. Also so that a short link cannot unpack to gigabytes. */
const [MAX_STEPS, MAX_SIZE, STEP_SIZE] = [10_000, 500_000, 24]
/** Characters of the texts that the model learns from before the first deleted one. More take too long. */
const MAX_LESSON = 200_000

type Texts = Record<string, string>
/** As history.steps() gives them: the last step done, and the first one undone, are those next to `texts`. */
export type Steps = { done: Edit[]; undone: Edit[]; texts: Texts }

/** Arithmetic coding: a bit that was expected takes next to nothing. Unpacks if there is an `input`. */
function createCoder(input?: Uint8Array) {
  let [low, high, value, at] = [0, 0xffffffff, 0, 0]
  const output: number[] = []
  const read = () => (value = ((value << 8) | (input![at++] ?? 0)) >>> 0)
  if (input) for (let i = 0; i < 4; i++) read()
  return {
    /** `p`: how likely a 1 is, above 0 and below 65536. */
    code(p: number, bit: number): number {
      const middle = low + Math.floor(((high - low) * p) / 65536)
      if (input) bit = value <= middle ? 1 : 0
      if (bit) high = middle
      else low = middle + 1
      while ((low ^ high) >>> 24 === 0) {
        if (input) read()
        else output.push(high >>> 24)
        low = (low << 8) >>> 0
        high = ((high << 8) | 255) >>> 0
      }
      return bit
    },
    /** As few bytes as are still in range. What is missing reads as zeros. */
    end(): Uint8Array<ArrayBuffer> {
      let [bytes, last] = [0, low && 2 ** 32]
      while (last > high) {
        const unit = 2 ** (32 - 8 * ++bytes)
        last = Math.ceil(low / unit) * unit
      }
      for (let i = 0; i < bytes; i++) output.push((last >>> (24 - 8 * i)) & 255)
      while (output.at(-1) === 0) output.pop()
      return Uint8Array.from(output)
    },
  }
}

/** Likelihoods are added up as `stretch(p)`, ln(p / (1 - p)), and `squash` is the way back. As tables. */
const STRETCH_UNIT = 170
const squash = new Float64Array(4097)
const stretch = new Float64Array(4096)
const makeTables = () => {
  const exp = (x: number) => {
    let sum = 1
    for (let i = 12; i; i--) sum = 1 + (sum * x) / 256 / i
    for (let i = 0; i < 8; i++) sum *= sum
    return sum
  }
  for (let i = 0; i <= 4096; i++) squash[i] = 1 / (1 + exp((2048 - i) / STRETCH_UNIT))
  for (let p = 0, i = 0; p < 4096; p++) {
    while (i < 4096 && squash[i] * 4096 < p + 0.5) i++
    stretch[p] = (i - 2048) / STRETCH_UNIT
  }
}

/** A text with a gap where it was last edited: the next edit is mostly near, so little has to move. */
class GapText {
  units: Uint16Array
  start = 0
  end: number
  constructor(text: string) {
    this.end = 1024
    this.units = new Uint16Array(this.end + text.length)
    for (let i = 0; i < text.length; i++) this.units[this.end + i] = text.charCodeAt(i)
  }
  get length() {
    return this.units.length - this.end + this.start
  }
  /** A line break, also before the start and after the end. */
  at(i: number) {
    return i < 0 || i >= this.length ? 10 : this.units[i < this.start ? i : i + this.end - this.start]
  }
  replace(from: number, to: number, text: string) {
    const by = from - this.start
    if (by < 0) this.units.copyWithin(this.end + by, from, this.start)
    else this.units.copyWithin(this.start, this.end, this.end + by)
    this.start = from
    this.end += by + to - from
    if (this.end - from < text.length) {
      const larger = new Uint16Array(this.units.length * 2 + text.length)
      const end = this.end + larger.length - this.units.length
      larger.set(this.units.subarray(0, from))
      larger.set(this.units.subarray(this.end), end)
      this.units = larger
      this.end = end
    }
    for (let i = 0; i < text.length; i++) this.units[this.start++] = text.charCodeAt(i)
  }
  slice(from: number, to: number) {
    let text = ''
    for (let i = from; i < to; i++) text += String.fromCharCode(this.at(i))
    return text
  }
}

/** Kinds of characters: line break, blank, digit, word, opening, closing, quote, other. */
const [BREAK, BLANK, DIGIT, WORD, OPEN, CLOSE, QUOTE, OTHER] = [0, 1, 2, 3, 4, 5, 6, 7]
const CLASSES = Uint8Array.from({ length: 128 }, (_, code) => {
  const char = String.fromCharCode(code)
  if (char === '\n') return BREAK
  if (/[ \t]/.test(char)) return BLANK
  if (/\d/.test(char)) return DIGIT
  if (/\w/.test(char)) return WORD
  if (/[([{<]/.test(char)) return OPEN
  if (/[)\]}>]/.test(char)) return CLOSE
  return /["'`]/.test(char) ? QUOTE : OTHER
})
const classOf = (unit: number) => CLASSES[unit] ?? WORD
/** What typing without a pause gives: history.ts begins a step with each word. */
const TYPED = /^(?=[^])[^ \t\n]*[ \t\n]*$/
const MAX_TYPED = 64

/** What a step back does: takes text out, puts text in, or both. */
const [TAKES, PUTS, SWAPS] = [0, 1, 2]

const hash = (a: number, b: number) => Math.imul(a ^ Math.imul(b + 1, 0x9e3779b1) ^ (a >>> 15), 0x6b43a9b5)

const TABLE_BITS = 20
/** Sets of weights: one for each length of a match in the text, then one for each question. */
const [TEXT_SETS, SETS, INPUTS] = [8, 32, 9]

/**
 * Guesses bits. Each guess is made from several contexts, which say what it could depend on. For each, a table knows how
 * often there was a 1; how much each of them counts is learned too. This is how the PAQ family of compressors works.
 */
function createModel(coder: ReturnType<typeof createCoder>) {
  if (!squash[0]) makeTables()
  const chances = new Uint16Array(1 << TABLE_BITS).fill(32768)
  const counts = new Uint8Array(1 << TABLE_BITS)
  const weights = new Float64Array(SETS * INPUTS).fill(0.4).fill(0.3, 0, TEXT_SETS * INPUTS)
  const inputs = new Float64Array(INPUTS)
  const slots = new Int32Array(INPUTS)

  /** `real`: the bit is stored. If not, this only learns from it. */
  const decide = (contexts: number, set: number, limit: number, bit: number, real = true): number => {
    let sum = 0
    for (let i = 0; i < contexts; i++) sum += weights[set * INPUTS + i] * (inputs[i] = stretch[chances[slots[i]] >> 4])
    const guess = squash[Math.max(0, Math.min(4096, Math.round(sum * STRETCH_UNIT) + 2048))]
    if (real) bit = coder.code(Math.max(24, Math.min(65512, Math.round(guess * 65536))), bit)
    for (let i = 0; i < contexts; i++) {
      weights[set * INPUTS + i] += (bit - guess) * 0.02 * inputs[i]
      const slot = slots[i]
      const chance = chances[slot] + Math.trunc((bit * 65536 - chances[slot]) / (counts[slot] + 1.2))
      chances[slot] = Math.max(16, Math.min(65520, chance))
      if (counts[slot] < limit) counts[slot]++
    }
    return bit
  }

  /** Answers a yes or no question. `part`: of a question with several answers. */
  const ask = (question: number, contexts: number[], yes: boolean | number, part = 0): number => {
    for (let i = 0; i < contexts.length; i++) slots[i] = hash(hash(question * 4096 + part * 16 + i, contexts[i]), 77) >>> (32 - TABLE_BITS)
    return decide(contexts.length, TEXT_SETS + question, 60, yes ? 1 : 0)
  }
  /** Any whole number from 0: how many bits it has, and then these. */
  const askNumber = (question: number, contexts: number[], n: number): number => {
    n++
    let bits = 0
    while (ask(question, contexts, n >> (bits + 1), bits)) if (++bits > 24) throw new Error('Not steps')
    let result = 1
    for (let i = bits - 1; i >= 0; i--)
      // Only the first ones have a pattern.
      result = result * 2 + ask(question, result < 8 ? contexts.map((c) => c * 512 + bits * 8 + result) : [0], (n >> i) & 1, 32 + i)
    return result - 1
  }

  // Deleted text, byte by byte. The model learns from the texts of the dot first: what was deleted looks like them.
  let seen = new Uint8Array(1 << 16)
  let size = 1
  /** The last bytes, the newest in front, and a hash of the word they end in. */
  const last = new Uint8Array(8)
  let word = 0
  /** Where the last four bytes were before. */
  const places = new Int32Array(1 << 16)
  const place = () => Math.imul(last[0] | (last[1] << 8) | (last[2] << 16) | (last[3] << 24), 0x2c1b3c6d) >>> 16
  /** Which byte came next there, and for how long the two have been the same. */
  let [match, length] = [0, 0]
  const hashes = new Int32Array(8)

  const follow = (byte: number) => {
    last.copyWithin(1, 0)
    last[0] = byte
    word = byte > 127 || CLASSES[byte] === WORD ? hash(word, byte) : 0
  }
  const codeByte = (byte: number, real: boolean, instead: number): number => {
    let context = 0
    for (let i = 0; i < 6; i++) {
      hashes[i] = hash(context, i)
      context = hash(context, last[i])
    }
    hashes[6] = hash(word, 99)
    hashes[7] = hash(instead, 98)
    if (!length && (match = places[place()])) while (length < 8 && seen[match - 1 - length] === last[length]) length++
    const like = length ? seen[match] | 256 : 0
    let result = 1
    for (let i = 7; i >= 0; i--) {
      const likely = like >> (i + 1) === result
      for (let k = 0; k < 8; k++) slots[k] = Math.imul(hashes[k] + result * 0x1f35, 0x6b43a9b5) >>> (32 - TABLE_BITS)
      slots[8] = hash(hash(likely ? Math.min(length, 15) * 2 + ((like >> i) & 1) + 2 : 0, 97), 5) >>> (32 - TABLE_BITS)
      result = result * 2 + decide(9, likely ? Math.min(7, 1 + (length >> 2)) : 0, 255, (byte >> i) & 1, real)
    }
    result &= 255
    if (size === seen.length) {
      const larger = new Uint8Array(size * 2)
      larger.set(seen)
      seen = larger
    }
    seen[size++] = result
    if (length && seen[match] === result) [match, length] = [match + 1, length + 1]
    else length = 0
    follow(result)
    places[place()] = size
    return result
  }
  /** As UTF-8, but one by one: a step can hold half an emoji. `instead`: what a step puts this in place of. */
  const codeUnit = (unit: number, real: boolean, instead = -1): number => {
    const code = (byte: number) => codeByte(byte, real, instead)
    const first = code(unit < 0x80 ? unit : unit < 0x800 ? 0xc0 | (unit >> 6) : 0xe0 | (unit >> 12))
    if (first < 0x80) return first
    const middle = first < 0xe0 ? first & 31 : ((first & 15) << 6) | (code(0x80 | ((unit >> 6) & 63)) & 63)
    return (middle << 6) | (code(0x80 | (unit & 63)) & 63)
  }
  return {
    ask,
    askNumber,
    learn(text: string) {
      for (let i = 0; i < text.length; i++) codeUnit(text.charCodeAt(i), false)
    },
    /** The text that a step puts into `text` in place of [from, to). */
    askText(count: number, value: string, text: GapText, from: number, to: number): string {
      word = length = 0
      for (let i = from - 8; i < from; i++) follow(Math.min(128, text.at(i)))
      let result = ''
      for (let i = 0; i < count; i++) result += String.fromCharCode(codeUnit(value.charCodeAt(i), true, from + i < to ? text.at(from + i) : -1))
      return result
    },
    /** 16 bits that cannot be guessed. */
    check(sum: number) {
      let result = 0
      for (let i = 15; i >= 0; i--) result = result * 2 + coder.code(32768, (sum >> i) & 1)
      return result === sum
    },
  }
}

const [COUNT, JOINED, OTHER_FIELD, FIELD, ONLY_PUTS, ALSO_PUTS, ELSEWHERE, FAR, BACKWARDS, BLOCKS, STOP, NEAR_BACKWARDS, NEAR, LONG, TAKEN, WORD_STOP, PUT] = Array(17).keys()

const checksum = (texts: string[]) => {
  let sum = 0
  for (const text of texts) {
    sum = hash(sum, text.length)
    for (let i = 0; i < text.length; i++) sum = (Math.imul(sum, 31) + text.charCodeAt(i)) | 0
  }
  return hash(sum, 0) >>> 16
}

/** Packs what is given, or unpacks `input`. */
function run(all: Texts, given?: Omit<Steps, 'texts'>, input?: Uint8Array) {
  const coder = createCoder(input)
  const model = createModel(coder)
  const { ask, askNumber } = model
  const texts = FIELDS.map((field) => all[field] ?? '')
  let learned = false

  /** One stack, from the step next to the texts to the farthest. */
  const runStack = (remove: 'del' | 'ins', add: 'del' | 'ins', edits: Edit[] = []): Edit[] => {
    let size = 0
    const beyond = edits.findIndex((e) => (size += STEP_SIZE + e.del.length + e.ins.length) > MAX_SIZE)
    const count = askNumber(COUNT, [0], Math.min(MAX_STEPS, beyond < 0 ? edits.length : beyond))
    if (count > MAX_STEPS) throw new Error('Not steps')
    size = 0

    const result: Edit[] = []
    const now = texts.map((text) => new GapText(text))
    /** For each text, where the next step back most likely ends. */
    const expected = texts.map((text) => text.length)
    let field = 0
    let elsewhere = 0
    /** What the last four steps did, and how much the last one took out. */
    let kinds = 0
    let lastTaken = 0

    for (let i = 0; i < count; i++) {
      // Only when packing. When unpacking all that follows from it is ignored.
      const edit = edits[i] as Edit | undefined
      const gone = edit?.[remove] ?? ''
      const back = edit?.[add] ?? ''
      const joined = ask(JOINED, [0], !!edit?.joined)

      if (ask(OTHER_FIELD, [elsewhere], edit?.field !== FIELDS[field])) {
        const others = FIELDS.keys().filter((f) => f !== field).toArray()
        const to = others.findIndex((f) => FIELDS[f] === edit?.field)
        if (edit && to < 0) throw new Error('Unknown field')
        const from = field
        field = others[ask(FIELD, [from], to > 0) && 1 + ask(FIELD, [from], to > 1, 1)]
      }
      const text = now[field]
      const at = (i: number) => classOf(text.at(i))
      let end = expected[field]
      const around = at(end - 1) * 8 + at(end)
      const last = kinds % 3

      const hints = [kinds % 9, kinds, last * 64 + around, last * 8 + Math.min(7, lastTaken)]
      const kind = ask(ONLY_PUTS, hints, back && !gone ? 1 : 0) ? PUTS : ask(ALSO_PUTS, hints, back ? 1 : 0) ? SWAPS : TAKES

      const by = edit ? edit.at + gone.length - end : 0
      const both = last * 3 + kind
      if (ask(ELSEWHERE, [both, both * 64 + around, elsewhere * 9 + both, kinds * 3 + kind], by)) {
        const far = Math.abs(by) > 4
        if (!ask(FAR, [kind, elsewhere, around], far)) {
          // Past a bracket that the editor has added, for example.
          const backwards = ask(NEAR_BACKWARDS, [kind, around], by < 0)
          const n = askNumber(NEAR, [backwards, backwards * 64 + around], Math.abs(by) - 1) + 1
          end += backwards ? -n : n
        } else {
          // Roughly how far, and then the first place there that looks right, such as the end of a word.
          const backwards = ask(BACKWARDS, [0], by < 0)
          let n = askNumber(BLOCKS, [backwards], Math.abs(by) >> 5) * 32
          for (const stop = n + 31; n < stop; n++) {
            const to = backwards ? end - n : end + n
            const there = at(to - 1) * 8 + at(to)
            if (ask(STOP, [kind * 64 + there, kind, there], n === Math.abs(by))) break
          }
          end += backwards ? -n : n
        }
        elsewhere = 1
      } else elsewhere = 0

      let start = end
      if (kind === SWAPS || (kind === TAKES && ask(LONG, [last, elsewhere], gone.length > MAX_TYPED || !TYPED.test(gone)))) {
        start -= askNumber(TAKEN, [kind], gone.length)
      } else if (kind === TAKES) {
        // Most likely the word before, with the space after it.
        start--
        const final = at(start)
        let inWord = final > BLANK
        for (let n = 1; start > 0 && n < MAX_TYPED; n++, start--) {
          const [a, b] = [at(start - 1), at(start)]
          if (inWord && a <= BLANK) break
          const m = Math.min(n, 7)
          const edge = a * 8 + b
          if (ask(WORD_STOP, [edge, m * 64 + edge, m * 64 + final * 8 + b, m * 8 + last * 2 + elsewhere], n === gone.length)) break
          inWord ||= a > BLANK
        }
      }
      if (start < 0 || end > text.length) throw new Error('Not steps')

      let put = ''
      if (kind !== TAKES) {
        const count = askNumber(PUT, [kind, kind * 16 + Math.min(15, end - start)], back.length - 1) + 1
        if ((size += count) > MAX_SIZE) throw new Error('Not steps')
        if (!learned) for (const text of texts) model.learn(text.slice(0, MAX_LESSON / FIELDS.length))
        learned = true
        put = model.askText(count, back, text, start, end)
      }
      size += STEP_SIZE + end - start
      if (size > MAX_SIZE) throw new Error('Not steps')
      const taken = text.slice(start, end)
      if (edit && (taken !== gone || start !== edit.at)) throw new Error('These steps do not lead to this text')
      text.replace(start, end, put)

      expected[field] = start + put.length
      kinds = (kinds * 3 + kind) % 81
      lastTaken = taken.length
      result.push({ field: FIELDS[field], at: start, del: '', ins: '', [remove]: taken, [add]: put, time: 0, open: false, joined: !!joined })
    }
    return result
  }

  const done = runStack('ins', 'del', given?.done.toReversed()).reverse()
  const undone = runStack('del', 'ins', given?.undone)
  // Last, because it can only be right if all before it was: this also finds links that were cut off.
  if (!model.check(checksum(texts))) throw new Error('Not steps of this text')
  return { done, undone, bytes: coder.end }
}

/** The latest steps, as many as app-history.ts would save. Throws if they do not lead to these texts. */
export function encodeSteps({ done, undone, texts }: Steps): string {
  return VERSION + run(texts, { done, undone }).bytes().toBase64({ alphabet: 'base64url', omitPadding: true })
}

/** `texts`: those of the dot that the steps were saved with. Throws on anything else; the input is an untrusted link. */
export function decodeSteps({ steps, texts }: { steps: string; texts: Texts }): Steps {
  if (steps[0] !== VERSION) throw new Error('Unknown format of steps')
  const { done, undone } = run(texts, undefined, Uint8Array.fromBase64(steps.slice(1), { alphabet: 'base64url' }))
  return { done, undone, texts }
}
