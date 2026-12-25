let audio
const button = document.querySelector('button.play')
const notes = { c: 261.6, d: 293.7, e: 329.6 }
function play(note) {
  audio ??= new AudioContext()
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.type = 'triangle'
  osc.frequency.value = notes[note]
  gain.gain.setValueAtTime(0.2, audio.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 1)
  osc.connect(gain).connect(audio.destination)
  osc.start()
  osc.stop(audio.currentTime + 1)
}
button.addEventListener('click', () => play('c'))
addEventListener('keydown', (e) => { if (e.key in notes && !e.repeat) play(e.key.toLowerCase()) })
Object.keys(notes).forEach((name) => console.log(name.toUpperCase()))
Object.entries(notes).map(([name, hz]) => `${name.length} ${hz.toFixed()}`)
