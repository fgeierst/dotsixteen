/** The function that stops endless loops. bridge.ts defines it in every dot, and picture.ts in their pictures. */
export const GUARD = '__loop'
/** What loops.ts puts before the condition of `while`, and before the body of `for`. */
export const CALLS = [`${GUARD}(),`, `if(${GUARD}());else `] as const
