const sections = Array.from(document.querySelectorAll('section'))
const nav = document.querySelector('nav')
const links = sections.map((section) => {
  const link = Object.assign(document.createElement('a'), { href: '#' + section.id })
  link.textContent = section.querySelector('h2').textContent
  return { section, link }
})
nav.append(...links.map((l) => l.link))
const throttle = (fn, wait = 100) => {
  let last = 0
  return (...args) => { const now = Date.now(); if (now - last > wait) { last = now; fn(...args) } }
}
const update = throttle(() => {
  const active = links.findLast(({ section }) => section.getBoundingClientRect().top < innerHeight / 2) ?? links[0]
  for (const { link, section } of links) link.toggleAttribute('aria-current', section === active.section)
  history.replaceState(null, '', active.link.hash)
})
addEventListener('scroll', update, { passive: true })
const media = matchMedia('(prefers-reduced-motion: reduce)')
media.addEventListener('change', (change) => { nav.style.scrollBehavior = change.matches ? 'auto' : 'smooth' })
const params = new URLSearchParams(location.search)
for (const [key, value] of params) console.log(key.trim(), value.split(','))
const video = document.querySelector('video')
video.play().then(() => { video.volume = 0.5 })
const pattern = /(\d+)-(\d+)/g
for (const match of 'a 1-2 b 3-4'.matchAll(pattern)) console.log(match.index.toFixed(), match[1].length)
nav.closest('header').animate({ opacity: [0, 1] }, { duration: 300 }).onfinish = (e) => console.log(e.type.length)
