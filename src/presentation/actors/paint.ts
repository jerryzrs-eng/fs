import plates from './plates.json'
import { clips } from './poses'
import { heldWeapon, type EquipmentLook } from './appearance'

const rectangles: Record<string, number[]> = plates
type Point = readonly [number, number]
const radians = (degrees: number) => degrees * Math.PI / 180
const stillFeet: readonly Point[] = [[10, 49], [20, 49]]
const braceFeet: readonly Point[] = [[7, 49], [22, 49]]
const strideFeet: readonly (readonly Point[])[] = [
  [[4, 49], [24, 49]], [[10, 46], [17, 45]], [[23, 49], [5, 49]], [[15, 45], [12, 46]],
]

/** The caller places (0,0) at the resident's existing world-space foot. */
export function drawPose(ctx: CanvasRenderingContext2D, atlas: HTMLCanvasElement, density: number,
  look: EquipmentLook, action: string, k: number) {
  const clip = clips[action]
  const [hx, hy, angle, lean, lift, tilt] = clip.poses[k]
  const wrist: Point = [hx, hy]
  const skin = look.skin
  const weapon = heldWeapon(look.weapon)
  const tool = !['carry','ready','strike','stow','empty','fist'].includes(clip.mode)
  const held = tool ? 'tool-' + clip.mode : ['carry','ready','strike'].includes(clip.mode) ? weapon?.plate : null
  const grip: Point = tool ? [10, 17] : [22, 23]
  const propScale = tool ? .64 : .46
  const support = tool
    ? ['barbell','extinguisher','valve'].includes(clip.mode) ? [18, 12] : null
    : weapon?.support

  function part(key: string, x: number, y: number, w?: number, h?: number) {
    const [sx, sy, sw, sh] = rectangles[key]
    ctx.drawImage(atlas, sx*density, sy*density, sw*density, sh*density, x, y, w ?? sw, h ?? sh)
  }
  function rotate(x: number, y: number, degrees: number): Point {
    const a = radians(degrees)
    return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]
  }
  function bodyPoint(x: number, y: number): Point {
    const [dx, dy] = rotate(x - 16, y - 37, lean)
    return [16 + dx, 37 + dy + lift]
  }
  function segment(key: string, a: Point, b: Point, width: number) {
    const dx = b[0] - a[0], dy = b[1] - a[1]
    ctx.save()
    ctx.translate(...a)
    ctx.rotate(Math.atan2(dy, dx))
    part(key, -1.2, -width / 2, Math.hypot(dx, dy) + 2.4, width)
    ctx.restore()
  }
  function limb(a: Point, b: Point, bend: number, upper: string, lower: string, width: number) {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.max(.01, Math.hypot(dx, dy))
    const elbow: Point = [(a[0]+b[0])/2 - dy/len*bend, (a[1]+b[1])/2 + dx/len*bend]
    segment(upper, a, elbow, width)
    segment(lower, elbow, b, width * .86)
  }
  ctx.save()
  if (action === 'death') {
    ctx.translate([0,-1,-7,-15][k], [0,-3,-9,-13][k])
    ctx.rotate(radians([0,18,55,83][k]))
  }
  ctx.translate(-16, -54)
  let feet = stillFeet
  if (clip.feet === 'brace' || clip.feet === 'fall') feet = braceFeet
  if (clip.feet === 'stride' || clip.feet === 'vault') feet = strideFeet[k]
  if (clip.feet === 'vault' && k === 2) feet = [[9,40], [23,43]]
  feet.forEach((foot, i) => {
    limb(bodyPoint(12+i*6, 36), foot, -1.5, 'leg0', 'leg0', 7)
    part('boot0', foot[0]-3.7, foot[1]-4.3, 9.2, 6.9)
  })
  // Holster the issued weapon behind the body when both hands are working.
  if (weapon && (tool || !held) && action !== 'death') {
    ctx.save()
    const hip = bodyPoint(10, 34)
    ctx.translate(...hip)
    ctx.rotate(radians(85))
    part(weapon.plate, -9, -9, 25, 14)
    ctx.restore()
  }
  let far: Point = clip.mode === 'fist' ? [22,27] : bodyPoint(23,34)
  if (held && support) {
    const [dx, dy] = rotate((support[0]-grip[0])*propScale, (support[1]-grip[1])*propScale, angle)
    far = [hx + dx, hy + dy]
  }
  const hand = look.outfit === 'workGloves' ? 'gloves' : 'hand' + skin
  limb(bodyPoint(20, 25), far, -1.5, 'sleeve'+skin, 'arm'+skin, 5.9)
  part(hand, far[0]-2.4, far[1]-2.5, 5, 5)
  ctx.save()
  ctx.translate(16, 37 + lift)
  ctx.rotate(radians(lean))
  ctx.translate(-16, -37)
  part('torso'+skin, 0, 18)
  if (look.outfit === 'surveyCoat' || look.outfit === 'valleyMantle') {
    part(look.outfit === 'surveyCoat' ? 'coat-surveyor' : 'coat-night', 8, 22, 16.64, 21.76)
  }
  ctx.translate(16,21)
  ctx.rotate(radians(tilt - lean * .6))
  ctx.translate(-16,-21)
  if (rectangles['back'+skin]) part('back'+skin, 0, 0)
  part('face'+skin+'-'+skin, 0, 0)
  part('hair'+skin, 0, 0)
  ctx.restore()
  limb(bodyPoint(10,25), wrist, 2.4, 'sleeve'+skin, 'arm'+skin, 6.4)
  if (held) {
    ctx.save()
    ctx.translate(hx, hy)
    ctx.rotate(radians(angle))
    ctx.scale(propScale, propScale)
    part(held, -grip[0], -grip[1] - (clip.mode === 'token' && k === 2 ? 12 : 0))
    if (action === 'fire' && (k === 1 || k === 2)) part('spray', 14,-19,22,12)
    ctx.restore()
    if (support) part(hand, far[0]-2.3, far[1]-2.3, 4.8, 4.8)
  }
  part(hand, hx-2.8, hy-2.8, 5.7, 5.7)
  ctx.restore()
}
