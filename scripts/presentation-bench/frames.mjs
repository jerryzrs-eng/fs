// Measure visible-page animation opportunities and the subset with a draw on the game canvas.
// The buffer and instrumentation exist only in the benchmark page and are detached after sampling.
export function startFrames() {
  const stream = [], drawn = []
  const ctx = document.querySelector('#world canvas').getContext('2d')
  const orig = ctx.drawImage
  let didDraw = false, prev = 0, prevDraw = 0, id
  ctx.drawImage = function (...args) { didDraw = true; return orig.apply(this, args) }
  function tick(t) {
    if (prev) stream.push(Math.round((t-prev)*100)/100)
    if (didDraw && prevDraw) drawn.push(Math.round((t-prevDraw)*100)/100)
    if (didDraw) prevDraw = t
    didDraw = false
    prev = t
    id = requestAnimationFrame(tick)
  }
  id = requestAnimationFrame(tick)
  window.finishBenchFrames = () => {
    cancelAnimationFrame(id)
    ctx.drawImage = orig
    delete window.finishBenchFrames
    return { stream, drawn }
  }
}
export function summary(raw) {
  const sorted = [...raw].sort((a,b) => a-b)
  const pct = p => sorted[Math.ceil(sorted.length * p) - 1]
  return { n: raw.length, p50: pct(.5), p95: pct(.95), p99: pct(.99), max: sorted.at(-1),
    over50: raw.filter(t => t > 50).length / raw.length, over100: raw.filter(t => t > 100).length / raw.length }
}
