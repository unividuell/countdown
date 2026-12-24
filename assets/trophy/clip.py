# Printable milling guide: an open spring ring (like a circlip) that sits in the bore without glue.
#   section:   ____ flange, rests on the face (and on the print bed)
#             |  __|
#             | |     thick band
#              ||     1 mm guide wall with the slots
#             | |     thick band
#             |  >    catch, only at both ends, snaps below the lower face
# usage: clip.py <slot width> <out dir>   (run in this directory; needs manifold3d, trimesh, numpy)
import sys, math
import numpy as np, trimesh
from manifold3d import Manifold, CrossSection, OpType

SLOT, OUT = float(sys.argv[1]), sys.argv[2]
BORE, H = 62.9, 36.1
FREE = 64.2 / 2                      # relaxed radius: larger than the bore, so it springs against the wall (also at 63.9, the earlier reading)
WALL, BAND, FLANGE, FT = 1.0, 2.2, 8.0, 2.5
END = 128                            # half opening angle of the C in degrees; the lettering ends at 116
WEB = 1.8                            # bridges holding the inside of each e

src = open('template.py').read().split('def marks')[0]
sys.argv = ['', 'lettering-path.txt']; b = {}; exec(src, b)
paths, dots = b['paths'], b['dots']  # the centre lines of the paper template

def body(R, end, catch=True):
    Z = lambda y: H / 2 + FT - y     # printed upside down: the flange lies on the bed, letters hang head first
    i, o, zt = R - BAND, R + FLANGE, FT + H
    prof = [(i, 0), (o, 0), (o, FT), (R, FT), (R, zt), (i, zt), (i, Z(-12.5)), (R - WALL, Z(-12.5) - BAND + WALL), (R - WALL, Z(12.5) + BAND - WALL), (i, Z(12.5))]
    def turn(p, a, b):               # sector from a to b degrees, 0 = middle of the lettering
        return Manifold.revolve(CrossSection([p]), 720, b - a).rotate((0, 0, a - 90))
    m = turn(prof, -end, end)
    if catch:
        c = [(i, zt - 1), (R - .01, zt - 1), (R - .01, zt - .3), (R + 1.2, zt + .9), (R, zt + 2.4), (i, zt + 2.4)]
        m += turn(c, end - 7, end) + turn(c, -end, 7 - end)
        for s in (-1, 1):            # holes for circlip or needle-nose pliers
            a = math.radians(s * (end - 5)); m -= Manifold.cylinder(20, 1.75, 1.75, 48).translate((36.5 * math.sin(a), -36.5 * math.cos(a), -5))
    return m, Z

def dense(poly, step=.4):
    out = []
    for a, b in zip(poly, np.roll(poly, -1, 0)):
        n = max(1, math.ceil(math.dist(a, b) / step)); out += [a + (b - a) * k / n for k in range(n)]
    return np.array(out)

def cutter(cs, R, Z):                # flat outline -> block wrapped around the ring axis; x is arc length on the wall
    cs = CrossSection([dense(p) for p in cs.to_polygons()])
    def bend(v):
        t, r = v[:, 0] / R, R + 2 - v[:, 2]    # outermost first: read from inside, the frame is left-handed
        return np.stack([r * np.sin(t), -r * np.cos(t), Z(v[:, 1])], 1)
    return Manifold.extrude(cs, 6).warp_batch(bend)

def stroke(p, w):
    disc = [CrossSection.circle(w / 2, 48).translate(q) for q in p]
    return CrossSection.batch_boolean([CrossSection.batch_hull([a, b]) for a, b in zip(disc, disc[1:])], OpType.Add)

def lettering(w):
    cs = CrossSection()
    for p in paths:
        y = p[0][1]
        if len(p) == 2 and abs(y + 2.385) < .01:       # bar of the e: keep a bridge at both ends
            p = [(p[0][0] + w + WEB, y), (p[1][0] - w - WEB, y)]
        cs += stroke(p, w)
    for q in dots: cs += CrossSection.circle(1.2 + (w - 2) / 2, 48).translate(q)
    return cs

def clip(R):
    m, Z = body(R, END); return m - cutter(lettering(SLOT), R, Z)
def mesh(m):
    g = m.to_mesh(); return trimesh.Trimesh(np.asarray(g.vert_properties)[:, :3], np.asarray(g.tri_verts), process=True)

if __name__ == '__main__':
    part = clip(FREE); mesh(part).export(f'{OUT}/clip.stl')
    # Seated in the bore and turned back into ring coordinates, for the 3D viewer.
    v = mesh(clip(BORE / 2 - .02)).triangles.reshape(-1, 3)
    np.stack([v[:, 0], H / 2 + FT - v[:, 2], v[:, 1]], 1).astype('<f4').tofile(f'{OUT}/viewer/clip.f32')
    # Test piece: same section, three slot widths, told apart by one to three notches in the flange.
    m, Z = body(FREE, 24, catch=False)
    for k, w in enumerate((SLOT - .2, SLOT, SLOT + .2)):
        x = (k - 1) * 8; m -= cutter(stroke([(x, 8), (x, -8)], w), FREE, Z)
        for j in range(k + 1):
            a = x / FREE + (j - k / 2) * .055; m -= Manifold.cylinder(20, .6, .6, 24).translate((40 * math.sin(a), -40 * math.cos(a), -5))
    mesh(m).export(f'{OUT}/test-piece.stl')
    for n, p in (('clip', part), ('test-piece', m)):
        t = mesh(p); print(n, 'watertight', t.is_watertight, 'parts', len(p.decompose()), 'tris', len(t.faces), 'size', t.extents.round(1), 'cm3 %.1f' % (p.volume() / 1000))
