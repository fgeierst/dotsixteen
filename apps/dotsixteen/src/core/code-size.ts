/** How large the code is, next to all other text: that is up to the browser and the phone. In steps of WCAG's 200%. */
export const CODE_SIZES = ['1', '1.25', '1.5', '2'] as const

/** index.html applies a stored one before the first paint. The editors notice it by themselves. */
const root = document.documentElement.style
const NAME = '--code'

export const codeSize = () => root.getPropertyValue(NAME) || '1'
export const inPercent = (size: string) => `${Number(size) * 100}%`

export function setCodeSize(size: string) {
  root.setProperty(NAME, size)
  try {
    if (size === '1') localStorage.removeItem('code')
    else localStorage.setItem('code', size)
  } catch {} // Blocked or full: it lasts until the page closes.
}
