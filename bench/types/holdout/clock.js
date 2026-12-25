const hands = document.querySelectorAll('.hand')
const format = new Intl.DateTimeFormat('en', { timeStyle: 'medium' })
const output = document.querySelector('output')
function tick() {
  const now = new Date()
  const angles = [now.getHours() * 30, now.getMinutes() * 6, now.getSeconds() * 6]
  hands.forEach((hand, i) => hand.style.setProperty('--angle', `${angles[i].toFixed(0)}deg`))
  output.value = format.format(now)
  const parts = format.formatToParts(now).find((part) => part.type === 'hour')
  output.dataset.hour = parts.value.padStart(2, '0')
}
const timer = setInterval(tick, 1000)
document.addEventListener('visibilitychange', () => { if (document.hidden) clearInterval(timer) })
tick()
