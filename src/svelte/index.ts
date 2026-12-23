import { flushSync, mount as mountSvelte } from 'svelte'
import type { Dot } from '../core/dot'
import App from './App.svelte'

export const mount = (target: HTMLElement, dot: Dot, notice: string) => {
  mountSvelte(App, { target, props: { dot, notice } })
  // Run onMount now, like Solid does, instead of a task later.
  flushSync()
}
