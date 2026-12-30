export const FIELDS = ['html', 'css', 'js', 'md'] as const
export type Field = (typeof FIELDS)[number]
export type AttachmentType = 'image/jpeg' | 'image/svg+xml'
/** An image attached to a dot, referenced by its `name` in HTML, CSS or JS. */
export type Attachment = { name: string; type: AttachmentType; data: Uint8Array<ArrayBuffer> }
/** `md` is the README: about the dot, and not part of its page. `files` holds optional attached images. */
export type Dot = { title: string; files?: Attachment[] } & Record<Field, string>

export const LABELS: Record<Field, string> = { html: 'HTML', css: 'CSS', js: 'JS', md: 'README.md' }
