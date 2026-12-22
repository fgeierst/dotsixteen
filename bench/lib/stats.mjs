export const quantile = (xs, q) => {
  const s = [...xs].sort((a, b) => a - b)
  const i = (s.length - 1) * q
  const lo = Math.floor(i)
  return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo)
}
export const median = (xs) => quantile(xs, 0.5)

/** 95% bootstrap confidence interval for median(a)/median(b) - 1. Seeded, so reports are reproducible. */
export function ratioCI(a, b, rounds = 2000) {
  let seed = 42
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
  const resample = (xs) => median(xs.map(() => xs[Math.floor(rnd() * xs.length)]))
  const rs = Array.from({ length: rounds }, () => resample(a) / resample(b) - 1)
  return [quantile(rs, 0.025), quantile(rs, 0.975)]
}
