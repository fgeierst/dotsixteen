import { render } from '@solidjs/web'
import type { Pen } from '../core/pen'
import { App } from './App'

export const mount = (target: HTMLElement, pen: Pen, notice: string) => {
  render(() => <App pen={pen} notice={notice} />, target)
}
