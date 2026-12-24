/** What every worker does: names in the engine's own order. */
export const answer = ({ ready, run }) => addEventListener('message', async ({ data: { id, text, offset, language } }) => {
  try {
    await ready
    const items = await run(text, offset, language)
    const order = (i) => i.sortText ?? ''
    postMessage({ id, names: [...items].sort((a, b) => (order(a) < order(b) ? -1 : order(a) > order(b) ? 1 : 0)).map((i) => i.label ?? i.name) })
  } catch (e) {
    postMessage({ id, error: String(e.stack ?? e) })
  }
})
