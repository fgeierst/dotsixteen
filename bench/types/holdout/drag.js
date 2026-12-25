const box = document.querySelector('.box')
let drag = null
const state = { left: 0, top: 0, history: [{ left: 0, top: 0 }] }
box.onpointerdown = (event) => {
  box.setPointerCapture(event.pointerId)
  const rect = box.getBoundingClientRect()
  drag = { dx: event.clientX - rect.left, dy: event.clientY - rect.top }
}
box.addEventListener('pointermove', ({ clientX, clientY, target }) => {
  if (!drag) return
  state.left = clientX - drag.dx
  state.top = clientY - drag.dy
  box.animate([{ opacity: 0.5 }, { opacity: 1 }], 100).finished.then((animation) => animation.cancel())
  box.style.left = state.left.toFixed(0) + 'px'
})
addEventListener('pointerup', () => {
  drag = null
  const last = state.history.at(-1)
  if (last.left !== state.left) state.history.push({ left: state.left, top: state.top })
  const { history } = state
  history.slice(-5).reverse().forEach((entry) => console.log(entry.top))
})
