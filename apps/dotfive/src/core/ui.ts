// What both UIs show the same way.
import type { Field } from '@dotfive/dot/dot'

/** What an empty editor says. */
export const PLACEHOLDERS: Record<Field, string> = { html: 'Start typing', css: 'Give it a look', js: 'Make it move', md: 'Say what it is' }

/** The logo: a 5 of dots, five high. The dot before it has another color. */
export const FIVE = 'M4.5.5h0M3.5.5h0M2.5.5h0M2.5 1.5h0M2.5 2.5h0M3.5 2.5h0M4.5 3.5h0M2.5 4.5h0M3.5 4.5h0'

/** The icon of Copy link. */
export const LINK = 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7'

/** The icon of the key that replays the steps. */
export const PLAY = 'M1 .5v14l11-7z'
