const status = document.querySelector('#status')
async function load(name) {
  const url = new URL('/api', location.href)
  url.searchParams.set('q', name)
  const response = await fetch(url)
  if (!response.ok) throw new Error(response.statusText)
  const type = response.headers.get('content-type')
  const text = await response.text()
  const lines = text.split('\n').map((line) => line.trim()).filter((line) => line.length > 0)
  const words = new Map()
  for (const line of lines) words.set(line, (words.get(line) ?? 0) + 1)
  const sorted = [...words.entries()].sort((a, b) => b[1].toFixed(1).localeCompare(a[1].toFixed(1)))
  return { type, sorted, first: lines.at(0) }
}
load('cats').then((result) => {
  status.textContent = result.first.slice(0, 10)
  console.log(result.sorted.length)
}).catch((error) => console.error(error.message))
