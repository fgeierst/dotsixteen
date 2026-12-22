export const FIELDS = ['html', 'css', 'js'] as const
export type Field = (typeof FIELDS)[number]
export type Pen = { title: string } & Record<Field, string>

export const LABELS: Record<Field, string> = { html: 'HTML', css: 'CSS', js: 'JS' }
