const canvas = document.getElementById('game')
const g = canvas.getContext('2d')
const keys = new Set()
const player = { pos: { x: 10, y: 10 }, size: 8, lives: 3, name: 'P1' }
const enemies = []
const spawn = () => ({ pos: { x: 100, y: Math.random() * 100 }, alive: true })
for (let i = 0; i < 5; i++) enemies.push(spawn())
const hit = (a, b) => Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y) < player.size
document.addEventListener('keydown', (e) => keys.add(e.code))
document.addEventListener('keyup', (e) => keys.delete(e.code))
function loop(t) {
  if (keys.has('ArrowUp')) player.pos.y -= 1
  const alive = enemies.filter((enemy) => enemy.alive)
  alive.forEach((enemy) => { enemy.pos.x -= 1; if (hit(player, enemy)) { enemy.alive = false; player.lives-- } })
  g.save()
  g.font = '12px sans-serif'
  const width = g.measureText(player.name.repeat(2)).width
  g.fillText(player.name, player.pos.x - width / 2, player.pos.y)
  const gradient = g.createLinearGradient(0, 0, 0, 100)
  gradient.addColorStop(0, 'red')
  g.restore()
  requestAnimationFrame(loop)
}
loop(performance.now().valueOf())
