// Asks the page of a dot something, for feedback in lessons. Only for those who need it: the app does not.
import type { Runner } from './runner'

/** How long a check may take. */
const TIMEOUT = 10_000

/** Runs inside the dot, before all else. In a script element, because a page may allow those and forbid eval. */
export const ANSWER = `addEventListener('message',e=>{if(e.source!==parent||!e.data.check)return;e.stopImmediatePropagation();
const [id,code]=e.data.check,s=document.createElement('script'),tell=(...a)=>parent.postMessage({checked:[id,...a]},'*');let bad;
const caught=e=>{e.stopImmediatePropagation();e.preventDefault();tell(0,bad=e.message)};
s.textContent='self.__check=async()=>{'+code+'\\n}';addEventListener('error',caught,true);document.head.append(s);removeEventListener('error',caught,true);s.remove();
if(!bad)(async()=>tell(await self.__check()))().catch(e=>tell(0,''+e))});`

const pause = () => new Promise((done) => setTimeout(done, 20))
let lastId = 0

/** Runs the body of an async function in the page of the dot, once that shows the last edit, and resolves with what it returns. */
export async function check({ live, busy }: Runner, code: string, signal: AbortSignal): Promise<unknown> {
  const goOn = () => {
    if (signal.aborted) throw new Error('The dot was removed')
  }
  for (;;) {
    while (busy()) {
      goOn()
      await pause()
    }
    const frame = live()
    const id = ++lastId
    let answer: [value: unknown, error?: unknown] | undefined
    const listen = (e: MessageEvent) => {
      if (e.source === frame?.el.contentWindow && Array.isArray(e.data?.checked) && e.data.checked[0] === id) answer = e.data.checked.slice(1)
    }
    addEventListener('message', listen)
    try {
      frame?.el.contentWindow?.postMessage({ check: [id, code] }, '*')
      const end = performance.now() + TIMEOUT
      while (!answer && live() === frame) {
        goOn()
        if (performance.now() > end) throw new Error('The check took too long')
        await pause()
      }
    } finally {
      removeEventListener('message', listen)
    }
    goOn()
    // Started again in the meantime, or about to: asks the new page.
    if (!answer || live() !== frame || busy()) continue
    if (answer.length > 1) throw new Error(String(answer[1]))
    return answer[0]
  }
}
