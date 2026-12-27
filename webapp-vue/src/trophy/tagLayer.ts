/** The field on the trophy's upper face with the tag in it: one flat mesh and the canvas it shows. */
import {
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  Vector2,
} from 'three'
import { CELL } from './analysis'
import { FIELD, GROOVE, HALF_ANGLE, PEN, RING_CENTRE, WEB, type Point } from './field'
import { FRESH } from './model/textures'
import { FACE_Y } from './view'

/** 40 px per mm. */
const PX = 0.4
/** Over the face, in mm: enough not to flicker with it. */
const ABOVE = 0.05

const RIM = 25
const COLOURS = { tint: 'rgba(255,255,255,.16)', edge: 'rgba(255,255,255,.7)', rim: '#6b3f22' }
const NARROW_COLOUR = '#ef4444'

export interface Tag {
  strokes: readonly number[][]
  webs: readonly number[][]
  narrow: readonly Point[]
}

/** The field's outline in its own units: along the rim to the right, back along the bore. */
function outline(): Point[] {
  const arc = (radius: number, from: number, to: number): Point[] =>
    Array.from({ length: 33 }, (_, i) => {
      const a = (from + ((to - from) * i) / 32) * HALF_ANGLE
      return [radius * Math.sin(a), radius * Math.cos(a) - RING_CENTRE]
    })
  return [...arc(FIELD.outer, -1, 1), ...arc(FIELD.inner, 1, -1)]
}

export function createTagLayer() {
  const edge = outline()
  const top = Math.max(...edge.map(([, y]) => y))
  const bottom = Math.min(...edge.map(([, y]) => y))
  const right = Math.max(...edge.map(([x]) => x))
  const width = 2 * right
  const height = top - bottom

  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * PX)
  canvas.height = Math.ceil(height * PX)
  const pen = canvas.getContext('2d')!

  const geometry = new ShapeGeometry(new Shape(edge.map(([x, y]) => new Vector2(x / 100, y / 100))))
  const at = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < at.count; i++) {
    uv.setXY(i, (at.getX(i) * 100) / width + 0.5, (at.getY(i) * 100 - bottom) / height)
  }

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 16
  const material = new MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false })
  const mesh = new Mesh(geometry, material)
  // From the drawing's plane onto the face: its y points outward, which is −z.
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(0, FACE_Y + ABOVE, -RING_CENTRE / 100)

  function trace(line: readonly number[]): void {
    pen.beginPath()
    if (line.length === 2) {
      // A canvas draws no caps on a line without length: the dot is a disc.
      pen.arc(line[0]!, line[1]!, pen.lineWidth / 2, 0, 2 * Math.PI)
      pen.fillStyle = pen.strokeStyle
      pen.fill()
      return
    }

    pen.moveTo(line[0]!, line[1]!)
    for (let i = 2; i < line.length; i += 2) pen.lineTo(line[i]!, line[i + 1]!)
    pen.stroke()
  }

  function draw({ strokes, webs, narrow }: Tag): void {
    pen.setTransform(1, 0, 0, 1, 0, 0)
    pen.clearRect(0, 0, canvas.width, canvas.height)
    // Field units from here on, y up.
    pen.setTransform(PX, 0, 0, -PX, right * PX, top * PX)

    // All rims first: where strokes cross, none cuts through the other.
    pen.lineCap = pen.lineJoin = 'round'
    for (const [colour, wide] of [
      [COLOURS.rim, GROOVE],
      [FRESH, GROOVE - 2 * RIM],
    ] as const) {
      pen.strokeStyle = colour
      pen.lineWidth = wide
      strokes.forEach(trace)
    }

    pen.globalCompositeOperation = 'destination-out'
    pen.lineCap = 'butt'
    pen.lineWidth = WEB
    webs.forEach(trace)

    // Underneath from here on. The thin wall ends at the slot, which is wider than the stroke shown:
    // the marks grow by the difference, to meet it.
    pen.globalCompositeOperation = 'destination-over'
    pen.fillStyle = NARROW_COLOUR
    const mark = CELL + PEN - GROOVE
    for (const [x, y] of narrow) pen.fillRect(x - mark / 2, y - mark / 2, mark, mark)

    // The field itself.
    pen.beginPath()
    for (const [x, y] of edge) pen.lineTo(x, y)
    pen.closePath()
    pen.strokeStyle = COLOURS.edge
    pen.lineWidth = 40
    pen.stroke()
    pen.fillStyle = COLOURS.tint
    pen.fill()
    pen.globalCompositeOperation = 'source-over'

    texture.needsUpdate = true
  }

  return {
    mesh,
    draw,
    dispose() {
      geometry.dispose()
      material.dispose()
      texture.dispose()
    },
  }
}
