/** Made by the build, see build/plugins.ts. Names are separated by spaces. */
declare module 'virtual:names' {
  /** Tag to its own attributes. */
  export const tags: Record<string, string>
  /** What every tag may have. */
  export const attributes: string
  /** By attribute, or by tag and attribute where that differs. */
  export const attributeValues: Record<string, string>
  /** Values of CSS, of any property. The browser says which of them it takes. */
  export const words: string
  /** By property, where the browser cannot say that. */
  export const propertyValues: Record<string, string>
  export const colors: string
  export const atRules: string
  export const pseudoClasses: string
  export const pseudoElements: string
}
/** Made by the build, see build/abbreviations.ts. */
declare module 'virtual:abbreviations' {
  const table: import('./editor/emmet').Abbreviations
  export default table
}
/** What the browser's own types are. Made by the build, see build/types.ts. */
declare module 'virtual:types' {
  const table: string
  export default table
}
/** The part of them that few dots need. */
declare module 'virtual:types-rare' {
  const table: string
  export default table
}
