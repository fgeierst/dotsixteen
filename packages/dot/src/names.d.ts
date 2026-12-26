/** Made by the build, see build/plugins.ts. Names are separated by spaces. */
declare module 'virtual:names' {
  /** Tag to its own attributes. */
  export const tags: Record<string, string>
  /** What every tag may have. */
  export const attributes: string
  /** By attribute, or by tag and attribute where that differs. */
  export const attributeValues: Record<string, string>
  export const propertyValues: Record<string, string>
  export const colorProperties: string
  export const colors: string
  export const atRules: string
  export const pseudoClasses: string
  export const pseudoElements: string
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
