import { render } from '@solidjs/web'
import type { Dot } from '@dotfive/dot/dot'
import { App } from './App'

export const mount = (target: HTMLElement, dot: Dot, foreign: boolean, notice: string) => {
  render(() => <App dot={dot} foreign={foreign} notice={notice} />, target)
}
