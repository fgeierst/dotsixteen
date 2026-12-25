const form = document.querySelector('form')
const list = document.getElementById('list')
const todos = JSON.parse(localStorage.getItem('todos') ?? '[]')
const items = [{ text: 'Buy milk', done: false }, { text: 'Write code', done: true }]
function render() {
  list.replaceChildren(...items.map((item, i) => {
    const li = document.createElement('li')
    li.textContent = item.text.toUpperCase()
    li.classList.toggle('done', item.done)
    li.dataset.index = String(i).padStart(2, '0')
    li.addEventListener('click', (e) => {
      item.done = !item.done
      e.currentTarget.dispatchEvent(new CustomEvent('toggled', { bubbles: true }))
      render()
    })
    return li
  }))
  const open = items.filter((t) => !t.done)
  document.title = open.length.toString()
}
form.addEventListener('submit', (event) => {
  event.preventDefault()
  const data = new FormData(form)
  items.push({ text: data.get('text').toString().trim(), done: false })
  form.reset()
  localStorage.setItem('todos', JSON.stringify(items))
  render()
})
render()
