const seen = new Set()
const observer = new IntersectionObserver((entries, self) => {
  for (const { target, isIntersecting, intersectionRatio } of entries) {
    if (!isIntersecting) continue
    target.classList.add('visible')
    seen.add(target.id)
    self.unobserve(target)
    console.log(intersectionRatio.toFixed(2), seen.size)
  }
}, { threshold: 0.5 })
for (const card of document.querySelectorAll('article')) observer.observe(card)
const cards = [...document.querySelectorAll('article')]
const tallest = cards.reduce((a, b) => (a.offsetHeight > b.offsetHeight ? a : b))
tallest.scrollIntoView({ behavior: 'smooth' })
const byId = Object.fromEntries(cards.map((card) => [card.id, card]))
byId.intro.classList.remove('visible')
const top3 = cards.sort((a, b) => a.offsetTop - b.offsetTop).slice(0, 3)
top3[0].closest('main').scrollTo(0, 0)
new ResizeObserver(([entry]) => console.log(entry.contentRect.width.toFixed())).observe(document.body)
