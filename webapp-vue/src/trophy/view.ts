/**
 * The camera over the trophy, always looking straight down, and the way from the screen to the field.
 * The model is in mm: the ring's axis is y, its upper face lies at y = FACE_Y, and outward from the
 * field is −z.
 */
import { RING_CENTRE, type Point } from './field'

export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface View {
  /** From the camera down to the face, in mm. */
  distance: number
  /** The distance the view started with: the field fills the screen. */
  start: number
  /** What lies in the middle of the screen, in field units. */
  target: Point
}

/** Vertical field of view in degrees. */
export const FOV = 28
export const FACE_Y = 18.05

/** Half the width and height in mm that the start shows; the field needs 19.85 and 12.1. */
const HALF_WIDTH = 21.5
const HALF_HEIGHT = 13

const CLOSEST = 0.35
const FARTHEST = 5
/** The trophy's radius, 1/100 mm: the view's middle stays over it, or it could get lost. */
const TROPHY = 5300

const SLOPE = Math.tan((FOV * Math.PI) / 360)

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/** The whole field in sight. */
export function startView(aspect: number): View {
  const start = startDistance(aspect)
  return { distance: start, start, target: [0, 0] }
}

function startDistance(aspect: number): number {
  return Math.max(HALF_WIDTH / aspect, HALF_HEIGHT) / SLOPE
}

/** The same view on a screen of another shape. */
export function resized(view: View, aspect: number): View {
  const start = startDistance(aspect)
  return { ...view, start, distance: (view.distance / view.start) * start }
}

/** By a drag in px on a screen [height] px high: the trophy goes along with the fingers. */
export function moved(view: View, dx: number, dy: number, height: number): View {
  const unit = (200 * view.distance * SLOPE) / height
  return { ...view, target: overTrophy(view.target[0] - dx * unit, view.target[1] + dy * unit) }
}

/** Below 1: closer. The point [at] stays where it is on the screen. */
export function zoomed(view: View, factor: number, at: Point | null): View {
  const distance = clamp(view.distance * factor, view.start * CLOSEST, view.start * FARTHEST)
  const ratio = distance / view.distance
  const [x, y] = at ?? view.target
  return {
    ...view,
    distance,
    target: overTrophy(x + (view.target[0] - x) * ratio, y + (view.target[1] - y) * ratio),
  }
}

function overTrophy(x: number, y: number): Point {
  const fromAxis = y + RING_CENTRE
  const back = Math.min(1, TROPHY / Math.hypot(x, fromAxis))
  return [x * back, fromAxis * back - RING_CENTRE]
}

/** Where the camera stands; it looks down, outward is up on the screen. */
export function cameraAt({ target: [x, y], distance }: View): Vec3 {
  return { x: x / 100, y: FACE_Y + distance, z: -(y + RING_CENTRE) / 100 }
}

/** Where a ray (mm, model space) meets the upper face, in field units; null if it never does. */
export function onFace(origin: Vec3, direction: Vec3): Point | null {
  const t = (FACE_Y - origin.y) / direction.y
  if (!Number.isFinite(t) || t < 0) return null

  return [(origin.x + t * direction.x) * 100, -(origin.z + t * direction.z) * 100 - RING_CENTRE]
}
