import { createRoot, flush } from 'solid-js'
import type { Dot } from '@dotsixteen/dot/dot'
import { App } from './App'

/** Not with render(), which is for content that can change as a whole: see `fill` in App.tsx. */
export const mount = (target: HTMLElement, dot: Dot, foreign: boolean, notice: string, signedIn?: string) => {
  const { elements, start } = createRoot(() => App({ dot, foreign, notice, signedIn }))
  target.append(...elements)
  start()
  flush()
}
