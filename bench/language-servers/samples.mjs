// Code as in a dot, repeated until it has `kb`, with the caret where | is.
const PARTS = {
  js: (i) => `const canvas${i} = document.querySelector('#stage${i}')
const ctx${i} = canvas${i}.getContext('2d')
const balls${i} = Array.from({ length: 20 }, (_, k) => ({ x: k * 10, y: 0, vx: Math.random(), vy: 1, r: 4 }))
function draw${i}(time) {
  ctx${i}.clearRect(0, 0, canvas${i}.width, canvas${i}.height)
  for (const ball of balls${i}) {
    ball.x += ball.vx
    ball.y = (ball.y + ball.vy) % canvas${i}.height
    ctx${i}.beginPath()
    ctx${i}.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2)
    ctx${i}.fill()
  }
  requestAnimationFrame(draw${i})
}
canvas${i}.addEventListener('pointerdown', (event) => balls${i}.push({ x: event.offsetX, y: event.offsetY, vx: 1, vy: 2, r: 6 }))
requestAnimationFrame(draw${i})
`,
  css: (i) => `.card${i} {
  display: grid;
  gap: 1rem;
  padding: 1rem 2rem;
  border-radius: 12px;
  background: light-dark(#fff, #222);
  &:hover { translate: 0 -2px; }
}
@media (width < 600px) { .card${i} { padding: .5rem; } }
`,
  html: (i) => `<section class="card${i}" id="s${i}">
  <h2>Title ${i}</h2>
  <p>Some text with a <a href="#s${i}">link</a>.</p>
  <label>Name <input type="text" name="n${i}" required></label>
  <button type="button" popovertarget="p${i}">Open</button>
</section>
`,
}
const ENDS = { js: 'ctx0.fi|', css: 'a { display: fl| }', html: '<input type="|">' }

export function sample(language, kb) {
  let text = ''
  for (let i = 0; text.length < kb * 1024; i++) text += PARTS[language](i)
  const end = ENDS[language]
  return { language, text: text + end.replace('|', ''), offset: text.length + end.indexOf('|') }
}

/** The HTML of the dot in which CASES are typed. */
export const HTML = '<canvas id="stage" class="card"></canvas>'
/** What was typed, and what should be among the first eight suggestions. */
export const CASES = [
  ['html', '<input type="ch', 'checkbox'],
  ['html', '<form method="di', 'dialog'],
  ['html', '<button popo', 'popovertarget'],
  ['html', '<img load', 'loading'],
  ['css', 'a { display: fl', 'flex'],
  ['css', 'a { color: red } a:ho', 'hover'],
  ['css', 'a { color: red }\n@med', 'media'],
  ['css', 'a { border-rad', 'border-radius'],
  ['css', ':root { --accent: red } a { color: var(--ac', '--accent'],
  ['css', 'a { color: red }\n.ca', 'card'],
  ['js', 'const ctx = document.querySelector("canvas").getContext("2d")\nctx.clearR', 'clearRect'],
  ['js', 'const el = document.querySelector("#stage")\nel.getCont', 'getContext'],
  ['js', 'const ball = { speed: 1, radius: 4 }\nball.ra', 'radius'],
  ['js', 'const audio = new AudioContext()\naudio.createOsc', 'createOscillator'],
  ['js', 'new IntersectionObserver((entries) => {\n  entries[0].isInt', 'isIntersecting'],
  ['js', 'document.querySelector("canvas").addEventListener("pointerdown", (event) => event.pointerT', 'pointerType'],
  ['js', 'document.querySelector("#st', 'stage'],
]
