# Milling stencil for a tag: a thin plate on the trophy's upper face, held by a short open spring ring.
#   section:  ______________ plate, 1.5 mm, every stroke is a slot (it lies on the print bed)
#            |  ___________|
#            | |     spring ring, 15 mm into the bore, no catches: it clamps at any angle
# usage: tag.py <tag.json> <shift in mm> <out.stl>   (needs manifold3d, trimesh, numpy)
#   tag.json  the drawing as the app stores it: 1/100 mm, origin 41.9 mm from the axis, y outward
#   shift     moves the tag outward (> 0) or towards the bore (< 0), past what is engraved already
import json, math, sys
import numpy as np, trimesh
from manifold3d import CrossSection, JoinType, Manifold, OpType

BORE, RIM = 62.9 / 2, 53.0
FREE = 64.2 / 2                      # relaxed radius of the ring, as in clip.py
BAND, LIP, DEEP, FT, END = 2.2, 3.0, 15.0, 1.5, 112
CENTRE, HALF, BESIDE = 41.9, 17.5, 4.0  # the field: distance from the axis, half width there; the plate reaches further
ANGLE = math.atan2(HALF, CENTRE)       # the field's sides point at the axis
PEN, WEB, THIN, TIP = 2.5, 1.8, 1.0, 1.5
CRUMB = 2.0                          # mm²: smaller islands get no webs and fall out

def stroke(p, w=PEN):
    disc = [CrossSection.circle(w / 2, 48).translate(tuple(q)) for q in p]
    return CrossSection.batch_boolean([CrossSection.batch_hull([a, b]) for a, b in zip(disc, disc[1:])] or disc, OpType.Add)

def bar(a, b, w=WEB):
    n = np.array([a[1] - b[1], b[0] - a[0]]) / math.dist(a, b) * w / 2
    return CrossSection([np.array([a - n, b - n, b + n, a + n])])

# All outlines below are seen from the print's top, i.e. from under the seated plate: outward is −y.
def slots(tag, shift):
    points = lambda line: np.array(line, float).reshape(-1, 2) / 100
    cs = CrossSection.batch_boolean([stroke(points(s)) for s in tag['strokes']], OpType.Add)
    for w in tag['webs']: cs -= bar(*points(w))
    return cs.translate((0, CENTRE + shift)).mirror((0, 1))

def plate():
    ring = CrossSection.circle(RIM, 720) - CrossSection.circle(BORE - BAND, 720)
    top = BESIDE / math.sin(ANGLE); far = 2 * RIM; w = (far + top) * math.tan(ANGLE)
    return ring ^ CrossSection([np.array([(0, top), (-w, -far), (w, -far)])])

def stencil(cut):
    o = FREE; i = o - BAND
    prof = [(i, 0), (o + LIP, 0), (o + LIP, FT), (o, FT), (o, FT + DEEP), (i, FT + DEEP)]
    ring = Manifold.revolve(CrossSection([np.array(prof, float)]), 720, 2 * END).rotate((0, 0, -END - 90))
    # Relaxed, it is wider than the bore. It touches where the tag is: there the slots must sit right.
    ring = ring.translate((0, FREE - BORE, 0))
    whole = ring + Manifold.extrude(plate(), FT)
    return whole - Manifold.extrude(cut, FT + 4).translate((0, 0, -2))

def narrow(gone):
    # Walls a disc of THIN does not fit into, without the tips of sharp corners (as analysis.ts in the app).
    wall = plate() - gone
    wide = wall.offset(-THIN / 2, JoinType.Round, 2, 32).offset(THIN / 2 + .02, JoinType.Round, 2, 32)
    for c in (wall - wide).decompose():
        joints = c.offset(.05, JoinType.Round, 2, 32) ^ wide
        far = c - joints.offset(TIP, JoinType.Round, 2, 32)
        if c.area() > .05 and (len(joints.decompose()) != 1 or far.area() > .01): yield c

def even_odd(p, polys):
    n = 0
    for q in polys:
        x, y = q[:, 0], q[:, 1]; X, Y = np.roll(x, -1), np.roll(y, -1)
        with np.errstate(divide='ignore', invalid='ignore'):
            n += (((y > p[1]) != (Y > p[1])) & (p[0] < (X - x) * (p[1] - y) / (Y - y) + x)).sum()
    return n % 2 == 1

def wrong_rays(mesh, cut, crumbs):
    # Straight through the plate: material exactly where no slot is.
    a, b, c = (mesh.triangles[:, k, :2] for k in range(3))
    side = lambda p, q, r: (q[:, 0] - p[:, 0]) * (r[1] - p[:, 1]) - (q[:, 1] - p[:, 1]) * (r[0] - p[:, 0])
    polys = [np.array(p) for p in cut.to_polygons()]; holes = [np.array(p) for p in crumbs.to_polygons()]
    rng = np.random.default_rng(1); tried = wrong = 0
    while tried < 600:
        a0, r0 = rng.uniform(-ANGLE, ANGLE), rng.uniform(BORE - BAND + .1, RIM - .1)
        p = np.array([r0 * math.sin(a0), -r0 * math.cos(a0)])
        tried += 1
        s = [side(a, b, p), side(b, c, p), side(c, a, p)]
        hit = (np.all([k > 0 for k in s], 0) | np.all([k < 0 for k in s], 0)).any()
        wrong += hit == (even_odd(p, polys) or even_odd(p, holes))
    return wrong

if __name__ == '__main__':
    if len(sys.argv) != 4: sys.exit('usage: tag.py <tag.json> <shift in mm> <out.stl>')
    tag, shift, out = json.load(open(sys.argv[1])), float(sys.argv[2]), sys.argv[3]
    if tag['version'] != 1: sys.exit(f"unknown drawing version {tag['version']}")

    cut = slots(tag, shift)
    r = [math.hypot(*p) for q in cut.to_polygons() for p in q]
    # The nearest point to the axis may lie on an edge, not at a corner.
    if not (cut ^ CrossSection.circle(BORE, 1440)).is_empty() or max(r) > RIM:
        sys.exit(f'the tag leaves the face (r {min(r):.1f} to {max(r):.1f}, allowed {BORE} to {RIM}): choose another shift')

    parts = sorted(stencil(cut).decompose(), key=lambda p: -p.volume())
    part, loose = parts[0], parts[1:]
    crumbs = CrossSection.batch_boolean([p.project() for p in loose], OpType.Add) if loose else CrossSection()
    g = part.to_mesh()
    mesh = trimesh.Trimesh(np.asarray(g.vert_properties)[:, :3], np.asarray(g.tri_verts), process=True)
    wrong = wrong_rays(mesh, cut, crumbs)

    checks = {
        'watertight': mesh.is_watertight,
        'one part': all(p.volume() < CRUMB * FT * 1.1 for p in loose),
        f'slots open, walls closed ({wrong} of 600 rays wrong)': wrong == 0,
    }
    for name, ok in checks.items(): print('ok  ' if ok else 'FAIL', name)
    for c in narrow(cut + crumbs):
        x0, y0, x1, y1 = c.bounds()
        print(f'warning: wall under {THIN:.0f} mm at x {(x0 + x1) / 2:.1f}, y {-(y0 + y1) / 2 - CENTRE - shift:.1f} in the drawing: {x1 - x0:.1f} x {y1 - y0:.1f} mm')
    if not all(checks.values()): sys.exit(1)

    mesh.export(out)
    print(f"{out}: size {' x '.join(f'{v:.1f}' for v in mesh.extents)} mm, {part.volume() / 1000:.1f} cm3, crumbs dropped: {len(loose)}")
