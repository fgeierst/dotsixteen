import { render } from '@solidjs/web'
import type { Dot } from '../core/dot'
import { App } from './App'

export const mount = (target: HTMLElement, dot: Dot, notice: string) => {
  render(() => <App dot={dot} notice={notice} />, target)
}
