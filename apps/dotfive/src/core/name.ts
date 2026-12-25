// Names for new dots, such as "Brave otter".
const FIRST = 'Amber Bold Brave Bright Calm Clever Cosmic Crisp Curious Dapper Eager Fancy Fuzzy Gentle Golden Happy Jolly Lively Lucky Mellow Mighty Misty Neon Nimble Playful Quiet Quirky Rapid Shiny Silver Snappy Sunny Swift Tiny Velvet Witty'.split(' ')
const SECOND = 'acorn badger beacon biscuit canyon cactus cloud comet coral cricket falcon fern fjord fox galaxy harbor heron island kettle koala lantern lemon maple meadow meteor otter panda pebble pepper pixel puffin river robin rocket teapot walrus'.split(' ')
const pick = (words: string[]) => words[Math.floor(Math.random() * words.length)]

export const randomName = () => `${pick(FIRST)} ${pick(SECOND)}`
