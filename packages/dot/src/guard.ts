/** The function that stops endless loops. bridge.ts defines it in every dot, and picture.ts in their pictures. */
export const GUARD = '__loop'
/** What loops.ts puts before the body of every loop, with a `}` after it. */
export const CALL = `{${GUARD}();`
