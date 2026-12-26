// Has the browser parse code, without running it.

/** An empty page, so that nobody else hears of the errors. */
let frame: HTMLIFrameElement | undefined
/** Who gets the next errors. Those of modules come later, and in order. */
let waiting: ((parses: boolean) => void)[] = []

/** For what `new Function` cannot do: a script that stops before the code begins. So there is an error either way, for that or for the code. */
function compile(type: '' | 'module', text: string, done: (parses: boolean) => void) {
  if (!frame?.isConnected) {
    frame = document.createElement('iframe')
    frame.inert = true // Nothing in it is for anyone.
    document.head.append(frame)
    waiting = []
    frame.contentWindow!.onerror = (...[, , , , error]) => {
      waiting.shift()?.(error?.name !== 'SyntaxError')
      return true // Not for the console.
    }
  }
  waiting[type ? 'push' : 'unshift'](done)
  const page = frame.contentDocument!
  const script = page.createElement('script')
  script.type = type
  script.textContent = text
  page.head.append(script)
  script.remove()
}

/** Whether this page allows `new Function`. It can forbid that where inline scripts, and so dots, may run. */
let allowed = true
export const parses = (js: string) => {
  if (allowed) {
    try {
      new Function(js)
      return true
    } catch (error) {
      if (!(error instanceof EvalError)) return false
      allowed = false
    }
  }
  let good = true
  compile('', `throw 0;()=>{${js}\n}`, (parses) => (good = parses))
  return good
}

/** Should a browser not answer, the code is good enough to run. */
const NO_ANSWER = 500
/** Nothing is called `!`, so the browser stops once it has parsed the module: before it loads or runs anything. */
export const parsesModule = (js: string) =>
  new Promise<boolean>((done) => {
    compile('module', `import"!";${js}`, done)
    setTimeout(done, NO_ANSWER, true)
  })

/** Needs `<script type="module">`: it imports, exports or awaits outside of a function. Broken code with such a word fails either way. */
export const isModule = (js: string) => /\b(import|export|await)\b/.test(js) && !parses(js)
