const questions = [
  { q: 'Capital of France?', options: ['Paris', 'Rome'], answer: 0 },
  { q: '2 + 2?', options: ['3', '4'], answer: 1 },
]
const byTopic = Object.groupBy(questions, (item) => (item.answer ? 'math' : 'geo'))
const score = { right: 0, wrong: 0, log: new Map() }
const dialog = document.querySelector('dialog')
const template = document.querySelector('template')
function ask(index) {
  const current = questions[index]
  if (!current) return finish()
  const copy = template.content.cloneNode(true)
  copy.querySelector('h2').textContent = current.q.trim()
  const buttons = current.options.map((text, i) => {
    const b = document.createElement('button')
    b.append(text.at(0).toUpperCase())
    b.onclick = (ev) => {
      ev.stopPropagation()
      const right = i === current.answer
      right ? score.right++ : score.wrong++
      score.log.set(current.q, { right, when: new Date() })
      ask(index + 1)
    }
    return b
  })
  dialog.append(copy, ...buttons)
  buttons[0].focus()
}
function finish() {
  const lines = Array.from(score.log, ([question, entry]) => `${question.length}: ${entry.when.getTime()}`)
  dialog.textContent = lines.join('\n').padEnd(10)
  dialog.showModal()
  dialog.returnValue.concat('!')
  const share = score.right / questions.length
  dialog.dataset.share = share.toPrecision(2)
}
dialog.addEventListener('close', () => { console.log(dialog.returnValue.length) })
byTopic.geo.forEach((item) => console.log(item.options.length))
ask(0)
