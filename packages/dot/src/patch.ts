/**
 * Applies the difference between two versions of the HTML source to the page as it is
 * now. Only what differs is touched, so what the user or a script did elsewhere stays.
 * Throws if the page no longer matches the source there; then only a reload helps.
 *
 * It runs inside the dot: its source text is sent there, so it must not use anything
 * from outside itself.
 */
export function patch(live: Element, old: Element, now: Element) {
  for (const { name } of old.attributes) if (!now.hasAttribute(name)) live.removeAttribute(name)
  // As nodes, because half-typed names that the parser accepts are errors for setAttribute().
  for (const a of now.attributes) if (old.getAttribute(a.name) !== a.value) live.setAttributeNode(a.cloneNode() as Attr)

  const [page, before, after] = [live, old, now].map((n) => [...n.childNodes])
  let start = 0
  while (start < before.length && start < after.length && before[start].isEqualNode(after[start])) start++
  let same = 0
  while (same < Math.min(before.length, after.length) - start && before.at(-1 - same)!.isEqualNode(after.at(-1 - same)!)) same++
  const end = before.length - same
  // Including the node after the change, because new ones go in front of it.
  for (let i = start; i <= end && i < before.length; i++) if (page[i]?.nodeName !== before[i].nodeName) throw new Error('Page differs')

  for (let i = start; i < Math.max(end, after.length - same); i++) {
    const node = page[i]
    const next = i < after.length - same ? after[i] : null
    if (i >= end) live.insertBefore(next!, page[end] ?? null)
    else if (!next) node.remove()
    else if (node.nodeName !== next.nodeName) node.replaceWith(next)
    else if (next.nodeType === 1) patch(node as Element, before[i] as Element, next as Element)
    else node.nodeValue = next.nodeValue
  }
}
