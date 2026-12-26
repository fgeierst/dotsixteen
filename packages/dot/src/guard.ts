/** The preview defines this function; loops.ts puts calls to it into every loop. */
export const GUARD = '__loop'
/** This, and a `}` after the body. */
export const CALL = `{${GUARD}();`
