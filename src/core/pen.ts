export const FIELDS = ['html', 'css', 'js'] as const
export type Field = (typeof FIELDS)[number]
export type Pen = { title: string } & Record<Field, string>

export const LABELS: Record<Field, string> = { html: 'HTML', css: 'CSS', js: 'JS' }

/** The favicon in index.html, so that the drawing is in the page only once. */
export const LOGO = document.querySelector<HTMLLinkElement>('link[rel=icon]')!.href

export const STARTER: Omit<Pen, 'title'> = {
  html: '<main>\n  <h1>Hello, pen</h1>\n  <button type="button">Clicked 0 times</button>\n</main>\n',
  css: 'body {\n  display: grid;\n  place-items: center;\n  min-height: 100vh;\n  margin: 0;\n  font: 1.1rem system-ui, sans-serif;\n}\n',
  js: "const button = document.querySelector('button')\nlet count = 0\n\nbutton.addEventListener('click', () => {\n  button.textContent = `Clicked ${++count} times`\n})\n",
}
