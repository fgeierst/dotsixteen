import { flushSync, mount as mountSvelte } from 'svelte'
import type { Pen } from '../core/pen'
import App from './App.svelte'

export const mount = (target: HTMLElement, pen: Pen, notice: string) => {
  mountSvelte(App, { target, props: { pen, notice } })
  // Run onMount now, like Solid does, instead of a task later.
  flushSync()
}
