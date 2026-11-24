import type { Room } from '../core/types'
import type { Point } from '../input/gestures'
import { connected, roomWidth } from '../systems/layout'
import { FLOOR, TILE } from './chamber'

/** Visual waypoints follow the same corridors and stacked lifts as construction. */
export function walkRoute(rooms: Room[], start: Room | undefined, destination: Room, feet: Point): Point[] {
  if (!start || start.id === destination.id) return [feet]
  const previous = new Map<Room, Room | null>([[start, null]])
  const queue = [start]
  for (let i = 0; i < queue.length && !previous.has(destination); i++) {
    for (const room of rooms) {
      if (previous.has(room) || !connected(queue[i], room)) continue
      previous.set(room, queue[i])
      queue.push(room)
    }
  }
  const path = [destination]
  while (previous.get(path[0])) path.unshift(previous.get(path[0])!)
  const points = path.map((room) => ({
    x: (room.x + roomWidth(room) / 2) * TILE,
    y: (room.y + 1) * FLOOR - 10,
  }))
  return [feet, ...points]
}

export function alongRoute(points: Point[], end: Point, distance: number): Point | undefined {
  for (let i = 0; i < points.length; i++) {
    const from = points[i],
      to = points[i + 1] ?? end
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    if (distance < length)
      return {
        x: from.x + ((to.x - from.x) * distance) / length,
        y: from.y + ((to.y - from.y) * distance) / length,
      }
    distance -= length
  }
}
