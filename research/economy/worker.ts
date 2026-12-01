import { simulate } from './engine'
self.onmessage = (e) => {
  try {
    for (const [i, c] of e.data.entries()) {
      const result = simulate(c, (day) => self.postMessage({ progress: true, i, day }))
      self.postMessage({ result })
    }
    self.postMessage({ done: true })
  } catch (err) {
    self.postMessage({ error: String(err) })
  }
}
