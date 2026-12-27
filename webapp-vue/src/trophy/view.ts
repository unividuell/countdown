/**
 * The camera over the trophy, as an orbit, and the way from the screen to the field. The model is in
 * mm: the ring's axis is y, its upper face lies at y = FACE_Y, and outward from the field is −z.
 */
import { FIELD, HALF_ANGLE, RING_CENTRE, type Point } from './field'

export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface View {
  /** Around the vertical, in radians. */
  yaw: number
  /** From straight down (0) towards the side. */
  tilt: number
  /** From the camera to the orbit's centre, in mm. */
  distance: number
  /** The distance the view started with: the field fills the screen. */
  start: number
  /** The orbit's centre on the field; off its middle only when zoomed in. */
  target: Point
}

/** Vertical field of view in degrees. */
export const FOV = 28
export const FACE_Y = 18.05

/** Half the width and height in mm that the start shows; the field needs 19.85 and 12.1. */
const HALF_WIDTH = 21.5
const HALF_HEIGHT = 13

/** How far the field reaches from its middle, 1/100 mm: its corners at the rim and at the bore. */
const REACH = {
  x: FIELD.outer * Math.sin(HALF_ANGLE),
  bore: RING_CENTRE - FIELD.inner * Math.cos(HALF_ANGLE),
  rim: FIELD.outer - RING_CENTRE,
}

const TURN = 0.009
const MAX_TILT = (80 * Math.PI) / 180
const CLOSEST = 0.35
const FARTHEST = 5
/** From this multiple of the start distance on the ring's axis is the orbit's centre. */
const WHOLE_TROPHY = 2.5

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/** Straight down, with the whole field in sight. */
export function startView(aspect: number): View {
  const start = startDistance(aspect)
  return { yaw: 0, tilt: 0, distance: start, start, target: [0, 0] }
}

function startDistance(aspect: number): number {
  return Math.max(HALF_WIDTH / aspect, HALF_HEIGHT) / Math.tan((FOV * Math.PI) / 360)
}

/** The same view on a screen of another shape. */
export function resized(view: View, aspect: number): View {
  const start = startDistance(aspect)
  return { ...view, start, distance: (view.distance / view.start) * start }
}

/** By a drag in px. */
export function moved(view: View, dx: number, dy: number): View {
  return {
    ...view,
    yaw: view.yaw - dx * TURN,
    tilt: clamp(view.tilt - dy * TURN, 0, MAX_TILT),
  }
}

/** Below 1: closer. The point [at] stays where it is on the screen, as far as the field allows. */
export function zoomed(view: View, factor: number, at: Point | null): View {
  const distance = clamp(view.distance * factor, view.start * CLOSEST, view.start * FARTHEST)
  const ratio = distance / view.distance
  const [x, y] = at ?? view.target

  // The closer, the further off the middle: at the start distance there is only the middle.
  const room = Math.max(0, 1 - distance / view.start)
  const target: Point = [
    clamp(x + (view.target[0] - x) * ratio, -REACH.x * room, REACH.x * room),
    clamp(y + (view.target[1] - y) * ratio, -REACH.bore * room, REACH.rim * room),
  ]
  return { ...view, distance, target }
}

/** Where the camera stands, what it looks at and what is up; straight down, up is outward. */
export function pose(view: View): { position: Vec3; target: Vec3; up: Vec3 } {
  // Far out the orbit's centre glides from the field to the middle of the trophy.
  const near = 1 - clamp((view.distance / view.start - 1) / (WHOLE_TROPHY - 1), 0, 1)
  const target = {
    x: (view.target[0] / 100) * near,
    y: FACE_Y * near,
    z: -((view.target[1] + RING_CENTRE) / 100) * near,
  }

  const [sin, cos] = [Math.sin(view.tilt), Math.cos(view.tilt)]
  const [side, front] = [Math.sin(view.yaw), Math.cos(view.yaw)]
  return {
    target,
    position: {
      x: target.x + view.distance * sin * side,
      y: target.y + view.distance * cos,
      z: target.z + view.distance * sin * front,
    },
    up: { x: -cos * side, y: sin, z: -cos * front },
  }
}

/** Where a ray (mm, model space) meets the upper face, in field units; null if it never does. */
export function onFace(origin: Vec3, direction: Vec3): Point | null {
  const t = (FACE_Y - origin.y) / direction.y
  if (!Number.isFinite(t) || t < 0) return null

  return [(origin.x + t * direction.x) * 100, -(origin.z + t * direction.z) * 100 - RING_CENTRE]
}
