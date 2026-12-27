// Has the browser parse code, without running it.

/** An empty page, so that nobody else hears of the errors. */
let frame: HTMLIFrameElement | undefined
/** Gets the next error. */
let onError: ((error: unknown) => void) | undefined

const emptyPage = () => {
  if (!frame?.isConnected) {
    frame = document.createElement('iframe')
    frame.inert = true // Nothing in it is for anyone.
    document.head.append(frame)
    frame.contentWindow!.onerror = (...[, , , , error]) => {
      onError?.(error)
      return true // Not for the console.
    }
  }
  return frame.contentDocument!
}

/**
 * For pages that forbid `new Function`, but allow inline scripts: the browser parses the code of an event handler when
 * that is read. Always as the body of a function, so code of others cannot get out of it and run in here.
 */
const parsesAsHandler = (js: string) => {
  const probe = emptyPage().createElement('p')
  const ofModule = onError
  onError = undefined // Its error comes at once, and is not that of a module.
  probe.setAttribute('onclick', js)
  const good = !!probe.onclick
  onError = ofModule
  return good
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
  return parsesAsHandler(js)
}

/** Should a browser not answer, the code is good enough to run. */
const NO_ANSWER = 500
/** Nothing is called `!`, so the browser stops once it has parsed the module: before it loads or runs anything. */
const parseModule = (js: string) =>
  new Promise<boolean>((done) => {
    const page = emptyPage()
    const answer = (good: boolean) => {
      clearTimeout(timer)
      onError = undefined
      done(good)
    }
    const timer = setTimeout(() => {
      frame?.remove() // Should the answer still come, it is not that of the next module.
      answer(true)
    }, NO_ANSWER)
    onError = (error) => answer((error as Error | null)?.name !== 'SyntaxError')
    const script = page.createElement('script')
    script.type = 'module'
    script.textContent = `import"!";${js}`
    page.head.append(script)
    script.remove()
  })
/** One after the other: Safari reports a module that does not parse before one that it got earlier. */
let last: Promise<unknown> = Promise.resolve()
export const parsesModule = (js: string): Promise<boolean> => {
  const result = last.then(() => parseModule(js))
  last = result
  return result
}

/** Needs `<script type="module">`: it imports, exports or awaits outside of a function. Broken code with such a word fails either way. */
export const isModule = (js: string) => /\b(import|export|await)\b/.test(js) && !parses(js)
