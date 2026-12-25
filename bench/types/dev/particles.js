const canvas = document.querySelector('canvas')
const ctx = canvas.getContext('2d')
const particles = Array.from({ length: 50 }, () => ({ x: Math.random() * canvas.width, y: 0, speed: 1 + Math.random(), hue: 200 }))
function frame(time) {
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  for (const p of particles) {
    p.y += p.speed
    if (p.y > canvas.height) p.y = 0
    ctx.fillStyle = `hsl(${p.hue} 80% 50%)`
    ctx.beginPath()
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2)
    ctx.fill()
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
canvas.addEventListener('pointermove', (event) => particles.push({ x: event.offsetX, y: event.offsetY, speed: 2, hue: event.pressure * 360 }))
