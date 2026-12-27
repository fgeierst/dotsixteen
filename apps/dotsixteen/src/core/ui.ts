import type { Dot, Field } from '@dotsixteen/dot/dot'

export const MAC = /Mac|iP/.test(navigator.platform)

/** For what is in index.html. */
export const find = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!

/** What an empty editor says. */
export const PLACEHOLDERS: Record<Field, string> = { html: 'Start typing', css: 'Give it a look', js: 'Make it move', md: 'Say what it is' }

/** The lines of code in a dot, without blank ones. Nothing, if there are none. */
export const locOf = (dot: Pick<Dot, 'html' | 'css' | 'js'>) => {
  const lines = [dot.html, dot.css, dot.js].join('\n').match(/^.*\S/gm)
  return lines ? `${lines.length} LOC` : ''
}

/** The icon of the key that replays the steps. */
export const PLAY = 'M1 .5v14l11-7z'
