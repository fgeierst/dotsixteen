import { render } from '@solidjs/web'
import type { Dot } from '@dotsixteen/dot/dot'
import { App } from './App'

export const mount = (target: HTMLElement, dot: Dot, foreign: boolean, notice: string, signedIn?: string) => {
  render(() => <App dot={dot} foreign={foreign} notice={notice} signedIn={signedIn} />, target)
}
