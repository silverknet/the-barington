"""The shape of the knight: one mesh, a bone and a material for every part. Front is -Y, up is Z, metres."""
import bpy, bmesh, math, sys
from mathutils import Vector as V, Matrix
from mathutils.bvhtree import BVHTree
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# names from the materials module
STEEL, STEEL2, STEEL3, MAIL = 'steel', 'steelShaded', 'steelDark', 'mail'
BRASS, LEATHER, FLAP, CREAM, DARK = 'brass', 'leather', 'leatherLight', 'linen', 'shadow'
TEAM, TEAM2, BLADE, FULLER = 'team', 'teamDark', 'blade', 'bladeGroove'

verts, faces, cols, keep = [], [], [], set()
vbones, BONE, ROWS = [], 'pelvis', None
def on(bone):
    """Parts made after this call move with this bone."""
    global BONE; BONE = bone
def emit(vs, fs, material):
    """Adds one closed part, turned so that all faces point outwards."""
    vs = [V(v) for v in vs]
    vol = sum(vs[f[0]].dot(vs[f[k]].cross(vs[f[k + 1]])) for f in fs for k in range(1, len(f) - 1))
    base = len(verts); verts.extend(vs); vbones.extend(ROWS or [BONE] * len(vs))
    for i, f in enumerate(fs):
        faces.append(tuple(base + k for k in (f if vol > 0 else f[::-1]))); cols.append(material(i) if callable(material) else material)
def frame(axis, ref):
    z = V(axis).normalized(); x = V(ref) - z * V(ref).dot(z); x.normalize(); return x, z.cross(x), z
def ring(c, axis, ref, a, b, n=8, box=2.0, keel=0.0, turn=0.0):
    """a: radius towards ref, b: radius sideways. box > 2 squares it off, keel sharpens the front."""
    x, y, _ = frame(axis, ref); out = []
    for i in range(n):
        t = math.tau * i / n + turn; cs, sn = math.cos(t), math.sin(t)
        px, py = math.copysign(abs(cs) ** (2 / box), cs), math.copysign(abs(sn) ** (2 / box), sn)
        out.append(V(c) + x * a * px * (1 + (keel if i == 0 and turn == 0 else 0)) + y * b * py)
    return out
def loft(rings, material):
    n = len(rings[0]); vs = [p for r in rings for p in r]; m = len(rings)
    fs = [(b * n + i, b * n + (i + 1) % n, (b + 1) * n + (i + 1) % n, (b + 1) * n + i) for b in range(m - 1) for i in range(n)]
    fs += [tuple(range(n))[::-1], tuple(range((m - 1) * n, m * n))]
    def pick(i):
        b, s = (i // n, i % n) if i < (m - 1) * n else ((0, -1) if i == (m - 1) * n else (m - 2, -1))
        return material(b, s) if callable(material) else material
    emit(vs, fs, pick)
def limb(points, radii, material, ref=(0, -1, 0), n=8, box=2.3, keel=0.0):
    pts = [V(p) for p in points]; rings = []
    for i, p in enumerate(pts):
        axis = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]; r = radii[i]; a, b = r if isinstance(r, tuple) else (r, r)
        rings.append(ring(p, axis, ref, a, b, n, box, keel))
    loft(rings, material)
def lathe(c, axis, profile, material, ref=(0, -1, 0), n=8, stretch=1.0, turn=0.0):
    """profile: (distance along axis, radius)."""
    ax = V(axis).normalized(); loft([ring(V(c) + ax * d, ax, ref, r * stretch, r, n, turn=turn) for d, r in profile], material)
def box(c, x, y, size, material, taper=1.0):
    x, y = V(x).normalized(), V(y); y = (y - x * y.dot(x)).normalized(); z = x.cross(y); sx, sy, sz = (v / 2 for v in size)
    vs = [V(c) + (x * a * sx + y * b * sy) * (taper if e > 0 else 1) + z * e * sz for e in (-1, 1) for b in (-1, 1) for a in (-1, 1)]
    emit(vs, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)], material)
def shell(grid, thick, material, painted=False, rows=None):
    """A sheet with thickness. material gets (row, column) or a name."""
    R, C = len(grid), len(grid[0]); front = [p for row in grid for p in row]; back = []
    for r in range(R):
        for c in range(C):
            du = grid[r][min(c + 1, C - 1)] - grid[r][max(c - 1, 0)]; dv = grid[min(r + 1, R - 1)][c] - grid[max(r - 1, 0)][c]
            back.append(grid[r][c] - du.cross(dv).normalized() * thick)
    k = R * C; q = [(r, c) for r in range(R - 1) for c in range(C - 1)]
    fs = [(r * C + c, r * C + c + 1, (r + 1) * C + c + 1, (r + 1) * C + c) for r, c in q]; tag = list(q)
    fs += [tuple(k + i for i in f[::-1]) for f in fs]; tag += q
    rim = [((0, c), (0, c + 1)) for c in range(C - 1)] + [((r, C - 1), (r + 1, C - 1)) for r in range(R - 1)] + [((R - 1, c + 1), (R - 1, c)) for c in reversed(range(C - 1))] + [((r + 1, 0), (r, 0)) for r in reversed(range(R - 1))]
    for (r0, c0), (r1, c1) in rim:
        a, b = r0 * C + c0, r1 * C + c1; fs.append((b, a, k + a, k + b)); tag.append((min(r0, r1, R - 2), min(c0, c1, C - 2)))
    if painted: keep.update(range(len(verts) + k, len(verts) + 2 * k))
    global ROWS; ROWS = [rows[r] for r in range(R) for c in range(C)] * 2 if rows else None
    emit(front + back, fs, (lambda i: material(*tag[i])) if callable(material) else material); ROWS = None

# ---------------------------------------------------------------- legs
def leg(side, hip, knee, ankle, toe):
    on('thigh' + side)
    hip, knee, ankle = V(hip), V(knee), V(ankle); f = V(toe).normalized()
    limb([hip, hip.lerp(knee, .55), knee], [.1, .095, .072], MAIL, ref=f)
    limb([hip.lerp(knee, .42), hip.lerp(knee, .6), knee + V((0, 0, .03))], [(.108, .1), (.104, .094), (.086, .08)], STEEL2, ref=f, keel=.12)
    on('shin' + side); limb([knee - V((0, 0, .02)), knee.lerp(ankle, .3) - f * .012, knee.lerp(ankle, .72), ankle], [(.07, .066), (.086, .08), (.062, .058), (.06, .056)], STEEL, ref=f, keel=.16)
    limb([knee.lerp(ankle, .02), knee.lerp(ankle, .1)], [(.082, .079), (.084, .081)], BRASS, ref=f, keel=.16)
    on('thigh' + side); lathe(knee, f + V((0, 0, .1)), [(-.05, .05), (.0, .088), (.05, .078), (.088, .04), (.108, .008)], STEEL, ref=(0, 0, 1), n=6, stretch=1.12)
    on('foot' + side); side = f.cross(V((0, 0, 1))); base = V((ankle.x, ankle.y, 0)); rings = []
    for d, w, h in ((-.075, .042, .09), (-.03, .055, .125), (.04, .06, .118), (.1, .064, .088), (.165, .056, .062), (.225, .022, .034)):
        c = base + f * d; rings.append([c + side * w * a + V((0, 0, h * z)) for a, z in ((-1, 0), (1, 0), (1.04, .45), (.55, 1), (-.55, 1), (-1.04, .45))])
    loft(rings, lambda b, s: DARK if s == 0 else (STEEL, STEEL2)[b % 2])
LEGS = {'L': ((.1, 0, .84), (.13, -.09, .49), (.145, -.05, .1), (.22, -1, 0)), 'R': ((-.1, .01, .84), (-.15, -.01, .49), (-.175, .07, .1), (-.5, -1, 0))}
for k, v in LEGS.items(): leg(k, *v)

# ---------------------------------------------------------------- body
F = (0, -1, 0); UP = (0, 0, 1)
def body(z, w, d, y=0.0, n=12, bx=2.35, keel=0.0): return ring((0, y, z), UP, F, d, w, n, bx, keel)
on('pelvis')
loft([body(.63, .235, .2), body(.75, .215, .18), body(.95, .175, .14)], MAIL)
for z0, z1, w0, w1, c in ((.76, .86, .232, .212, STEEL3), (.83, .93, .222, .196, STEEL2), (.9, 1.0, .206, .176, STEEL)):
    loft([body(z0 - .012, w0 + .004, w0 * .86), body(z0, w0 + .006, w0 * .865), body(z1, w1, w1 * .82)], c)
on('chest')
loft([body(.97, .166, .128), body(1.07, .182, .15, keel=.05), body(1.19, .226, .186, -.004, keel=.13), body(1.29, .238, .18, -.002, keel=.1), body(1.375, .205, .14, .006, keel=.02), body(1.42, .135, .115, .01)], lambda b, s: STEEL if b < 4 else STEEL2)
on('pelvis')
loft([body(1.0, .183, .147), body(1.045, .185, .15)], LEATHER)
box((0, -.158, 1.022), (1, 0, 0), (0, -1, 0), (.072, .03, .066), BRASS); box((0, -.17, 1.022), (1, 0, 0), (0, -1, 0), (.036, .02, .032), LEATHER)
on('chest')
loft([body(1.385, .15, .128, .008), body(1.42, .135, .122, .006), body(1.475, .122, .118, .002), body(1.49, .13, .126, .002)], lambda b, s: BRASS if b == 2 else STEEL2)
# tabard, front and back
on('pelvis'); CLOTH = {}
for s, bottom in ((-1, .4), (1, .46)):
    rows = []
    for j in range(7):
        v = j / 6; z = 1.0 + (bottom - 1.0) * v; hw = .098 + .05 * v
        rows.append([V((u * hw, s * (.172 + .075 * v - .02 * abs(u) + .017 * v * math.cos(u * 7.0 + (0.6 if s < 0 else 0))), z - (.035 * (1 - abs(u)) if j == 6 else 0))) for u in (-1, -.82, -.42, 0, .42, .82, 1)])
    shell(rows, .012, lambda r, c: BRASS if c in (0, 5) else TEAM, painted=s < 0, rows=[b if b == 'pelvis' else ('tabF' if s < 0 else 'tabB') + b for b in ('pelvis', 'pelvis', '1', '1', '2', '2', '3')])
    for i in (1, 2, 3): CLOTH[('tabF' if s < 0 else 'tabB') + str(i)] = rows[i * 2 - 1][3].copy()
# pouch
box((-.185, -.075, .93), (.4, 1, 0), (0, 0, 1), (.1, .1, .06), LEATHER, .85); box((-.2, -.08, .965), (.4, 1, 0), (0, 0, 1), (.105, .04, .07), FLAP, .9)

# ---------------------------------------------------------------- head
def helm(z, w, d, y=0.0, keel=0.0): return ring((0, y, z), UP, F, d, w, 12, 2.15, keel)
on('head')
loft([helm(1.45, .105, .115), helm(1.5, .11, .12)], MAIL)
loft([helm(1.475, .128, .155, -.008, .2), helm(1.53, .15, .178, -.006, .17), helm(1.625, .158, .182, -.002, .13)], STEEL)
loft([helm(1.62, .146, .166, 0, .1), helm(1.67, .146, .166, 0, .1)], DARK)
back0, back1 = helm(1.618, .16, .184, 0), helm(1.672, .16, .184, 0)
shell([[p[i] for i in range(3, 10)] for p in (back1, back0)], -.02, STEEL2)
loft([helm(1.664, .164, .19, 0, .11), helm(1.695, .165, .192, 0, .11)], BRASS)
loft([helm(1.69, .157, .181, 0, .09), helm(1.755, .148, .172, .002, .06), helm(1.82, .112, .133, .006, .03), helm(1.862, .055, .068, .01), helm(1.872, .012, .015, .012)], lambda b, s: STEEL)
def on_surface(x, z, tree):
    hit, normal, _, _ = tree.ray_cast(V((x, -1, z)), V((0, 1, 0))); return hit, normal
face = BVHTree.FromPolygons(verts, faces)
strip = [on_surface(0, z, face)[0].y for z in (1.665, 1.61, 1.55, 1.485)]
shell([[V((x, min(y, -.19) - (.016 if x == 0 else .001), z)) for x in (-.02, 0, .02)] for z, y in zip((1.7, 1.61, 1.55, 1.482), strip)], -.03, BRASS)
for sx in (-1, 1):
    for x, z in ((.055, 1.59), (.09, 1.59), (.055, 1.56), (.09, 1.56), (.055, 1.53), (.09, 1.53)):
        p, n = on_surface(sx * x, z, face); box(p, V((0, 0, 1)).cross(n), n, (.016, .01, .016), DARK)
# crest and plume
limb([(0, -.09, 1.835), (0, -.02, 1.9), (0, .07, 1.895), (0, .13, 1.84)], [(.012, .014), (.026, .016), (.026, .016), (.012, .014)], BRASS, ref=(0, 0, 1), n=6)
on('plume')
for dx, k, c in ((0, 1.0, TEAM), (.03, .86, TEAM2), (-.03, .86, TEAM2)):
    pts = [(dx * .3, .0, 1.9), (dx * .8, .03, 2.0), (dx * 1.2, .12, 2.07), (dx * 1.5, .235, 2.05), (dx * 1.7, .325, 1.94), (dx * 1.8, .36, 1.79), (dx * 1.7, .345, 1.68)]
    o = V((0, .1, 1.88)); limb([o + (V(p) - o) * k for p in pts], [(.02, .015), (.05, .03), (.068, .038), (.07, .04), (.062, .036), (.042, .026), (.008, .006)], c, ref=(0, -1, 1), n=6)

# ---------------------------------------------------------------- arms
def pauldron(s):
    on('shoulder' + ('L' if s > 0 else 'R'))
    o = V((s * .245, .005, 1.345))
    for d, r, tilt, c in ((.02, .088, -.75, STEEL3), (.012, .104, -.25, STEEL2), (.02, .13, .8, STEEL)):
        ax = V((s, 0, tilt)).normalized(); c0 = o + V((s * (.05 if tilt < -.5 else .035), 0, -.062 if tilt < -.5 else -.028)) * (1 if tilt < .5 else 0) + ax * d
        lathe(c0, ax, [(-.055, r * .98), (-.02, r * 1.0), (.03, r * .84), (.066, r * .5), (.08, r * .1)], c, n=10, stretch=1.16)
        if tilt > .5: lathe(c0, ax, [(-.064, r * 1.03), (-.038, r * 1.06)], BRASS, n=10, stretch=1.16)
def arm(side, shoulder, elbow, wrist, out):
    on('upper' + side)
    S, E, W = V(shoulder), V(elbow), V(wrist); a = (W - E).normalized()
    limb([S, S.lerp(E, .5), E], [.074, .076, .062], MAIL, ref=out)
    limb([S.lerp(E, .5), S.lerp(E, .86)], [(.084, .084), (.072, .072)], STEEL2, ref=out, keel=.08)
    lathe(E, (E - (S + W) / 2).normalized() * .6 + V(out).normalized() * .5, [(-.05, .055), (0, .08), (.04, .066), (.068, .03), (.08, .006)], STEEL, ref=a, n=6)
    on('fore' + side); limb([E.lerp(W, .1), E.lerp(W, .4), E.lerp(W, .8), W], [(.07, .066), (.075, .07), (.056, .052), (.05, .046)], STEEL, ref=out, keel=.1)
    limb([W - a * .1, W - a * .085, W + a * .01], [(.088, .084), (.09, .086), (.05, .046)], lambda b, s: BRASS if b == 0 else STEEL2, ref=out)
def fist(W, a, g, inward):
    """A closed hand around a grip that points along g."""
    a, g = V(a).normalized(), V(g).normalized(); H = V(W); s = a.cross(g).normalized() * inward; k = (a - g * a.dot(g)).normalized()
    box(H + k * .025, k, g, (.075, .1, .072), STEEL3, .9)
    for i in range(4):
        z = (1.5 - i) * .0255; box(H + k * .072 + g * z, k, g, (.034, .0235, .078 - .005 * abs(i - 1)), (STEEL2, STEEL)[i % 2]); box(H + k * .045 + s * .042 + g * z, k, g, (.05, .0225, .022), STEEL3)
    box(H + k * .045 + s * .035 + g * .055, k, g, (.062, .026, .03), STEEL2)
    return H + k * .05
RS, RE, RW = (-.262, .005, 1.335), (-.41, .075, 1.09), (-.425, -.16, 1.03)
LS, LE, LW = (.262, .005, 1.335), (.425, .03, 1.1), (.36, -.2, 1.06)
pauldron(-1); pauldron(1); arm('R', RS, RE, RW, (-1, 0, 0)); arm('L', LS, LE, LW, (1, 0, 0))

# ---------------------------------------------------------------- sword
on('handR'); ra = (V(RW) - V(RE)).normalized(); g = V((-.2, -.42, .88)).normalized(); G = fist(V(RW) + ra * .045, ra, g, 1)
e = V((.72, -.62, 0)); e = (e - g * e.dot(g)).normalized(); t = g.cross(e)
limb([G - g * .085, G + g * .085], [.016, .016], LEATHER, ref=e, n=6)
lathe(G - g * .125, g, [(0, .012), (.014, .03), (.034, .03), (.046, .014)], BRASS, ref=e, n=8)
loft([[G + g * (.088 + h) + e * x * w + t * y * .017 for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for h, w in ((0, .03), (.012, .034), (.03, .03))], BRASS)
for sgn in (-1, 1): limb([G + g * .1 + e * sgn * .02, G + g * .104 + e * sgn * .08, G + g * .122 + e * sgn * .125], [.015, .012, .017], BRASS, ref=g, n=6)
def blade(d, w, h): c = G + g * d; return [c + e * w, c + e * w * .3 + t * h, c - e * w * .3 + t * h, c - e * w, c - e * w * .3 - t * h, c + e * w * .3 - t * h]
loft([blade(.11, .042, .012), blade(.5, .037, .01), blade(.82, .03, .008), blade(.95, .003, .001)], lambda b, s: BLADE if s in (0, 2, 3, 5) else FULLER)

# ---------------------------------------------------------------- shield
on('handL'); la = (V(LW) - V(LE)).normalized(); SN = V((.38, -.92, .1)).normalized(); SU = V((.05, .1, 1)); SU = (SU - SN * SU.dot(SN)).normalized(); SR = SU.cross(SN)
SC = V(LW) + la * .03 + SN * .1 + V((.02, 0, -.06)); fist(V(LW) + la * .035, la, SU, -1)
US, VS = (-1, -.87, -.5, -.14, .14, .5, .87, 1), (0, .06, .24, .4, .56, .72, .86, .95, 1)
def outline(v): return .235 * (1.0 if v < .3 else max(.0, 1 - ((v - .3) / .7) ** 2.1) ** .72) + .004
grid = [[SC + SR * u * outline(v) + SU * (.3 - .66 * v + (.02 * (1 - abs(u)) if v < .05 else 0)) - SN * (1.35 * (u * outline(v)) ** 2) for u in US] for v in VS]
def heraldry(r, c):
    if r in (0, 7) or c in (0, 6): return BRASS
    if c == 3 or r == 2: return CREAM
    return TEAM if (c < 3) == (r < 2) else TEAM2
shell(grid, .024, heraldry, painted=True)
lathe(SC + SU * (.3 - .66 * .32) , SN, [(-.01, .052), (.012, .05), (.035, .03), (.044, .006)], BRASS, ref=SU, n=8)

# ---------------------------------------------------------------- cape and scabbard
rows = []; cu = [i / 5 - 1 for i in range(11)]
for j in range(8):
    v = j / 7; z = (1.44, 1.385, 1.23, 1.05, .87, .68, .49, .3)[j]; hw = (.13, .2, .25, .285, .315, .345, .37, .39)[j]; back = (.135, .2, .225, .24, .265, .3, .345, .4)[j]
    rows.append([V((u * hw, back - (.11, .03, .03, .03, .03, .03, .03, .03)[j] * u * u + (.02 + .05 * v) * v ** .4 * math.cos(u * math.pi * 3.0 + .5) * (1 if v > 0 else 0), z + (.035 * math.cos(u * math.pi * 3.0 + .5) if j == 7 else 0) - .02 * u * u * (1 - v))) for u in cu])
on('chest'); shell(rows, -.014, TEAM, rows=['chest', 'chest'] + [f'cape{i}' for i in range(1, 7)])
for i in range(1, 7): CLOTH[f'cape{i}'] = rows[i][5].copy()
for s in (-1, 1): lathe((s * .15, -.085, 1.395), (s * .3, -1, .5), [(0, .034), (.014, .032), (.024, .012)], BRASS, n=8)
limb([(-.12, -.09, 1.405), (0, -.142, 1.365), (.12, -.09, 1.405)], [.011, .011, .011], BRASS, ref=(0, 0, 1), n=5)
on('pelvis'); A, B = V((.225, -.03, 1.0)), V((.315, .2, .43)); limb([A, A.lerp(B, .5), B], [(.018, .036), (.017, .033), (.014, .026)], LEATHER, ref=(1, 0, 0), n=6)
limb([A - (B - A) * .02, A + (B - A) * .07], [(.023, .042), (.022, .04)], BRASS, ref=(1, 0, 0), n=6); limb([B - (B - A) * .08, B + (B - A) * .03], [(.02, .034), (.008, .012)], BRASS, ref=(1, 0, 0), n=6)

# ---------------------------------------------------------------- soft shadows in the corners, and no faces that can never be seen
tree = BVHTree.FromPolygons(verts, faces); golden = math.pi * (3 - math.sqrt(5)); N = 40
def open_sky(p, n):
    x, y, z = frame(n, (0, 0, 1) if abs(n.z) < .9 else (1, 0, 0)); hit = 0.0
    for i in range(N):
        r = math.sqrt((i + .5) / N); a = i * golden; d = x * r * math.cos(a) + y * r * math.sin(a) + z * math.sqrt(1 - r * r)
        h = tree.ray_cast(p + n * .004, d, .5)
        if h[0] is not None: hit += 1 - .5 * h[3] / .5
        elif d.z < 0 and p.z < .5: hit += .5
    return 1 - hit / N
groups = {b: BVHTree.FromPolygons(verts, [f for f in faces if vbones[f[0]] == b and vbones[f[-1]] == b]) for b in set(vbones)}
def visible(f):
    tree = groups[vbones[f[0]]]
    ps = [verts[i] for i in f]; c = sum(ps, V()) / len(ps); n = V()
    for k in range(1, len(ps) - 1): n += (ps[k] - ps[0]).cross(ps[k + 1] - ps[0])
    if n.length < 1e-10: return False
    n.normalize(); x, y, z = frame(n, (0, 0, 1) if abs(n.z) < .9 else (1, 0, 0))
    for p in [c] + [q.lerp(c, .06) for q in ps] + [(ps[k] + ps[k - 1]).lerp(c * 2, .1) / 2 for k in range(len(ps))]:
        for i in range(60):
            q = math.sqrt((i + .5) / 60); a = i * golden
            if tree.ray_cast(p + n * .0015, x * q * math.cos(a) + y * q * math.sin(a) + z * math.sqrt(1 - q * q), 4)[0] is None: return True
    return False
seen = [visible(f) for f in faces]
faces = [f for f, k in zip(faces, seen) if k]; cols = [c for c, k in zip(cols, seen) if k]
shade = []
for f in faces:
    ps = [verts[i] for i in f]; c = sum(ps, V()) / len(ps); n = V()
    for k in range(1, len(ps) - 1): n += (ps[k] - ps[0]).cross(ps[k + 1] - ps[0])
    n = n.normalized() if n.length > 1e-12 else V((0, 0, 1)); shade.append([.34 + .66 * open_sky(p.lerp(c, .18), n) ** .8 for p in ps])

# ---------------------------------------------------------------- versions for near and far
def pick(chosen=lambda f: True):
    """Points, faces, a bone per point, and per corner a material and how much light reaches it."""
    fs, materials, light = [], [], []
    for f, c, sh in zip(faces, cols, shade):
        if chosen(f): fs.append(f); materials += [c] * len(f); light += [round(v * 24) / 24 for v in sh]
    used = sorted({i for f in fs for i in f}); new = {o: n for n, o in enumerate(used)}
    return dict(verts=[verts[i] for i in used], faces=[tuple(new[i] for i in f) for f in fs], bones=[vbones[i] for i in used], materials=materials, light=light)
def count(m): return sum(len(f) - 2 for f in m['faces'])
def to_mesh(m, name, order, points=None):
    """The game reads the material number and the light from the texture coordinates."""
    me = bpy.data.meshes.new(name); me.from_pydata(points or m['verts'], [], m['faces'])
    me.uv_layers.new(name='paint').data.foreach_set('uv', [v for c, k in zip(m['materials'], m['light']) for v in (order.index(c), k)]); return me
def simpler(target, order, patterns=True):
    """Simplifies the shapes. Painted patterns, such as the cross on the shield, stay exactly as they are."""
    painted = (lambda f: all(i in keep for i in f)) if patterns else (lambda f: False)
    pattern, shape = pick(painted), pick(lambda f: not painted(f)); names = sorted(set(shape['bones']))
    o = bpy.data.objects.new('simpler', to_mesh(shape, 'simpler', order)); scene.collection.objects.link(o)
    for b in names: o.vertex_groups.new(name=b).add([i for i, x in enumerate(shape['bones']) if x == b], 1, 'REPLACE')
    d = o.modifiers.new('decimate', 'DECIMATE'); d.ratio = (target - count(pattern)) / count(shape)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    bones = [names[max(v.groups, key=lambda x: x.weight).group] for v in me.vertices]; k = len(bones); uv = [u.uv for u in me.uv_layers['paint'].data]
    names = [order[min(len(order) - 1, max(0, round(u[0])))] for u in uv]; fs, materials, light, seen = [], [], [], set()
    for p in me.polygons:  # simplifying can fold two faces onto each other
        if frozenset(p.vertices) in seen: continue
        seen.add(frozenset(p.vertices)); fs.append(tuple(p.vertices)); materials += [names[i] for i in p.loop_indices]; light += [uv[i][1] for i in p.loop_indices]
    if not patterns:  # from afar a shield is just the colour of its team
        cloth = [i for p in fs for i in p]; materials = [TEAM if m in (CREAM, BRASS) and bones[i].startswith(('tab', 'handL')) else m for m, i in zip(materials, cloth)]
    return dict(verts=[v.co.copy() for v in me.vertices] + pattern['verts'], bones=bones + pattern['bones'], faces=fs + [tuple(i + k for i in f) for f in pattern['faces']], materials=materials + pattern['materials'], light=light + pattern['light'])
