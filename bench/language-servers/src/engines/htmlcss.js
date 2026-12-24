import * as css from './css.js'
import * as html from './html.js'

export const ready = Promise.resolve()
export const run = (text, offset, language) => (language === 'css' ? css : html).run(text, offset)
