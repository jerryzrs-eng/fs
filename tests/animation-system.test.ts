import { describe, expect, it } from 'vitest'
import type { Room } from '../src/core/types'
import { ANIM_SHEET_ROWS, FLOOR, TILE } from '../src/scenes/chamber'
import {
  floorFootY,
  liftCenterX,
  planResidentRoute,
  sampleResidentRoute,
  updateRouteEndpoint,
} from '../src/scenes/walking'

function makeRoom(
  id: string,
  kind: Room['kind'],
  x: number,
  y: number,
  size = 1,
  level = 1
): Room {
  return { id, kind, x, y, size, level, progress: 0, heat: 0 }
}

const SHELTER_ROOMS: Room[] = [
  makeRoom('r4', 'power', -4, 0, 1),
  makeRoom('r1', 'entrance', -2, 0, 1),
  makeRoom('r2', 'lift', 0, 0, 1),
  makeRoom('r5', 'diner', 1, 0, 1),
  makeRoom('r3', 'lift', 0, 1, 1),
  makeRoom('r6', 'quarters', -4, 1, 2),
  makeRoom('r7', 'water', 1, 1, 1),
  makeRoom('r20', 'lift', 0, 2, 1),
  makeRoom('r21', 'strengthRoom', -2, 2, 1),
  makeRoom('r32', 'perceptionRoom', 1, 2, 2),
  makeRoom('r30', 'lift', 0, 3, 1),
  makeRoom('r33', 'agilityRoom', -4, 3, 2),
]

describe('v0.3.0 居民走廊步行与跨楼层电梯路径规划系统', () => {
  it('同一房间与同一楼层跨多房间移动：保持连续水平走廊步行且不触发电梯阶段', () => {
    const power = SHELTER_ROOMS[0]!
    const diner = SHELTER_ROOMS[3]!
    const start = { x: power.x * TILE + 66, y: floorFootY(0) }
    const end = { x: diner.x * TILE + 66, y: floorFootY(0) }

    const route = planResidentRoute(SHELTER_ROOMS, power, diner, start, end)
    expect(route).toHaveLength(1)
    expect(route[0]!.kind).toBe('walk')
    expect(route[0]!.from).toEqual(start)
    expect(route[0]!.to).toEqual(end)

    const mid = sampleResidentRoute(route, route[0]!.durationMs * 0.5)!
    expect(mid.kind).toBe('walk')
    expect(mid.dx).toBeGreaterThan(0)
    expect(mid.y).toBeCloseTo(floorFootY(0), 2)
    expect(mid.x).toBeGreaterThan(start.x)
    expect(mid.x).toBeLessThan(end.x)

    expect(sampleResidentRoute(route, route[0]!.durationMs + 5)).toBeNull()
  })

  it('跨楼层移动：依次生成走向电梯、进入轿厢、沿电梯井道垂直升降、走出轿厢与前往目标工位五阶段路径', () => {
    const power = SHELTER_ROOMS[0]! // (-4, 0)
    const agility = SHELTER_ROOMS.find((r) => r.id === 'r33')! // (-4, 3), 2-unit merged room
    const start = { x: power.x * TILE + 66, y: floorFootY(0) }
    const end = { x: agility.x * TILE + 58, y: floorFootY(3) }

    const route = planResidentRoute(SHELTER_ROOMS, power, agility, start, end)
    expect(route.map((s) => s.kind)).toEqual([
      'walk',
      'lift-enter',
      'lift-ride',
      'lift-exit',
      'walk',
    ])

    const expectedLiftX = liftCenterX(0) // 60
    expect(route[0]!.to).toEqual({ x: expectedLiftX, y: floorFootY(0) })
    expect(route[1]!.liftRoomId).toBe('r2')
    expect(route[2]!.fromFloor).toBe(0)
    expect(route[2]!.toFloor).toBe(3)
    expect(route[2]!.liftRoomId).toBe('r30')
    expect(route[2]!.shaftRoomIds).toEqual(['r2', 'r3', 'r20', 'r30'])
    expect(route[3]!.liftRoomId).toBe('r30')
    expect(route[4]!.from).toEqual({ x: expectedLiftX, y: floorFootY(3) })
    expect(route[4]!.to).toEqual(end)

    // 采样乘梯中段：严格位于电梯井道中心 x=60，垂直向下 dy>0
    const beforeRide = route[0]!.durationMs + route[1]!.durationMs
    const midRide = sampleResidentRoute(route, beforeRide + route[2]!.durationMs * 0.5)!
    expect(midRide.kind).toBe('lift-ride')
    expect(midRide.x).toBeCloseTo(expectedLiftX, 4)
    expect(midRide.dy).toBeGreaterThan(0)
    expect(midRide.y).toBeGreaterThan(floorFootY(0))
    expect(midRide.y).toBeLessThan(floorFootY(3))
  })

  it('支持双井道错层换乘（经过二联感知训练室走向右侧次级电梯井）', () => {
    const staggeredRooms: Room[] = [
      ...SHELTER_ROOMS,
      makeRoom('r40', 'lift', 5, 2, 1), // touches right side of r32 (x=1, size=2 -> x=1..5)
      makeRoom('r41', 'lift', 5, 3, 1),
      makeRoom('r42', 'luckRoom', 6, 3, 1),
    ]
    const power = staggeredRooms[0]!
    const luck = staggeredRooms.find((r) => r.id === 'r42')!
    const route = planResidentRoute(
      staggeredRooms,
      power,
      luck,
      { x: power.x * TILE + 66, y: floorFootY(0) },
      { x: luck.x * TILE + 58, y: floorFootY(3) }
    )

    expect(route.map((s) => s.kind)).toEqual([
      'walk', // Floor 0 -> Lift A (x=0)
      'lift-enter',
      'lift-ride', // Floor 0 -> Floor 2
      'lift-exit',
      'walk', // Floor 2 across r32 (size=2) -> Lift B (x=5)
      'lift-enter',
      'lift-ride', // Floor 2 -> Floor 3
      'lift-exit',
      'walk', // Floor 3 -> luckRoom (x=6)
    ])
    expect(route[2]!.liftCol).toBe(0)
    expect(route[6]!.liftCol).toBe(5)
  })

  it('乘梯途中重复指派：直接沿井道平滑转向或直达新目标楼层，绝不穿墙斜飞或卡在电梯中', () => {
    const midShaftPos = { x: liftCenterX(0), y: floorFootY(1) + 48 } // B02 与 B03 井道之间
    const diner = SHELTER_ROOMS.find((r) => r.id === 'r5')! // Floor 0
    const agility = SHELTER_ROOMS.find((r) => r.id === 'r33')! // Floor 3

    // 1) 途中改派回 0 层餐厅：沿 x=60 井道向上直返 r2 -> 出梯 -> 步行至餐厅
    const upRoute = planResidentRoute(
      SHELTER_ROOMS,
      undefined,
      diner,
      midShaftPos,
      { x: diner.x * TILE + 66, y: floorFootY(0) },
      0
    )
    expect(upRoute.map((s) => s.kind)).toEqual(['lift-ride', 'lift-exit', 'walk'])
    expect(upRoute[0]!.from.x).toBe(liftCenterX(0))
    expect(upRoute[0]!.to.x).toBe(liftCenterX(0))
    expect(upRoute[0]!.toFloor).toBe(0)

    // 2) 途中改派至 3 层敏捷训练室：沿 x=60 井道继续向下直达 r30 -> 出梯 -> 步行至训练室
    const downRoute = planResidentRoute(
      SHELTER_ROOMS,
      undefined,
      agility,
      midShaftPos,
      { x: agility.x * TILE + 58, y: floorFootY(3) },
      0
    )
    expect(downRoute.map((s) => s.kind)).toEqual(['lift-ride', 'lift-exit', 'walk'])
    expect(downRoute[0]!.toFloor).toBe(3)
  })

  it('途中同房工位微调（updateRouteEndpoint）平滑更新终点，且精灵表包含完整 21 组动作行', () => {
    const power = SHELTER_ROOMS[0]!
    const diner = SHELTER_ROOMS[3]!
    const route = planResidentRoute(
      SHELTER_ROOMS,
      power,
      diner,
      { x: power.x * TILE + 66, y: floorFootY(0) },
      { x: diner.x * TILE + 66, y: floorFootY(0) }
    )
    const shifted = { x: diner.x * TILE + 174, y: floorFootY(0) + 2 }
    updateRouteEndpoint(route, shifted, 0)
    expect(route[route.length - 1]!.to).toEqual(shifted)

    expect(ANIM_SHEET_ROWS).toContain('work-diner')
    expect(ANIM_SHEET_ROWS).toContain('work-water')
    expect(ANIM_SHEET_ROWS).toContain('guard')
    expect(ANIM_SHEET_ROWS).toContain('firefight')
    expect(ANIM_SHEET_ROWS).toHaveLength(21)
  })
})
