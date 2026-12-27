import { find } from './ui'

/**
 * What the browser shows around the page: the color of the housing. Safari takes it from the body, which has it from
 * app.css, others from the meta tag. Again after a change of theme.
 */
export function tintAsApp() {
  find<HTMLMetaElement>('[name=theme-color]').content = getComputedStyle(document.body).backgroundColor
}
