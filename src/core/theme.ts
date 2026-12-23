export type Theme = 'system' | 'light' | 'dark'

/** What the button changes each theme to. */
const NEXT = { system: 'light', light: 'dark', dark: 'system' } as const

/** index.html applies a stored theme before the first paint. Colors follow from light-dark(). */
const root = document.documentElement.style

export const currentTheme = () => (root.colorScheme || 'system') as Theme

export function nextTheme(): Theme {
  const theme = NEXT[currentTheme()]
  root.colorScheme = theme === 'system' ? '' : theme
  try {
    if (theme === 'system') localStorage.removeItem('theme')
    else localStorage.setItem('theme', theme)
  } catch {} // Blocked or full: it lasts until the page closes.
  return theme
}

/** Half and half, a sun, a moon. */
export const THEME_ICONS: Record<Theme, string> = {
  system: 'M8 2a6 6 0 0 0 0 12 6 6 0 0 0 0-12v12a6 6 0 0 0 0-12',
  light: 'M8 5a3 3 0 0 0 0 6 3 3 0 0 0 0-6M8 1v1M8 14v1M1 8h1M14 8h1M3 3l.7.7M12.3 12.3l.7.7M13 3l-.7.7M3.7 12.3 3 13',
  dark: 'M13.5 9.5A6 6 0 1 1 6.5 2.5a5 5 0 0 0 7 7z',
}
