import type { Room } from '../core/types'
import type { Point } from '../input/gestures'
import { connected, roomWidth } from '../systems/layout'
import { FLOOR, TILE } from './chamber'

export const WALK_SPEED_PX_PER_MS = 0.135
export const LIFT_RIDE_SPEED_PX_PER_MS = 0.165
export const LIFT_ENTER_MS = 220
export const LIFT_EXIT_MS = 200

export type RouteSegmentKind = 'walk' | 'lift-enter' | 'lift-ride' | 'lift-exit'

export interface RouteSegment {
  kind: RouteSegmentKind
  from: Point
  to: Point
  floor: number
  durationMs: number
  liftCol?: number
  liftRoomId?: string
  fromFloor?: number
  toFloor?: number
  shaftRoomIds?: string[]
}

export interface RouteSample {
  x: number
  y: number
  kind: RouteSegmentKind
  dx: number
  dy: number
  progress: number
  liftCol?: number
  liftRoomId?: string
  fromFloor?: number
  toFloor?: number
  shaftRoomIds?: string[]
}

export function floorFootY(floor: number): number {
  return (floor + 1) * FLOOR - 10
}

export function liftCenterX(liftCol: number): number {
  return (liftCol + 0.5) * TILE
}

function shortestRoomPath(rooms: Room[], start: Room, destination: Room): Room[] | null {
  if (start.id === destination.id) return [start]
  const previous = new Map<Room, Room | null>([[start, null]])
  const queue: Room[] = [start]
  for (let i = 0; i < queue.length && !previous.has(destination); i++) {
    const cur = queue[i]!
    for (const candidate of rooms) {
      if (previous.has(candidate) || !connected(cur, candidate)) continue
      previous.set(candidate, cur)
      queue.push(candidate)
    }
  }
  if (!previous.has(destination)) return null
  const path: Room[] = [destination]
  while (previous.get(path[0]!)) path.unshift(previous.get(path[0]!)!)
  return path
}

function shaftRoomsBetween(rooms: Room[], liftCol: number, yA: number, yB: number): string[] {
  const low = Math.min(yA, yB)
  const high = Math.max(yA, yB)
  return rooms
    .filter((r) => r.kind === 'lift' && r.x === liftCol && r.y >= low && r.y <= high)
    .sort((a, b) => a.y - b.y)
    .map((r) => r.id)
}

function appendWalk(segments: RouteSegment[], from: Point, to: Point, floor: number): Point {
  const dist = Math.hypot(to.x - from.x, to.y - from.y)
  if (dist > 1.5) {
    segments.push({
      kind: 'walk',
      from: { x: from.x, y: from.y },
      to: { x: to.x, y: to.y },
      floor,
      durationMs: Math.max(90, dist / WALK_SPEED_PX_PER_MS),
    })
  }
  return { x: to.x, y: to.y }
}

/**
 * Plans a physically grounded multi-segment route across shelter corridors and elevator shafts.
 * Handles same-room shifts, same-floor multi-room walks, single/multi-shaft elevator transfers,
 * and mid-elevator re-assignments without ever clipping through floors or rock.
 */
export function planResidentRoute(
  rooms: Room[],
  origin: Room | undefined,
  destination: Room,
  startPos: Point,
  targetPos: Point,
  activeLiftCol?: number | null
): RouteSegment[] {
  const segments: RouteSegment[] = []
  let cursor: Point = { x: startPos.x, y: startPos.y }

  // Case A: Resident is currently inside an elevator shaft (mid-ride / mid-door) when re-assigned.
  if (activeLiftCol != null) {
    const shaftLifts = rooms.filter((r) => r.kind === 'lift' && r.x === activeLiftCol)
    if (shaftLifts.length > 0) {
      let bestExit: Room | null = null
      let bestPath: Room[] | null = null
      let bestScore = Infinity
      for (const candidateLift of shaftLifts) {
        const subPath = shortestRoomPath(rooms, candidateLift, destination)
        if (!subPath) continue
        // If subPath immediately continues vertically in the same lift shaft, skip intermediate stops!
        if (
          subPath.length >= 2 &&
          subPath[1]!.kind === 'lift' &&
          subPath[1]!.x === activeLiftCol &&
          subPath[1]!.y !== candidateLift.y
        ) {
          continue
        }
        const rideDist = Math.abs(floorFootY(candidateLift.y) - 2 - cursor.y)
        const score = rideDist / LIFT_RIDE_SPEED_PX_PER_MS + subPath.length * 650
        if (score < bestScore) {
          bestScore = score
          bestExit = candidateLift
          bestPath = subPath
        }
      }
      if (bestExit && bestPath) {
        const liftX = liftCenterX(activeLiftCol)
        const cabExitY = floorFootY(bestExit.y) - 2
        const approxFromFloor = Math.max(0, Math.round((cursor.y + 10) / FLOOR - 1))
        if (Math.abs(cabExitY - cursor.y) > 1.5) {
          segments.push({
            kind: 'lift-ride',
            from: { x: liftX, y: cursor.y },
            to: { x: liftX, y: cabExitY },
            floor: bestExit.y,
            fromFloor: approxFromFloor,
            toFloor: bestExit.y,
            liftCol: activeLiftCol,
            liftRoomId: bestExit.id,
            shaftRoomIds: shaftRoomsBetween(rooms, activeLiftCol, approxFromFloor, bestExit.y),
            durationMs: Math.max(320, Math.abs(cabExitY - cursor.y) / LIFT_RIDE_SPEED_PX_PER_MS),
          })
        }
        const corridorExit: Point = { x: liftX, y: floorFootY(bestExit.y) }
        segments.push({
          kind: 'lift-exit',
          from: { x: liftX, y: cabExitY },
          to: corridorExit,
          floor: bestExit.y,
          liftCol: activeLiftCol,
          liftRoomId: bestExit.id,
          durationMs: LIFT_EXIT_MS,
        })
        cursor = corridorExit
        return appendPathSegments(rooms, bestPath, cursor, targetPos, segments)
      }
    }
  }

  if (!origin) {
    appendWalk(segments, cursor, targetPos, destination.y)
    return segments
  }

  if (origin.id === destination.id) {
    appendWalk(segments, cursor, targetPos, destination.y)
    return segments
  }

  const path = shortestRoomPath(rooms, origin, destination)
  if (!path) {
    // Disconnected topology fallback: horizontal walk if same floor, otherwise clean direct transition
    appendWalk(segments, cursor, targetPos, destination.y)
    return segments
  }

  return appendPathSegments(rooms, path, cursor, targetPos, segments)
}

function appendPathSegments(
  rooms: Room[],
  path: Room[],
  initialCursor: Point,
  targetPos: Point,
  segments: RouteSegment[]
): RouteSegment[] {
  let cursor = { x: initialCursor.x, y: initialCursor.y }
  let i = 0
  while (i < path.length) {
    const cur = path[i]!
    const next = path[i + 1]
    if (cur.kind === 'lift' && next && next.kind === 'lift' && cur.x === next.x && cur.y !== next.y) {
      let j = i + 1
      while (
        j + 1 < path.length &&
        path[j + 1]!.kind === 'lift' &&
        path[j + 1]!.x === cur.x &&
        path[j + 1]!.y !== path[j]!.y
      ) {
        j++
      }
      const exitLift = path[j]!
      const liftX = liftCenterX(cur.x)
      const entryCorridor: Point = { x: liftX, y: floorFootY(cur.y) }
      cursor = appendWalk(segments, cursor, entryCorridor, cur.y)

      const cabStart: Point = { x: liftX, y: floorFootY(cur.y) - 2 }
      const cabEnd: Point = { x: liftX, y: floorFootY(exitLift.y) - 2 }
      segments.push({
        kind: 'lift-enter',
        from: entryCorridor,
        to: cabStart,
        floor: cur.y,
        liftCol: cur.x,
        liftRoomId: cur.id,
        durationMs: LIFT_ENTER_MS,
      })
      segments.push({
        kind: 'lift-ride',
        from: cabStart,
        to: cabEnd,
        floor: exitLift.y,
        fromFloor: cur.y,
        toFloor: exitLift.y,
        liftCol: cur.x,
        liftRoomId: exitLift.id,
        shaftRoomIds: shaftRoomsBetween(rooms, cur.x, cur.y, exitLift.y),
        durationMs: Math.max(400, Math.abs(cabEnd.y - cabStart.y) / LIFT_RIDE_SPEED_PX_PER_MS),
      })
      const exitCorridor: Point = { x: liftX, y: floorFootY(exitLift.y) }
      segments.push({
        kind: 'lift-exit',
        from: cabEnd,
        to: exitCorridor,
        floor: exitLift.y,
        liftCol: exitLift.x,
        liftRoomId: exitLift.id,
        durationMs: LIFT_EXIT_MS,
      })
      cursor = exitCorridor
      i = j + 1
      continue
    }
    i++
  }

  const destination = path[path.length - 1]!
  appendWalk(segments, cursor, targetPos, destination.y)
  return segments
}

/** Smoothly adjusts the final workstation endpoint when room staffing slots shift mid-transit. */
export function updateRouteEndpoint(segments: RouteSegment[], targetPos: Point, floor: number): void {
  if (!segments.length) return
  const last = segments[segments.length - 1]!
  if (last.kind === 'walk') {
    const delta = Math.hypot(targetPos.x - last.to.x, targetPos.y - last.to.y)
    if (delta > 0.5) {
      last.to = { x: targetPos.x, y: targetPos.y }
      last.durationMs = Math.max(90, Math.hypot(last.to.x - last.from.x, last.to.y - last.from.y) / WALK_SPEED_PX_PER_MS)
    }
  } else if (Math.hypot(targetPos.x - last.to.x, targetPos.y - last.to.y) > 2) {
    appendWalk(segments, last.to, targetPos, floor)
  }
}

export function sampleResidentRoute(segments: RouteSegment[], elapsedMs: number): RouteSample | null {
  if (!segments.length) return null
  let remaining = Math.max(0, elapsedMs)
  for (const seg of segments) {
    if (remaining < seg.durationMs) {
      const rawU = seg.durationMs > 0 ? Math.min(1, Math.max(0, remaining / seg.durationMs)) : 1
      let u = rawU
      if (seg.kind === 'lift-ride') {
        // Mechanical cab ease-in / ease-out blended with steady shaft speed
        const smooth = rawU * rawU * (3 - 2 * rawU)
        u = rawU * 0.35 + smooth * 0.65
      } else if (seg.kind === 'lift-enter' || seg.kind === 'lift-exit') {
        u = rawU * rawU * (3 - 2 * rawU)
      }
      return {
        x: seg.from.x + (seg.to.x - seg.from.x) * u,
        y: seg.from.y + (seg.to.y - seg.from.y) * u,
        kind: seg.kind,
        dx: seg.to.x - seg.from.x,
        dy: seg.to.y - seg.from.y,
        progress: rawU,
        liftCol: seg.liftCol,
        liftRoomId: seg.liftRoomId,
        fromFloor: seg.fromFloor,
        toFloor: seg.toFloor,
        shaftRoomIds: seg.shaftRoomIds,
      }
    }
    remaining -= seg.durationMs
  }
  return null
}

/** Legacy point-array helper retained for backwards compatibility. */
export function walkRoute(rooms: Room[], start: Room | undefined, destination: Room, feet: Point): Point[] {
  if (!start || start.id === destination.id) return [feet]
  const path = shortestRoomPath(rooms, start, destination) ?? [destination]
  const points = path.map((room) => ({
    x: (room.x + roomWidth(room) / 2) * TILE,
    y: floorFootY(room.y),
  }))
  return [feet, ...points]
}

export function alongRoute(points: Point[], end: Point, distance: number): Point | undefined {
  for (let i = 0; i < points.length; i++) {
    const from = points[i]!,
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
