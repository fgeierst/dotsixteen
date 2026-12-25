export const FIELDS = ['html', 'css', 'js', 'md'] as const
export type Field = (typeof FIELDS)[number]
/** `md` is the README: about the dot, and not part of its page. */
export type Dot = { title: string } & Record<Field, string>

export const LABELS: Record<Field, string> = { html: 'HTML', css: 'CSS', js: 'JS', md: 'README.md' }
