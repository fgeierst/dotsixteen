class Vector {
  constructor(x = 0, y = 0) {
    this.x = x
    this.y = y
  }
  add(other) {
    return new Vector(this.x + other.x, this.y + other.y)
  }
  get length() { return Math.hypot(this.x, this.y) }
  static from(list) { return new Vector(list[0], list[1]) }
}
class Ball {
  velocity = new Vector(1, 2)
  trail = []
  #element = document.createElement('div')
  constructor(position) {
    this.position = position ?? new Vector()
    this.#element.className = 'ball'
    document.body.append(this.#element)
  }
  move() {
    this.position = this.position.add(this.velocity)
    this.#element.style.translate = `${this.position.x.toFixed(1)}px ${this.position.y}px`
    return this
  }
}
const ball = new Ball(new Vector(10, 10))
ball.move().move()
const v = Vector.from([1, 2]).add(new Vector(3))
console.log(v.length.toFixed(2), ball.velocity.length)
setInterval(() => ball.move(), 16)
