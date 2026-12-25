import { tintAsApp } from './tint'

export const THEMES = ['system', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]

/** index.html applies a stored theme before the first paint. Colors follow from light-dark(). */
const root = document.documentElement.style

export const currentTheme = () => (root.colorScheme || 'system') as Theme

export function applyTheme(theme: Theme): Theme {
  root.colorScheme = theme === 'system' ? '' : theme
  tintAsApp()
  try {
    if (theme === 'system') localStorage.removeItem('theme')
    else localStorage.setItem('theme', theme)
  } catch {} // Blocked or full: it lasts until the page closes.
  return theme
}
