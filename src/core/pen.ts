export const FIELDS = ['html', 'css', 'js'] as const
export type Field = (typeof FIELDS)[number]
export type Pen = { title: string } & Record<Field, string>

export const LABELS: Record<Field, string> = { html: 'HTML', css: 'CSS', js: 'JS' }

/** The favicon in index.html, so that the drawing is in the page only once. */
export const LOGO = document.querySelector<HTMLLinkElement>('link[rel=icon]')!.href
