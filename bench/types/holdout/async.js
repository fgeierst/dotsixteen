const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const input = document.querySelector('input[type=search]')
const results = document.querySelector('ul')
let controller = new AbortController()
input.addEventListener('input', async (event) => {
  controller.abort()
  controller = new AbortController()
  const { signal } = controller
  await sleep(200)
  try {
    const blob = await fetch('/s?q=' + encodeURIComponent(event.target.value), { signal }).then((r) => r.blob())
    const text = await blob.text()
    results.innerHTML = text.replaceAll('\n', '<br>')
    results.firstElementChild?.scrollIntoView()
  } catch (error) {
    if (error.name !== 'AbortError') results.append(error.message)
  }
})
async function* count() { for (let i = 0; i < 3; i++) { await sleep(10); yield i } }
async function main() {
  for await (const n of count()) console.log(n.toFixed(1))
  const [a, b] = await Promise.all([sleep(1), fetch('/x')])
  b.headers.forEach((value, key) => console.log(key.toUpperCase(), value.trim()))
  const channel = new BroadcastChannel('x')
  channel.onmessage = (e) => { document.title = e.origin.toLowerCase() }
  channel.postMessage({ hi: true })
}
main().finally(() => controller.signal.throwIfAborted())
