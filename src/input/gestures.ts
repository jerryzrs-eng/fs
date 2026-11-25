export interface Point {
  x: number
  y: number
}

interface GestureTarget {
  personAt(point: Point): string | null
  tap(point: Point): void
  hold(point: Point): void
  pan(dx: number, dy: number): void
  scale(factor: number, oldCenter: Point, newCenter: Point): void
  carry(id: string, point: Point): void
  drop(id: string, point: Point): void
  heldResident(id: string): void
  cancelCarry(): void
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/** One recognizer owns the entire pointer sequence. A pinch consumes both taps. */
export function bindGestures(canvas: HTMLCanvasElement, target: GestureTarget): () => void {
  const points = new Map<number, Point>()
  let mode: 'idle' | 'pressed' | 'pan' | 'carry' | 'pinch' | 'consumed' = 'idle'
  let start: Point = { x: 0, y: 0 }
  let person: string | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  const position = (event: MouseEvent): Point => {
    const bounds = canvas.getBoundingClientRect()
    if (document.documentElement.hasAttribute('data-rotated'))
      return { x: event.clientY - bounds.top, y: bounds.right - event.clientX }
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
  }
  function reset() {
    clearTimeout(timer)
    target.cancelCarry()
    points.clear()
    mode = 'idle'
    person = null
  }
  function down(event: PointerEvent) {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    event.preventDefault()
    const point = position(event)
    points.set(event.pointerId, point)
    canvas.setPointerCapture(event.pointerId)
    clearTimeout(timer)
    if (points.size > 1) {
      target.cancelCarry()
      mode = 'pinch'
      person = null
      return
    }
    start = point
    person = target.personAt(point)
    mode = 'pressed'
    timer = setTimeout(() => {
      if (mode !== 'pressed') return
      if (person) {
        mode = 'carry'
        target.carry(person, start)
      } else {
        mode = 'consumed'
        target.hold(start)
      }
    }, 360)
  }
  function move(event: PointerEvent) {
    const previous = points.get(event.pointerId)
    if (!previous) return
    const point = position(event)
    const pairBefore = [...points.values()]
    points.set(event.pointerId, point)
    if (mode === 'pinch') {
      const pair = [...points.values()]
      if (pair.length !== 2) return
      const before = distance(pairBefore[0], pairBefore[1])
      const after = distance(pair[0], pair[1])
      if (before >= 4 && after >= 4)
        target.scale(after / before, midpoint(pairBefore[0], pairBefore[1]), midpoint(pair[0], pair[1]))
      return
    }
    if (mode === 'pressed' && distance(point, start) > 7) {
      clearTimeout(timer)
      mode = person ? 'carry' : 'pan'
    }
    if (mode === 'pan') target.pan(point.x - previous.x, point.y - previous.y)
    if (mode === 'carry' && person) target.carry(person, point)
  }
  function end(event: PointerEvent) {
    if (!points.has(event.pointerId)) return
    clearTimeout(timer)
    const operation = mode
    const id = person
    points.delete(event.pointerId)
    mode = points.size ? 'consumed' : 'idle'
    person = null
    if (operation === 'pressed') target.tap(position(event))
    if (operation === 'carry' && id) {
      const released = position(event)
      if (distance(start, released) > 7) target.drop(id, released)
      else target.heldResident(id)
    }
    target.cancelCarry()
  }
  function cancel(event: PointerEvent) {
    if (points.has(event.pointerId)) reset()
  }
  function wheel(event: WheelEvent) {
    event.preventDefault()
    const factor = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1
    const delta = Math.max(-140, Math.min(140, event.deltaY * factor))
    const at = position(event)
    target.scale(Math.exp(-delta * 0.0018), at, at)
  }
  function context(event: Event) {
    event.preventDefault()
  }
  canvas.style.touchAction = 'none'
  canvas.addEventListener('contextmenu', context)
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', end)
  canvas.addEventListener('pointercancel', cancel)
  canvas.addEventListener('lostpointercapture', cancel)
  canvas.addEventListener('wheel', wheel, { passive: false })
  window.addEventListener('resize', reset)
  window.addEventListener('blur', reset)
  return () => {
    reset()
    canvas.removeEventListener('contextmenu', context)
    canvas.removeEventListener('pointerdown', down)
    canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerup', end)
    canvas.removeEventListener('pointercancel', cancel)
    canvas.removeEventListener('lostpointercapture', cancel)
    canvas.removeEventListener('wheel', wheel)
    window.removeEventListener('resize', reset)
    window.removeEventListener('blur', reset)
  }
}
