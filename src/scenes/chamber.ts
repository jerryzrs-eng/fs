import Phaser from 'phaser'
import type { Room } from '../core/types'
import { output } from '../systems/game'
import {
  TRAINING_ROOM_KINDS,
  isTrainingRoomKind,
  queryRoomWidth as roomWidth,
  roomSpec,
  type PresentationKind,
  type PresentationRoom,
} from '../ui/growth-view'

export const TILE = 120
export const FLOOR = 116
export const PAINT: Record<PresentationKind, number> = {
  entrance: 0xbebc9d,
  lift: 0xb3ccc3,
  power: 0xffcd6a,
  diner: 0xff9c76,
  water: 0x78e0df,
  quarters: 0xe3b0ce,
  strengthRoom: 0x8ec5ea,
  perceptionRoom: 0x86dfd2,
  agilityRoom: 0xf2a96b,
  intelligenceRoom: 0x99bde8,
  enduranceRoom: 0xa6d48a,
  charismaRoom: 0xe8a3ae,
  luckRoom: 0xf0cf72,
}

export const V03_POSE_ROWS = ['child', 'pair', 'preg', 'P', 'A', 'I', 'E', 'C', 'L'] as const

const FAMILY = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif'
export function lettering(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size: number,
  color: string,
  bold = true
) {
  return scene.add.text(x, y, text, {
    fontFamily: FAMILY,
    fontSize: size + 'px',
    fontStyle: bold ? 'bold' : 'normal',
    color,
    resolution: 2,
  })
}

export class Chamber {
  readonly root: Phaser.GameObjects.Container
  readonly interior: Phaser.GameObjects.Container
  readonly width: number
  readonly badge: Phaser.GameObjects.Container
  private readonly progress: Phaser.GameObjects.Rectangle
  private readonly shade: Phaser.GameObjects.Rectangle
  private readonly fire: Phaser.GameObjects.Container
  private flames: Phaser.GameObjects.Image[] = []
  private smoke: Phaser.GameObjects.Arc[] = []
  private paceLights: Phaser.GameObjects.Arc[] = []
  private liftOverlay?: Phaser.GameObjects.Container
  private liftLeftDoor?: Phaser.GameObjects.Rectangle
  private liftRightDoor?: Phaser.GameObjects.Rectangle
  private liftUpLight?: Phaser.GameObjects.Arc
  private liftDownLight?: Phaser.GameObjects.Arc
  private liftCallGlow?: Phaser.GameObjects.Arc
  private liftDoorOpen = 0
  private liftWantOpen = false
  private liftShaftActive = false
  private liftDirection: -1 | 0 | 1 = 0
  private readonly readyText: Phaser.GameObjects.Text
  private notice?: Phaser.GameObjects.Text
  private burning = false
  private trainingActive = false

  constructor(scene: Phaser.Scene, room: PresentationRoom) {
    const w = roomWidth(room) * TILE
    const spec = roomSpec(room.kind)
    this.width = w
    this.root = scene.add.container(room.x * TILE, room.y * FLOOR)
    this.interior = scene.add.container(this.root.x, this.root.y)
    for (let i = 0; i < room.size; i++) {
      const frame = room.size === 1 ? undefined : i === 0 ? 'left' : i === room.size - 1 ? 'right' : 'middle'
      this.interior.add(
        scene.add
          .image((i * w) / room.size, 0, room.kind, frame)
          .setOrigin(0)
          .setDisplaySize(w / room.size, FLOOR)
      )
    }
    this.shade = scene.add.rectangle(2, 2, w - 4, FLOOR - 4, 0x081b22, 0.62).setOrigin(0)
    this.interior.add(this.shade)
    const label = spec.name
    const plaque = scene.add.graphics()
    const text = lettering(scene, 18, 7, label, 11.5, '#fbf4dd')
    const plateWidth = Math.ceil(text.width) + 20
    plaque.fillStyle(0x122323, 0.9).fillRoundedRect(7, 5, plateWidth, 20, 4)
    plaque.fillStyle(PAINT[room.kind], 1).fillRoundedRect(11, 10, 2, 10, 1)
    this.interior.add([plaque, text])
    const production = spec.resource !== null
    const track = scene.add
      .rectangle(9, FLOOR - 6, w - 18, 2.5, 0x0d2021, 0.85)
      .setOrigin(0, 0.5)
      .setVisible(production)
    this.progress = scene.add
      .rectangle(9, FLOOR - 6, w - 18, 2.5, PAINT[room.kind], 1)
      .setOrigin(0, 0.5)
      .setVisible(production)
    this.interior.add(track)
    this.root.add(this.progress)
    if (room.level > 1 || room.size > 1) {
      const level = lettering(
        scene,
        plateWidth + 10,
        8,
        '· ' + room.size + ' 联  Lv.' + room.level,
        10,
        '#fff1cd'
      )
      level.setStroke('#122323', 3)
      this.interior.add(level)
    }

    if (room.kind === 'lift') {
      const overlay = scene.add.container(0, 0).setVisible(false)
      const cabBg = scene.add.rectangle(39, 39, 41, 42, 0x1d2e29, 1).setOrigin(0)
      const cabGlow = scene.add.rectangle(41, 42, 37, 37, 0xf3d894, 0.16).setOrigin(0)
      const cabLamp = scene.add.rectangle(44, 40, 31, 2.4, 0xffe8a3, 0.92).setOrigin(0)
      const railL = scene.add.rectangle(46, 43, 1.4, 35, 0x4b6159, 0.85).setOrigin(0)
      const railR = scene.add.rectangle(71, 43, 1.4, 35, 0x4b6159, 0.85).setOrigin(0)
      const sill = scene.add.rectangle(39, 79, 41, 2.2, 0xc7ad77, 0.92).setOrigin(0)
      const leftDoor = scene.add
        .rectangle(39, 39, 19.5, 42, 0xb2a17d, 1)
        .setOrigin(0, 0)
        .setStrokeStyle(1, 0x222e32)
      const rightDoor = scene.add
        .rectangle(80, 39, 19.5, 42, 0x9a9279, 1)
        .setOrigin(1, 0)
        .setStrokeStyle(1, 0x222e32)
      const upLight = scene.add.circle(52, 31.5, 2.2, 0xa8f5be, 0.95).setVisible(false)
      const downLight = scene.add.circle(65, 31.5, 2.2, 0xffd275, 0.95).setVisible(false)
      const callGlow = scene.add.circle(93, 53, 3.4, 0xffda7b, 0.55).setVisible(false)
      overlay.add([cabBg, cabGlow, cabLamp, railL, railR, sill, leftDoor, rightDoor, upLight, downLight, callGlow])
      this.root.add(overlay)
      this.liftOverlay = overlay
      this.liftLeftDoor = leftDoor
      this.liftRightDoor = rightDoor
      this.liftUpLight = upLight
      this.liftDownLight = downLight
      this.liftCallGlow = callGlow
    }

    if (isTrainingRoomKind(room.kind)) {
      for (let i = 0; i < room.size; i++) {
        const unitX = (i * w) / room.size
        const pulse = scene.add.circle(unitX + 122.5, 34.5, 2.4, 0x9ef0be, 0).setVisible(false)
        this.paceLights.push(pulse)
        this.root.add(pulse)
      }
    }

    this.badge = scene.add.container(w - 40, 17)
    const badgeInk = scene.add.graphics()
    badgeInk.fillStyle(0x172121, 0.85).fillRoundedRect(-28, -12, 56, 27, 7).fillTriangle(-4, 13, 4, 13, 0, 19)
    badgeInk
      .fillStyle(PAINT[room.kind], 1)
      .fillRoundedRect(-28, -15, 56, 26, 7)
      .fillTriangle(-4, 10, 4, 10, 0, 16)
    badgeInk.lineStyle(1, 0xfff6d9, 0.82).strokeRoundedRect(-27, -14, 54, 24, 6)
    badgeInk.fillStyle(0x22312e, 1)
    if (room.kind === 'power') {
      badgeInk.fillPoints(
        [
          { x: -15, y: -10 },
          { x: -21, y: 1 },
          { x: -15, y: 1 },
          { x: -18, y: 8 },
          { x: -9, y: -4 },
          { x: -15, y: -4 },
        ],
        true
      )
    } else if (room.kind === 'water') {
      badgeInk.fillTriangle(-16, -9, -22, 0, -10, 0).fillEllipse(-16, 0, 12, 9)
    } else {
      badgeInk.fillRoundedRect(-23, -2, 15, 7, 3).fillRect(-19, 5, 7, 2)
      badgeInk.lineStyle(1.5, 0x22312e).lineBetween(-19, -8, -19, -4).lineBetween(-15, -9, -15, -5)
    }
    const batchAmount = production ? output(room as Room) : 0
    this.readyText = lettering(scene, -5, -3, '+' + batchAmount, 13, '#24332d').setOrigin(0, 0.5)
    this.badge.add([badgeInk, this.readyText]).setVisible(false)
    this.root.add(this.badge)
    this.fire = scene.add.container()
    this.root.add(this.fire)
  }
  setLiftActivity(wantOpen: boolean, shaftActive: boolean, direction: -1 | 0 | 1) {
    this.liftWantOpen = wantOpen
    this.liftShaftActive = shaftActive
    this.liftDirection = direction
  }
  get liftSnapshot() {
    return {
      doorOpen: Number(this.liftDoorOpen.toFixed(2)),
      active: this.liftShaftActive || this.liftDoorOpen > 0.01,
      direction: this.liftDirection,
    }
  }
  status(room: PresentationRoom, powered: boolean, burning: boolean, trainingActive = false) {
    const spec = roomSpec(room.kind)
    this.progress.setScale(Math.min(1, Math.max(0, room.progress)), 1)
    const shaded = !powered
    const lightingChanged = this.shade.visible !== shaded
    this.shade.setVisible(shaded)
    this.burning = burning
    this.trainingActive = trainingActive && powered && !burning
    for (const light of this.paceLights) light.setVisible(this.trainingActive)
    this.fire.setVisible(burning)
    if (burning && !this.flames.length) {
      const count = Math.min(8, Math.ceil(this.width / 72))
      for (let i = 0; i < count; i++) {
        const x = (this.width * (i + 0.58)) / count
        const smoke = this.root.scene.add.circle(x, 50, 5, 0x5a605e, 0.47)
        const glow = this.root.scene.add.ellipse(x, 97, 60, 11, 0xff972f, 0.28)
        const flame = this.root.scene.add
          .image(x, 99, 'fire', '0')
          .setOrigin(0.5, 1)
          .setDisplaySize(31, 43 + (i % 3) * 5)
        this.fire.add([smoke, glow, flame])
        this.flames.push(flame)
        this.smoke.push(smoke)
      }
    }
    const notice = burning ? '火情' : !powered && room.progress < 1 ? '待供电' : ''
    if (notice && !this.notice) {
      this.notice = lettering(this.root.scene, this.width - 8, 7, notice, 11, '#ffddb1')
        .setOrigin(1, 0)
        .setPadding(5, 1)
        .setBackgroundColor('#643e31')
      this.root.add(this.notice)
    }
    this.notice?.setText(notice).setVisible(!!notice)
    this.badge.setVisible(!burning && room.progress >= 1 && !!spec.resource)
    if (this.badge.visible) this.readyText.setText('+' + output(room as Room))
    return lightingChanged
  }
  animate(t: number, dt = 16) {
    if (this.liftOverlay) {
      const target = this.liftWantOpen ? 1 : 0
      if (t === 0 && dt === 0) {
        this.liftDoorOpen = target
      } else if (this.liftDoorOpen !== target) {
        const step = Math.max(0.01, dt / 180)
        this.liftDoorOpen =
          this.liftDoorOpen < target
            ? Math.min(target, this.liftDoorOpen + step)
            : Math.max(target, this.liftDoorOpen - step)
      }
      const showLift = this.liftDoorOpen > 0.01 || this.liftShaftActive
      this.liftOverlay.setVisible(showLift)
      if (showLift) {
        const doorScale = Math.max(0.12, 1 - this.liftDoorOpen * 0.88)
        this.liftLeftDoor!.setScale(doorScale, 1)
        this.liftRightDoor!.setScale(doorScale, 1)
        const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t / 150))
        this.liftUpLight!.setVisible(this.liftDirection < 0).setAlpha(pulse)
        this.liftDownLight!.setVisible(this.liftDirection > 0).setAlpha(pulse)
        this.liftCallGlow!.setVisible(true).setAlpha(0.35 + 0.35 * pulse)
      }
    }
    if (this.badge.visible) this.badge.y = 17 + Math.sin(t / 380) * 1.6
    if (this.trainingActive) {
      const alpha = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t / 260))
      for (const light of this.paceLights) light.setAlpha(alpha)
    }
    if (!this.burning) return
    this.flames.forEach((flame, i) => {
      const frame = (Math.floor(t / 135) + i) % 3
      if (flame.frame.name !== String(frame)) flame.setFrame(String(frame))
      const rise = (t / 55 + i * 11) % 35
      this.smoke[i]
        .setPosition(flame.x + Math.sin(t / 580 + i) * 5, 63 - rise)
        .setAlpha(0.4 * (1 - rise / 35))
    })
  }
  dispose() {
    this.root.destroy()
    this.interior.destroy()
  }
}

export function prepareRoomFrames(scene: Phaser.Scene) {
  const fire = scene.textures.get('fire')
  const { width, height } = fire.getSourceImage()
  for (let i = 0; i < 3; i++) fire.add(String(i), 0, (i * width) / 3, 0, width / 3, height)
  for (const kind of ['power', 'diner', 'quarters', 'water', ...TRAINING_ROOM_KINDS]) {
    if (!scene.textures.exists(kind)) continue
    const tex = scene.textures.get(kind)
    const { width: w, height: h } = tex.getSourceImage()
    const trim = Math.round(w * 0.042)
    tex.add('left', 0, 0, 0, w - trim, h)
    tex.add('right', 0, trim, 0, w - trim, h)
    tex.add('middle', 0, trim, 0, w - 2 * trim, h)
  }
  for (let i = 0; i < 6; i++) {
    for (const key of ['person' + i, 'person' + i + '-train']) {
      if (!scene.textures.exists(key)) continue
      const tex = scene.textures.get(key)
      const image = tex.getSourceImage()
      const w = image.width / 3
      for (let pose = 0; pose < 3; pose++) tex.add(String(pose), 0, pose * w, 0, w, image.height)
    }
    const v03Key = 'person' + i + '-v03'
    if (scene.textures.exists(v03Key)) {
      const tex = scene.textures.get(v03Key)
      const image = tex.getSourceImage()
      const w = image.width / 3
      const h = image.height / V03_POSE_ROWS.length
      V03_POSE_ROWS.forEach((rowName, rowIdx) => {
        for (let pose = 0; pose < 3; pose++) {
          tex.add(`${rowName}:${pose}`, 0, pose * w, rowIdx * h, w, h)
        }
      })
    }
    const animKey = 'person' + i + '-anim'
    if (scene.textures.exists(animKey)) {
      const tex = scene.textures.get(animKey)
      const image = tex.getSourceImage()
      const w = image.width / 4
      const h = image.height / ANIM_SHEET_ROWS.length
      ANIM_SHEET_ROWS.forEach((rowName, rowIdx) => {
        for (let col = 0; col < 4; col++) {
          tex.add(`${rowName}:${col}`, 0, col * w, rowIdx * h, w, h)
        }
      })
    }
  }
}

export const ANIM_SHEET_ROWS = [
  'idle',
  'walk',
  'work',
  'pair',
  'train-S',
  'train-P',
  'train-A',
  'train-I',
  'train-E',
  'train-C',
  'train-L',
  'preg-idle',
  'preg-walk',
  'preg-work',
  'child-idle',
  'child-walk',
  'evade',
  'work-diner',
  'work-water',
  'guard',
  'firefight',
] as const

export type AnimClipName =
  | 'idle'
  | 'walk'
  | 'work'
  | 'work-diner'
  | 'work-water'
  | 'guard'
  | 'firefight'
  | 'pair'
  | 'train-S'
  | 'train-P'
  | 'train-A'
  | 'train-I'
  | 'train-E'
  | 'train-C'
  | 'train-L'
  | 'preg-idle'
  | 'preg-walk'
  | 'preg-work'
  | 'preg-evade'
  | 'child-idle'
  | 'child-walk'
  | 'child-evade'

const ANIM_SPECS: ReadonlyArray<{
  clip: AnimClipName
  row: (typeof ANIM_SHEET_ROWS)[number]
  cols: readonly number[]
  frameRate: number
}> = [
  { clip: 'idle', row: 'idle', cols: [0, 1, 0, 2, 0, 3, 1, 0], frameRate: 3.2 },
  { clip: 'walk', row: 'walk', cols: [0, 1, 2, 3], frameRate: 8.6 },
  { clip: 'work', row: 'work', cols: [0, 1, 2, 3, 1, 2], frameRate: 4.8 },
  { clip: 'work-diner', row: 'work-diner', cols: [0, 1, 2, 1, 3, 0], frameRate: 4.8 },
  { clip: 'work-water', row: 'work-water', cols: [0, 1, 0, 1, 2, 3], frameRate: 4.4 },
  { clip: 'guard', row: 'guard', cols: [0, 1, 0, 2, 3, 0], frameRate: 3.4 },
  { clip: 'firefight', row: 'firefight', cols: [0, 1, 2, 3, 1, 2], frameRate: 7.4 },
  { clip: 'pair', row: 'pair', cols: [0, 1, 2, 3], frameRate: 3.8 },
  { clip: 'train-S', row: 'train-S', cols: [0, 1, 2, 3, 2, 0], frameRate: 4.0 },
  { clip: 'train-P', row: 'train-P', cols: [0, 1, 2, 1, 3, 0], frameRate: 3.8 },
  { clip: 'train-A', row: 'train-A', cols: [0, 1, 2, 3], frameRate: 5.4 },
  { clip: 'train-I', row: 'train-I', cols: [0, 1, 2, 3, 1, 0], frameRate: 3.8 },
  { clip: 'train-E', row: 'train-E', cols: [0, 1, 2, 3], frameRate: 7.8 },
  { clip: 'train-C', row: 'train-C', cols: [0, 1, 2, 3], frameRate: 4.0 },
  { clip: 'train-L', row: 'train-L', cols: [0, 1, 2, 3], frameRate: 4.4 },
  { clip: 'preg-idle', row: 'preg-idle', cols: [0, 1, 0, 2, 0, 3], frameRate: 3.2 },
  { clip: 'preg-walk', row: 'preg-walk', cols: [0, 1, 2, 3], frameRate: 6.8 },
  { clip: 'preg-work', row: 'preg-work', cols: [0, 1, 2, 3], frameRate: 4.2 },
  { clip: 'preg-evade', row: 'evade', cols: [2, 3], frameRate: 3.0 },
  { clip: 'child-idle', row: 'child-idle', cols: [0, 1, 0, 2, 0, 3], frameRate: 4.0 },
  { clip: 'child-walk', row: 'child-walk', cols: [0, 1, 2, 3], frameRate: 9.0 },
  { clip: 'child-evade', row: 'evade', cols: [0, 1], frameRate: 3.2 },
]

export function registerResidentAnims(scene: Phaser.Scene) {
  for (let i = 0; i < 6; i++) {
    const textureKey = 'person' + i + '-anim'
    if (!scene.textures.exists(textureKey)) continue
    for (const spec of ANIM_SPECS) {
      const key = `person${i}:${spec.clip}`
      if (scene.anims.exists(key)) continue
      scene.anims.create({
        key,
        frames: spec.cols.map((col) => ({ key: textureKey, frame: `${spec.row}:${col}` })),
        frameRate: spec.frameRate,
        repeat: -1,
      })
    }
  }
}
