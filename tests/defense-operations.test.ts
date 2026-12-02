import { expect, it } from 'vitest'
import { RAID } from '../src/config/balance'
import { createGame, advance, perform, pairReason, trainingStatus, roomStatus } from '../src/systems/game'
import { startInfestation } from '../src/systems/combat'
import { ignite } from '../src/systems/incidents'
import { startRaid } from '../src/systems/raids'
import { raidCommit } from '../src/systems/raid-events'
import { decodeSave, encodeSave } from '../src/storage/codec'
import type { Kind } from '../src/core/types'

function occupied(kind: Kind) {
  const state = createGame(1700000000000)
  const gate = state.rooms.find(room => room.kind === 'entrance')!
  const room = state.rooms.find(room => room.kind === kind) ??
    state.rooms.find(room => room.kind === 'diner')!
  room.kind = kind
  room.progress = 0
  startRaid(state, 1)
  Object.assign(state.raid!, {
    phase: 'combat', roomId: room.id, gateHp: 0, remaining: RAID.roomSeconds,
    visited: [gate.id, room.id], moves: 2,
  })
  return { state, room }
}

it('stops production through offline rest and resumes after the group leaves', () => {
  const { state, room } = occupied('power')
  const before = structuredClone(state.raid)
  expect(roomStatus(state, room)).toBe('交战中')
  expect(perform(state, {type:'rush', roomId:room.id}).ok).toBe(false)
  advance(state, state.lastTick + 3 * 86400_000, true)
  expect(state.raid).toEqual(before)
  expect(state.raidRewards).toEqual([])
  expect(room.progress).toBe(0)
  state.resources.power = state.resources.water = 100
  for (const p of state.residents.filter(p => p.roomId === room.id))
    perform(state,{type:'assign',residentId:p.id,roomId:null})
  advance(state, state.lastTick + RAID.roomSeconds * 1000)
  expect(state.raid?.phase).toBe('moving')
  perform(state,{type:'assign', residentId:state.residents[0].id, roomId:room.id})
  advance(state,state.lastTick + 1000)
  expect(room.progress).toBeGreaterThan(0)
})

it('preserves simultaneous incidents in other rooms and refuses same-room conflicts', () => {
  const {state, room} = occupied('power')
  const diner = state.rooms.find(r => r.kind === 'diner')!
  const water = state.rooms.find(r => r.kind === 'water')!
  ignite(state, room)
  expect(startInfestation(state, room, 'shaleMite', 1).ok).toBe(false)
  ignite(state, diner)
  expect(startInfestation(state, water, 'shaleMite', 1).ok).toBe(true)
  advance(state,state.lastTick + 1000)
  expect(state.incidents.map(event => event.roomId)).toEqual([diner.id,water.id])
  expect(decodeSave(encodeSave(state))).toEqual(state)
})

it('pauses training and pairing while raiders are inside, permits withdrawal', () => {
  const {state, room} = occupied('strengthRoom')
  const worker = state.residents.find(p => p.roomId === room.id)!
  expect(trainingStatus(state,worker.id)?.status).toBe('raid')
  advance(state,state.lastTick + 1000)
  expect(worker.trainingSeconds).toBe(0)
  const {state: family, room: quarters} = occupied('quarters')
  const [mother, father] = family.residents
  mother.roomId = father.roomId = quarters.id
  family.pairs = [{motherId:mother.id, fatherId:father.id, elapsedSeconds:8}]
  advance(family,family.lastTick + 1000)
  expect(family.pairs[0].elapsedSeconds).toBe(8)
  family.pairs = []
  expect(pairReason(family,mother.id,father.id)).toBe('raid')
  expect(perform(family,{type:'assign',residentId:mother.id,roomId:null}).ok).toBe(true)
})

it('emits only observable raid changes and carries combat HP and casualty IDs', () => {
  const {state, room} = occupied('power')
  const defender = state.residents.find(p => p.roomId === room.id)!
  const before = structuredClone(state)
  expect(raidCommit(before,state)).toBeNull()
  defender.hp = 0
  state.raid!.deadIds.push(defender.id)
  state.raid!.enemies[0].hp--
  const delta = raidCommit(before,state)!
  expect(delta.residentHits).toEqual([{id:defender.id,hp:0}])
  expect(delta.enemyHits).toEqual(state.raid!.enemies.map(({id,hp}) => ({id,hp})))
  expect(delta.deadIds).toEqual([defender.id])
})
