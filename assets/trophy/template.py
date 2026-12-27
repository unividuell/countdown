# Paper template: the lettering's outlines plus the cutter's path; centre line and prick marks are derived here.
# usage: template.py lettering-path.txt out.svg   (run in this directory)
import re, sys, math, base64
W, INSET = 130, 1.0            # lettering width; path ends 1 mm short, the ball itself fills the rest
raw = open(sys.argv[1]).read()

def flatten(d):
    out, cur = [], None
    for c, a in re.findall(r'([MLQC])([^MLQCZ]*)', d):
        v = [float(x) * W for x in a.split()]; p = [(v[i], -v[i + 1]) for i in range(0, len(v), 2)]
        if c in 'ML': out.append(p[0])
        else:
            P = [cur] + p; n = len(P) - 1
            for k in range(1, 25):
                t = k / 24; out.append(tuple(sum(math.comb(n, i) * (1 - t) ** (n - i) * t ** i * P[i][j] for i in range(n + 1)) for j in (0, 1)))
        cur = p[-1]
    return out
polys = [flatten(s) for s in raw.split('Z') if s.strip()]
edges = [(p[i], p[(i + 1) % len(p)]) for p in polys for i in range(len(p))]

def rays(c, deg, xmin, xmax):  # distances at which a ray from c crosses the glyph lying between xmin and xmax
    dx, dy = math.cos(math.radians(deg)), math.sin(math.radians(deg)); hits = []
    for (x1, y1), (x2, y2) in edges:
        if min(x1, x2) < xmin - .1 or max(x1, x2) > xmax + .1: continue
        a, b = (x1 - c[0]) * dy - (y1 - c[1]) * dx, (x2 - c[0]) * dy - (y2 - c[1]) * dx
        if (a > 0) != (b > 0):
            t = a / (a - b); d = (x1 + t * (x2 - x1) - c[0]) * dx + (y1 + t * (y2 - y1) - c[1]) * dy
            if d > 0: hits.append(d)
    return sorted(hits)
def sweep(c, a0, a1, xmin, xmax, step=3):  # midpoints between inner and outer edge of a round stroke
    n = round(abs(a1 - a0) / step); out = []
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n; h = rays(c, a, xmin, xmax)
        if len(h) > 1 and 1.2 < h[-1] - h[-2] < 2.4:
            r = (h[-1] + h[-2]) / 2; out.append((c[0] + r * math.cos(math.radians(a)), c[1] + r * math.sin(math.radians(a))))
    return out

top, bot = 10.18 - INSET, -9.92 + INSET
H = [[(-63.99, top), (-63.99, bot)], [(-50.355, top), (-50.355, bot)], [(-63.99, .375), (-50.355, .375)]]
u = [[(-44.59, 4.57 - INSET), (-44.59, -4.3)] + sweep((-39.7, -4.4), 183, 294, -45.6, -33.8) + [(-37.25, -8.25), (-36.6, -7.7), (-36.0, -7.0), (-35.4, -6.1), (-34.805, -5.0)],
     [(-34.805, 4.57 - INSET), (-34.805, bot)]]
t = [[(-28.52, 8.48 - INSET), (-28.52, -6.3)] + sweep((-25.6, -6.4), 183, 270, -31.7, -24.6),
     [(-31.65 + INSET, 3.75), (-24.67 - INSET, 3.75)]]
e = [sweep((-7.95, -2.68), -41, -360 + 8, -14.4, -1.5) + [(-2.56, -2.385)], [(-13.35, -2.385), (-2.56, -2.385)]]
shift = lambda paths, d: [[(x + d, y) for x, y in p] for p in paths]
word = H + u + t + shift(t, 8.57) + e
paths = word + shift(word, 66.565)
dots = [(sum(x for x, _ in p) / len(p), (max(y for _, y in p) + min(y for _, y in p)) / 2) for p in polys if max(x for x, _ in p) - min(x for x, _ in p) < 3]

def marks(p):
    L = [0]
    for a, b in zip(p, p[1:]): L.append(L[-1] + math.dist(a, b))
    n = round(L[-1] / (1.25 if len(p) > 2 else 1.7)); out = []
    for k in range(n + 1):
        s = L[-1] * k / n; i = min(max(j for j, l in enumerate(L) if l <= s + 1e-9), len(p) - 2)
        f = (s - L[i]) / (L[i + 1] - L[i]); out.append(tuple(p[i][j] + f * (p[i + 1][j] - p[i][j]) for j in (0, 1)))
    return out
pricks = []
for p in paths:
    for m in marks(p):
        if all(math.dist(m, q) > .7 for q in pricks): pricks.append(m)

def edge(q): # distance to the nearest outline
    best = 9
    for (x1, y1), (x2, y2) in edges:
        l = (x2 - x1) ** 2 + (y2 - y1) ** 2
        s = 0 if l == 0 else max(0, min(1, ((q[0] - x1) * (x2 - x1) + (q[1] - y1) * (y2 - y1)) / l))
        best = min(best, math.dist(q, (x1 + s * (x2 - x1), y1 + s * (y2 - y1))))
    return best
ds = [edge(q) for q in pricks]
print('marks', len(pricks), 'min/max distance to outline %.2f %.2f' % (min(ds), max(ds)))
for q, d in zip(pricks, ds):
    if d < .72: print('close %.2f at %.1f %.1f' % (d, *q))

outline = ''.join('M' + 'L'.join('%.3f %.3f' % (x, -y) for x, y in p) + 'Z' for p in polys)
centre = ''.join('M' + 'L'.join('%.3f %.3f' % (x, -y) for x, y in p) for p in paths)
SW, SH, x0 = 194, 35, 8
def strip(y, title):
    s = f'<text x="{x0}" y="{y - 3}" font-size="3.4">{title}</text><rect x="{x0}" y="{y}" width="{SW}" height="{SH}" fill="none" stroke="#000" stroke-width=".15"/>'
    for a in (f'105 {y}v2', f'105 {y + SH}v-2', f'{x0} {y + SH / 2}h3', f'{x0 + SW} {y + SH / 2}h-3'): s += f'<path d="M{a}" stroke="#000" stroke-width=".15"/>'
    s += f'<text x="{x0 + 2}" y="{y + 4.5}" font-size="2.6" fill="#555">oben</text><g transform="translate(105 {y + SH / 2})">'
    s += f'<path d="{outline}" fill="#e4e4e4" fill-rule="evenodd" stroke="#777" stroke-width=".12"/><path d="{centre}" fill="none" stroke="#d00000" stroke-width=".15"/>'
    s += ''.join(f'<circle cx="{x:.3f}" cy="{-y_:.3f}" r=".24"/>' for x, y_ in pricks)
    s += ''.join(f'<path d="M{x - .8:.3f} {-y_:.3f}h1.6m-.8 -.8v1.6" stroke="#000" stroke-width=".15"/><circle cx="{x:.3f}" cy="{-y_:.3f}" r=".3"/>' for x, y_ in dots)
    # Target widths, each next to the stroke it belongs to: H stem, H bar, u bowl, t bar, e bar, e bowl.
    for x, y_, d in ((-70.2, 4.1, '1,8'), (-57.2, 2.6, '1,6'), (-39.7, -5.6, '1,8'), (-24.1, .2, '1,6'), (-7.9, -.7, '1,6'), (-7.9, -13.6, '1,8')):
        s += f'<text x="{x}" y="{-y_}" font-size="2.9" font-weight="bold" text-anchor="middle">{d}</text>'
    for a, b in (((-67.6, 5), (-64.4, 5)), ((-7.9, -11.2), (-7.9, -9.7)), ((-39.7, -6.3), (-39.7, -8.9)), ((-25.6, 2), (-26.4, 3.5))):
        s += f'<path d="M{a[0]} {-a[1]}L{b[0]} {-b[1]}" stroke="#000" stroke-width=".2"/>'
    return s + '</g>'
def bits(y0, w=122):  # photo of the bit chart; marks use the pixel grid of its 1506 px preview
    k = w / 1366; X = lambda v: x0 + (v - 44) * k; Y = lambda v: y0 + (v - 604) * k
    img = base64.b64encode(open('bits.jpg', 'rb').read()).decode()
    s = f'<image x="{x0}" y="{y0}" width="{w}" height="{654 * k}" preserveAspectRatio="none" href="data:image/jpeg;base64,{img}"/>'
    def badge(cx, cy, t): return f'<circle cx="{cx}" cy="{cy}" r="2.4" fill="#fff" stroke="#000" stroke-width=".5"/><text x="{cx}" y="{cy + 1.3}" font-size="3.8" font-weight="bold" text-anchor="middle">{t}</text>'
    for n, hx, hy, r, bx, by in ((1, 454, 742, 21, 592, 672), (2, 304, 745, 21, 270, 672)):
        a = math.atan2(by - hy, bx - hx); line = f'M{X(hx + r * math.cos(a))} {Y(hy + r * math.sin(a))}L{X(bx)} {Y(by)}'
        for c, sw in (('#fff', 1.5), ('#000', .6)): s += f'<path d="{line}" stroke="{c}" stroke-width="{sw}"/><circle cx="{X(hx)}" cy="{Y(hy)}" r="{r * k}" fill="none" stroke="{c}" stroke-width="{sw}"/>'
        s += badge(X(bx), Y(by), n)
    tx, y = x0 + w + 5, y0 + 3
    for head, rows in (('1', ('Diamantkugel 2,1 mm', 'Für alles: jede rote Linie', 'und die ü-Punkte.')), ('2', ('Diamant-Nadelspitze', 'Nur zum Schluss: Ecken und', 'Strichenden nachziehen.'))):
        s += badge(tx + 2.4, y, head) + f'<text x="{tx + 7}" y="{y + 1.3}" font-size="3.8" font-weight="bold">{rows[0]}</text>'
        s += ''.join(f'<text x="{tx + 7}" y="{y + 6 + 4.5 * i}" font-size="3.3">{r}</text>' for i, r in enumerate(rows[1:])); y += 17
    s += ''.join(f'<text x="{tx}" y="{y + 1 + 4.5 * i}" font-size="3.3">{r}</text>' for i, r in enumerate(('Vorher in einer Zahnlücke testen.',)))
    # Paper gauge: bars run to the lower edge, so the cut-out can be held right against a groove.
    gx, gy = tx, y0 + 42
    s += f'<text x="{gx}" y="{gy}" font-size="3.3">Papierlehre: ausschneiden, an die Rille halten</text><rect x="{gx}" y="{gy + 2}" width="45" height="14" fill="none" stroke="#000" stroke-width=".15" stroke-dasharray="1 .8"/>'
    for i, b in enumerate((1.6, 1.8, 2.0)):
        cx = gx + 7.5 + 15 * i
        s += f'<text x="{cx}" y="{gy + 6}" font-size="3" text-anchor="middle">{str(b).replace(".", ",")}</text><rect x="{cx - b / 2}" y="{gy + 7.5}" width="{b}" height="8.5"/>'
    return s
ruler = f'<path d="M{x0} 33h100' + ''.join(f'M{x0 + 10 * i} 31v4' for i in range(11)) + '" stroke="#000" stroke-width=".2" fill="none"/>'
lines = ['Zuerst: schwarze Punkte mit der Reißnadel durchdrücken, Papier abziehen.',
         '① Rote Linien mit der Kugel (2,1 mm) abfahren, in mehreren flachen Durchgängen, bis die Breite passt.',
         '① Breite: Querstriche etwa 1,6 mm, alles andere etwa 1,8 mm. Mit der Papierlehre unten vergleichen.',
         '① ü-Punkte (Kreuz): Kugel senkrecht eintauchen, dann ganz leicht kreisen, bis der Punkt gefüllt ist.',
         '② Zum Schluss Ecken und Strichenden nachziehen. Die roten Linien enden deshalb 1 mm davor.']
svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297" font-family="Helvetica Neue, Helvetica"><rect width="210" height="297" fill="#fff"/>'
svg += f'<text x="{x0}" y="16" font-size="5.5">Wanderpokal HütteHütte – Schablone B mit Mittellinie</text><text x="{x0}" y="23.5" font-size="3.4">Mit 100 % / „Tatsächliche Größe“ drucken. Die Linie unten muss exakt 100 mm messen.</text>{ruler}<text x="{x0 + 102}" y="34.2" font-size="3.4">100 mm</text>'
svg += ''.join(f'<text x="{x0}" y="{42.5 + 5.5 * i}" font-size="3.4">{l}</text>' for i, l in enumerate(lines))
svg += strip(76, 'B: Schriftzug 130,0 × 20,4 mm, Streifen 194 × 35 mm') + strip(126, 'Ersatz') + strip(176, 'Zum Üben') + bits(219) + '</svg>'
open(sys.argv[2], 'w').write(svg)
