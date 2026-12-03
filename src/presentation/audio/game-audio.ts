import { budget } from '../budget'
import type { Action, Kind, State } from '../../core/types'
import type { CombatHit } from '../../systems/combat'
import { roomWidth } from '../../systems/layout'
import { unpoweredRooms } from '../../systems/metrics'
import { featureEnabled } from '../mode'
import { registerResources } from '../resources'
import { AudioManager, type Catalog } from './manager'
import catalog from './catalog.json'
import { committedSounds, type Sound } from './events'
import { labels, preferences, isChannel, saveAudioPreferences } from './preferences'

const maxDecodedBytes = budget.audioBytes
const maxVoices = budget.audioVoices
const ambient: Partial<Record<Kind, Sound>> = {
  entrance: 'ambient.shelter', lift: 'ambient.lift', power: 'ambient.power', water: 'ambient.water',
  diner: 'ambient.kitchen', medbay: 'ambient.medical', storageRoom: 'ambient.machine',
}
interface Emitter { id: string; cue: Sound; x: number; y: number }
class GameAudio {
  private state?: State
  private manager?: AudioManager
  private bounds?: { left: number; top: number; right: number; bottom: number }
  private emitters: Emitter[] = []
  private pendingLoops = new Map<string, Sound>()
  private retryAfter = new Map<string, number>()
  private owners = new Set<string>()
  private failedLoops = new Map<string, { sound: Sound; attempts: number }>()
  private loopEpoch = 0
  private retryTimer?: ReturnType<typeof setTimeout>
  private resetLoops() {
    this.loopEpoch++
    this.failedLoops.clear()
    clearTimeout(this.retryTimer)
    this.retryTimer = undefined
    this.owners.clear()
    this.pendingLoops.clear()
    this.retryAfter.clear()
  }

  start(state: State) {
    this.state = state
    this.configure()
    document.addEventListener('pointerup', this.gesture, true)
    document.addEventListener('keydown', this.gesture, true)
    // Keyboard activation and assistive technologies may dispatch a trusted click alone.
    document.addEventListener('click', e => {
      if (!e.isTrusted) return
      this.gesture(e)
      if (e.target instanceof Element && e.target.closest('button:enabled')) void this.manager?.play('ui.click')
    }, true)
    document.addEventListener('input', e => {
      if (!(e.target instanceof HTMLInputElement)) return
      const channel = e.target.dataset.audioChannel
      if (isChannel(channel)) {
        preferences[channel] = e.target.valueAsNumber / 100
        this.manager?.volume(channel, preferences[channel])
      } else if (e.target.hasAttribute('data-audio-mute')) {
        preferences.muted = e.target.checked
        this.configure(e.isTrusted)
      } else return
      saveAudioPreferences()
    })
    registerResources('audio', () => this.stats())
  }

  stats() {
    return {
      maxDecodedBytes, maxVoices, maxLoads: 4,
      state: 'off', decodedBytes: 0, reservedBytes: 0, buffers: 0, voices: 0, nodes: 0,
      initMs: 0, decodeMs: 0, decodes: 0, loading: 0, pending: 0, played: 0, failed: 0,
      ...(this.manager?.stats() ?? {}),
    }
  }

  private configure(fromInteraction = false) {
    const enabled = featureEnabled('audio') && !preferences.muted
    if (!enabled && this.manager) {
      const old = this.manager
      this.manager = undefined
      this.resetLoops()
      this.emitters = []
      void old.dispose().catch(() => {})
    } else if (enabled && !this.manager) {
      this.manager = new AudioManager(catalog as Catalog, new URL('assets/audio/', document.baseURI), maxVoices, maxDecodedBytes)
      for (const bus of Object.keys(labels)) if (isChannel(bus)) this.manager.volume(bus, preferences[bus])
      this.manager.onReady = () => { this.failedLoops.clear(); this.loops() }
      this.indexRooms()
      if (fromInteraction && navigator.userActivation?.isActive) void this.unlock()
    }
  }

  private gesture = (event: Event) => {
    if (event.isTrusted && this.manager && !this.manager.running) void this.unlock()
  }
  private async unlock() {
    const mixer = this.manager
    if (await mixer?.unlock() && this.manager === mixer) this.loops()
  }

  // The boot, import, restart and wake paths seed a new cursor. They emit no transients.
  rebase(state: State, replaceWorld = true) {
    this.state = state
    if (replaceWorld) {
      this.resetLoops()
      this.manager?.stopAll()
      this.manager?.release()
    }
    this.indexRooms()
    this.loops()
  }
  capture(): CombatHit[] | undefined {
    return this.manager?.running && !document.hidden ? [] : undefined
  }
  commit(next: State, hits: readonly CombatHit[] = [], action?: Action) {
    const previous = this.state
    if (next === previous) return
    this.state = next
    const mixer = this.manager
    if (!mixer) return
    this.indexRooms()
    if (!previous || !mixer.running || document.hidden) return
    this.loops()
    for (const { sound, roomId } of committedSounds(previous, next, hits, action)) {
      const room = roomId ? next.rooms.find(r => r.id === roomId) : undefined
      void mixer.play(sound, { x: room ? room.x + roomWidth(room) / 2 : undefined })
    }
  }

  view(left: number, top: number, right: number, bottom: number) {
    const b = this.bounds
    if (b && b.left === left && b.right === right && b.top === top && b.bottom === bottom) return
    this.bounds = { left, top, right, bottom }
    this.manager?.view((left + right) / 2, right - left)
    this.loops()
  }

  private indexRooms() {
    if (!this.manager || !this.state) return
    const unavailable = unpoweredRooms(this.state)
    for (const i of this.state.incidents) unavailable.add(i.roomId)
    if (this.state.raid?.phase === 'combat') unavailable.add(this.state.raid.roomId)
    this.emitters = this.state.rooms.flatMap(room => {
      const cue = ambient[room.kind]
      return cue && !unavailable.has(room.id)
        ? [{ id: 'room/' + room.id, cue, x: room.x + roomWidth(room) / 2, y: room.y + .5 }]
        : []
    })
  }

  private ensureLoop(owner: string, sound: Sound, x?: number) {
    const mixer = this.manager!
    if (mixer.playing(owner, sound)) {
      if (this.pendingLoops.has(owner)) {
        mixer.cancelPending(owner)
        this.pendingLoops.delete(owner)
      }
      return
    }
    if (this.pendingLoops.get(owner) === sound) return
    const failure = this.failedLoops.get(owner)
    if (failure?.sound === sound && failure.attempts >= 3) return
    if (performance.now() < (this.retryAfter.get(owner) ?? 0)) return
    const epoch = this.loopEpoch
    this.pendingLoops.set(owner, sound)
    void mixer.play(sound, { owner, x }).then(played => {
      if (epoch !== this.loopEpoch || mixer !== this.manager || this.pendingLoops.get(owner) !== sound) return
      this.pendingLoops.delete(owner)
      if (played) {
        this.failedLoops.delete(owner)
        return
      }
      if (!mixer.running) return
      this.failedLoops.set(owner, { sound, attempts: (failure?.sound === sound ? failure.attempts : 0) + 1 })
      this.retryAfter.set(owner, performance.now() + 1500)
      // A cancelled decoder may still own this URL through the first resume.
      // A single audio timer can recover even when the model clock is stopped.
      if (!this.retryTimer && mixer.running) this.retryTimer = setTimeout(() => {
        this.retryTimer = undefined
        this.retryAfter.clear()
        this.loops()
      }, 1600)
    })
  }

  private loops() {
    if (!this.manager?.running || !this.state || document.hidden) return
    const activeRaid = this.state.raid && this.state.raid.phase !== 'resolved'
    const battle = activeRaid || this.state.incidents.some(i => i.type === 'infestation')
    this.ensureLoop('music', battle ? 'music.combat' : 'music.daily')
    const b = this.bounds
    if (!b) return
    const mid = (b.left + b.right) / 2, level = (b.top + b.bottom) / 2
    const distance = (r: Emitter) => Math.abs(r.x - mid) + 2 * Math.abs(r.y - level)
    const near = this.emitters.filter(r => r.x >= b.left && r.x <= b.right && r.y >= b.top && r.y <= b.bottom)
      .sort((a, c) => distance(a) - distance(c)).slice(0, 2)
    const wanted = new Set(near.map(r => r.id))
    for (const id of this.owners) if (!wanted.has(id)) {
      this.manager.stop(id)
      this.pendingLoops.delete(id)
      this.retryAfter.delete(id)
      this.failedLoops.delete(id)
    }
    this.owners = wanted
    for (const r of near) this.ensureLoop(r.id, r.cue, r.x)
  }
}
export const gameAudio = new GameAudio()
