/** Made by the build, see vite.config.ts. Names are separated by spaces. */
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
/** TypeScript 7 as WebAssembly. Made by the build, see vite.config.ts. */
declare module 'virtual:typescript' {
  /** Where the compiler is, packed with gzip. */
  export const compiler: string
}
