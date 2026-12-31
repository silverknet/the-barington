"""How the knight moves. Every pose is one rigid transform per bone, relative to the standing model. Front is -Y."""
import math
from mathutils import Vector as V, Matrix as M, Euler, Quaternion
PELVIS, WAIST, NECK, PLUME = V((0, 0, .9)), V((0, 0, 1.0)), V((0, 0, 1.45)), V((0, .06, 1.9))
def rot(x=0, y=0, z=0): return Euler([math.radians(a) for a in (x, y, z)]).to_matrix().to_4x4()
def about(p, m): return M.Translation(p) @ m @ M.Translation(-V(p))
def axes(z, x):
    z = V(z).normalized(); x = V(x); x = (x - z * x.dot(z)).normalized(); m = M((x, z.cross(x), z)).transposed(); return m.to_4x4()
def carry(p0, z0, x0, p, z, x):
    """The transform that moves a part from its place in the model to a new place and direction."""
    return M.Translation(p) @ axes(z, x) @ axes(z0, x0).inverted() @ M.Translation(-V(p0))
def bend(a, c, l1, l2, pole):
    """Where the knee or elbow ends up."""
    d = c - a; n = min(d.length, (l1 + l2) * .995); u = d.normalized(); p = V(pole); p = (p - u * p.dot(u)).normalized()
    k = (l1 * l1 - l2 * l2 + n * n) / (2 * n); return a + u * k + p * math.sqrt(max(l1 * l1 - k * k, 0)), a + u * n
def solve(p, S):
    """p: what the pose asks for. S: the joints of the standing model. Returns a transform per bone."""
    D = {}; g = lambda k, d=(0, 0, 0): p.get(k, d)
    D['pelvis'] = M.Translation(V(g('shift'))) @ about(PELVIS, rot(*g('pelvis'))); D['chest'] = D['pelvis'] @ about(WAIST, rot(*g('chest')))
    D['head'] = D['chest'] @ about(NECK, rot(*g('head'))); D['plume'] = D['head'] @ about(PLUME, rot(*g('plume')))
    knees = []
    for s, (hip, knee, ankle, toe) in S['legs'].items():
        hip, knee, ankle, toe = V(hip), V(knee), V(ankle), V(toe).normalized(); pitch, yaw = g('pitch' + s, 0), g('yaw' + s, 0)
        turn = rot(z=yaw); fwd = turn @ toe; bow = V(g('knee' + s, fwd)); side = V((0, 0, 1)).cross(fwd); f = M.Rotation(math.radians(pitch), 4, -side) @ turn
        # lifting the heel turns the foot around the toes, lifting the toes turns it around the heel
        pivot = V((toe * (.14 if pitch > 0 else -.06))) - V((0, 0, .1)); at = V(g('foot' + s, ankle)) + (turn @ pivot) - (f @ pivot)
        h = D['pelvis'] @ hip; k, at = bend(h, at, (knee - hip).length, (ankle - knee).length, bow); knees.append(k)
        D['thigh' + s] = carry(hip, knee - hip, toe, h, k - h, bow); D['shin' + s] = carry(knee, ankle - knee, toe, k, at - k, bow); D['foot' + s] = M.Translation(at) @ f @ M.Translation(-ankle)
    for s, (sh, el, wr) in S['arms'].items():
        sh, el, wr = V(sh), V(el), V(wr); out = V((-1 if s == 'R' else 1, 0, 0)); to = V(g('hand' + s, wr)); pole = V(g('elbow' + s, (el - (sh + wr) / 2)))
        e, to = bend(sh, to, (el - sh).length, (wr - el).length, pole); C = D['chest']; n0 = (el - sh).cross(wr - el); n = (e - sh).cross(to - e)
        up = carry(sh, el - sh, n0, sh, e - sh, n); D['upper' + s] = C @ up; D['fore' + s] = C @ carry(el, wr - el, n0, e, to - e, n)
        D['shoulder' + s] = C @ about(sh, Quaternion().slerp(up.to_quaternion(), .5).to_matrix().to_4x4())
        if s == 'R' and 'blade' in p: D['handR'] = C @ carry(wr, S['blade'], S['knuckles'], to, p['blade'], p['knuckles'])
        else: D['hand' + s] = C @ M.Translation(to) @ rot(*g('grip' + s)) @ M.Translation(-wr)
    yaw = lambda m: math.degrees(m.to_euler('ZYX').z)
    def hang(names, parent, angles, sway=()):
        """Cloth: every row hangs from the one above, at its own angle in the world."""
        turn = rot(z=yaw(parent)); above = parent
        for i, b in enumerate(names):
            j = S['cloth'][b]; D[b] = M.Translation(above @ j) @ turn @ rot(angles[i], sway[i] if sway else 0) @ M.Translation(-j); above = D[b]
    hang([f'cape{i}' for i in range(1, 7)], D['chest'], g('cape', [0] * 6), g('sway', ()))
    front = min(k.y for k in knees); push = math.degrees(math.atan2(max(0, -front - .09 + D['pelvis'].translation.y), .45)); wave = g('cloth', (0, 0, 0))
    if 'front' in p: hang(['tabF1', 'tabF2', 'tabF3'], D['pelvis'], p['front']); hang(['tabB1', 'tabB2', 'tabB3'], D['pelvis'], p['back']); return D
    hang(['tabF1', 'tabF2', 'tabF3'], D['pelvis'], [-push * 1.05 + wave[0], -push * .75 + wave[1], -push * .2 + wave[2]])
    back = max(k.y for k in knees); hang(['tabB1', 'tabB2', 'tabB3'], D['pelvis'], [g('trail', 4) + max(0, back) * 40 + w for w in wave]); return D

TAU = math.tau
def walk(t):
    """One full cycle, two steps. The feet stay put on the ground at WALK_SPEED."""
    c = lambda x, n=1: math.cos(TAU * n * (t - x)); p = {}; REACH, ON = .29, .6
    for s, off in (('L', 0.0), ('R', .5)):
        q = (t + off) % 1; x = .125 if s == 'L' else -.125
        if q < ON:
            u = q / ON; y = -REACH + 2 * REACH * u; z = 0; pitch = -16 * max(0, 1 - u / .16) + 42 * max(0, (u - .62) / .38) ** 1.6
        else:
            u = (q - ON) / (1 - ON); e = u * u * (3 - 2 * u); y = REACH - 2 * REACH * e; z = .085 * math.sin(math.pi * u) ** 1.2; pitch = 42 + (-16 - 42) * min(1, u * 1.25) ** .8
        p['foot' + s] = (x, y, .1 + z); p['pitch' + s] = pitch; p['yaw' + s] = 8 if s == 'L' else -20
    p.update(shift=(.022 * c(.3), 0, -.062 - .018 * c(.05, 2)), pelvis=(3, -3 * c(.3), -7 * c(0)), chest=(4 + 1.2 * c(.1, 2), 3 * c(.3), 13 * c(.02)), head=(-5 - 1.5 * c(.14, 2), 0, -6 * c(.02)))
    p.update(plume=(4 + 5 * c(.2, 2), 0, 0), handR=(-.425, -.13 - .1 * c(.02), 1.035 + .02 * c(.1)), gripR=(-8 * c(.06) - 4, 0, 3 * c(0)), handL=(.36, -.2 + .045 * c(.02), 1.06 + .012 * c(.16, 2)), gripL=(3 * c(.1), 0, 4 * c(.02)))
    p.update(cape=[8 + i * 2.2 + (2 + i * 1.3) * c(.12 + i * .055, 2) for i in range(6)], sway=[(1 + i * .5) * c(.35 + i * .06) for i in range(6)], cloth=[-2 + (1 + i * 2.5) * c(.2 + i * .06, 2) for i in range(3)], trail=9); return p
WALK_SECONDS = 25 / 30; WALK_SPEED = 2 * .29 / (.6 * WALK_SECONDS)
def idle(t):
    c = lambda x, n=1: math.cos(TAU * n * (t - x)); b = c(0, 2)
    return dict(shift=(.012 * c(.2), 0, -.012 + .004 * b), pelvis=(0, 0, 1.5 * c(.2)), chest=(1.2 * b, 0, 2 * c(.25)), head=(1.5 * c(.1, 2), 0, 13 * c(.4)), plume=(2 * c(.2, 2), 0, 0), handR=(-.425, -.16, 1.03 + .008 * b), gripR=(2.5 * c(.1, 2), 0, 2 * c(.3)), handL=(.36, -.2, 1.06 + .008 * b),
        cape=[1 + (.4 + i * .55) * c(.1 + i * .07, 2) for i in range(6)], sway=[(.3 + i * .35) * c(.3 + i * .06) for i in range(6)], cloth=[(.5 + i) * c(.2 + i * .1, 2) for i in range(3)])
IDLE_SECONDS = 3.2
def curve(keys, t):
    """A smooth line through the keys, at rest at both ends."""
    ts = [k[0] for k in keys]; vs = [k[1] if isinstance(k[1], (tuple, list)) else (k[1],) for k in keys]; i = max(0, min(len(ts) - 2, sum(x <= t for x in ts) - 1))
    slope = lambda j, a: 0 if j in (0, len(ts) - 1) else (vs[j + 1][a] - vs[j - 1][a]) / (ts[j + 1] - ts[j - 1])
    h = ts[i + 1] - ts[i]; u = (t - ts[i]) / h; out = []
    for a in range(len(vs[0])): out.append((2 * u ** 3 - 3 * u * u + 1) * vs[i][a] + (u ** 3 - 2 * u * u + u) * h * slope(i, a) + (3 * u * u - 2 * u ** 3) * vs[i + 1][a] + (u ** 3 - u * u) * h * slope(i + 1, a))
    return out if isinstance(keys[0][1], (tuple, list)) else out[0]
def swing(S):
    b0, k0 = tuple(S['blade']), tuple(S['knuckles'])
    keys = dict(
        shift=[(0, (0, 0, -.01)), (.3, (-.02, .05, -.04)), (.46, (.02, -.12, -.075)), (.6, (.03, -.15, -.09)), (1, (0, 0, -.01))],
        pelvis=[(0, (0, 0, 0)), (.3, (-2, 0, -14)), (.5, (5, 0, 12)), (.62, (5, 0, 15)), (1, (0, 0, 0))], chest=[(0, (0, 0, 0)), (.3, (-9, 0, -26)), (.48, (12, 0, 20)), (.62, (15, 0, 27)), (1, (0, 0, 0))],
        head=[(0, (0, 0, 0)), (.3, (4, 0, 32)), (.5, (-10, 0, -22)), (.62, (-10, 0, -30)), (1, (0, 0, 0))], plume=[(0, (0, 0, 0)), (.3, (-8, 0, 0)), (.48, (12, 0, 0)), (.62, (-10, 0, 0)), (.8, (5, 0, 0)), (1, (0, 0, 0))],
        handR=[(0, (-.425, -.16, 1.03)), (.16, (-.46, -.06, 1.3)), (.3, (-.34, .06, 1.66)), (.42, (-.2, -.36, 1.5)), (.5, (.02, -.44, 1.14)), (.62, (.13, -.33, .98)), (1, (-.425, -.16, 1.03))],
        elbowR=[(0, (-.066, .152, -.09)), (.3, (-.9, .1, .1)), (.45, (-.8, 0, .1)), (.62, (-.5, -.1, -.3)), (1, (-.066, .152, -.09))],
        blade=[(0, b0), (.16, (-.25, .2, .95)), (.3, (.1, .8, .6)), (.4, (-.05, -.3, .95)), (.46, (.1, -.95, .25)), (.53, (.5, -.75, -.4)), (.64, (.8, -.25, -.55)), (.82, (.1, -.75, .3)), (1, b0)],
        knuckles=[(0, k0), (.16, (0, -.9, .1)), (.3, (0, -.6, .8)), (.4, (.1, -.9, -.2)), (.46, (.25, -.2, -.95)), (.53, (.6, .1, -.8)), (.64, (.5, .6, -.5)), (.82, (.3, -.4, -.8)), (1, k0)],
        handL=[(0, (.36, -.2, 1.06)), (.3, (.3, -.3, 1.14)), (.5, (.43, -.1, 1.08)), (.62, (.44, -.08, 1.06)), (1, (.36, -.2, 1.06))], gripL=[(0, (0, 0, 0)), (.3, (0, 0, -12)), (.55, (0, 0, 30)), (1, (0, 0, 0))],
        footL=[(0, (.145, -.05, .1)), (.24, (.145, -.05, .1)), (.36, (.15, -.24, .19)), (.46, (.155, -.42, .1)), (.7, (.155, -.42, .1)), (.85, (.15, -.2, .15)), (1, (.145, -.05, .1))], pitchL=[(0, 0.), (.24, 0.), (.38, -14.), (.47, 0.), (1, 0.)],
        footR=[(0, (-.175, .07, .1)), (1, (-.175, .07, .1))], pitchR=[(0, 0.), (.3, 0.), (.5, 26.), (.66, 28.), (1, 0.)])
    def pose(t):
        p = {k: curve(v, t) for k, v in keys.items()}
        p['footL'][2] = max(.1, p['footL'][2])
        p['cape'] = [curve([(0, 1.), (.3, 3. + i), (.52, 9. + i * 3.5), (.72, 13. - i * 2), (1, 1.)], max(0, min(1, t - i * .02))) for i in range(6)]; p['sway'] = [curve([(0, 0.), (.32, 3. + i), (.58, -4. - i * 1.5), (1, 0.)], max(0, t - i * .02)) for i in range(6)]
        p['cloth'] = [curve([(0, 0.), (.3, 5.), (.5, -10. - i * 5), (.7, 4. + i * 3), (1, 0.)], t) for i in range(3)]; return p
    return pose
SWING_SECONDS = 1.1
# the moment the blade arrives, from 0 to 1
SWING_LANDS = .5

def keyed(keys): return lambda t: {k: curve(v, t) for k, v in keys.items()}
def struck(S):
    """Knocked back, then ready again."""
    wrist, shield = S['arms']['R'][2], S['arms']['L'][2]
    return keyed(dict(shift=[(0, (0, 0, -.01)), (.25, (.01, .11, -.06)), (.5, (0, .07, -.04)), (1, (0, 0, -.01))], pelvis=[(0, (0, 0, 0)), (.25, (-6, 0, 8)), (1, (0, 0, 0))], chest=[(0, (0, 0, 0)), (.22, (-15, 4, 16)), (.55, (3, 0, 4)), (1, (0, 0, 0))],
        head=[(0, (0, 0, 0)), (.2, (-14, 0, 14)), (.5, (6, 0, -4)), (1, (0, 0, 0))], plume=[(0, (0, 0, 0)), (.3, (18, 0, 0)), (.6, (-8, 0, 0)), (1, (0, 0, 0))], handR=[(0, wrist), (.28, (-.52, -.05, 1.12)), (1, wrist)], gripR=[(0, (0, 0, 0)), (.3, (12, 0, 14)), (1, (0, 0, 0))],
        handL=[(0, shield), (.25, (.3, -.26, 1.2)), (1, shield)], gripL=[(0, (0, 0, 0)), (.25, (-8, 0, -14)), (1, (0, 0, 0))], footR=[(0, (-.175, .07, .1)), (.12, (-.18, .14, .15)), (.28, (-.18, .26, .1)), (.6, (-.18, .26, .1)), (.8, (-.18, .15, .14)), (1, (-.175, .07, .1))],
        cape=[(0, (1,) * 6), (.25, (-2, -4, -6, -8, -10, -12)), (.55, (8, 10, 12, 14, 16, 18)), (1, (1,) * 6)], cloth=[(0, (0, 0, 0)), (.25, (-8, -14, -20)), (.55, (4, 6, 9)), (1, (0, 0, 0))]))
def fall(S):
    """Knees give way, then flat on the back."""
    wrist, shield = S['arms']['R'][2], S['arms']['L'][2]; flat = -88
    return keyed(dict(shift=[(0, (0, 0, -.01)), (.18, (.01, .09, -.09)), (.42, (.03, .3, -.4)), (.62, (.05, .52, -.735)), (.7, (.05, .54, -.715)), (.8, (.05, .54, -.735)), (1, (.05, .54, -.735))],
        pelvis=[(0, (0, 0, 0)), (.18, (-10, 0, 8)), (.42, (-38, 3, 10)), (.62, (flat, 4, 12)), (1, (flat, 4, 12))], chest=[(0, (0, 0, 0)), (.18, (-14, 5, 14)), (.42, (12, 0, 6)), (.62, (4, 0, 0)), (.7, (-3, 0, 0)), (1, (0, 0, 0))], head=[(0, (0, 0, 0)), (.2, (-18, 0, 18)), (.45, (26, 0, 0)), (.64, (-6, 0, 10)), (.74, (6, 0, 16)), (1, (0, 0, 22))],
        plume=[(0, (0, 0, 0)), (.3, (20, 0, 0)), (.65, (-30, 0, 0)), (1, (-24, 0, 12))], handR=[(0, wrist), (.2, (-.55, -.12, 1.22)), (.45, (-.62, -.12, 1.42)), (.64, (-.68, .1, 1.34)), (1, (-.68, .1, 1.32))], elbowR=[(0, (-.066, .152, -.09)), (.45, (-.4, .5, -.3)), (1, (-.3, .6, -.4))],
        gripR=[(0, (0, 0, 0)), (.3, (20, 10, 30)), (.62, (62, -8, 60)), (1, (62, -8, 60))], handL=[(0, shield), (.25, (.42, -.24, 1.22)), (.62, (.58, -.12, 1.16)), (1, (.58, -.1, 1.16))], gripL=[(0, (0, 0, 0)), (.3, (-14, 0, 10)), (.62, (-8, 0, 22)), (1, (-4, 0, 24))],
        footL=[(0, (.145, -.05, .1)), (.3, (.15, -.1, .1)), (.62, (.2, -.2, .1)), (1, (.22, -.27, .1))], pitchL=[(0, 0.), (.4, -8.), (.64, -42.), (1, -58.)], footR=[(0, (-.175, .07, .1)), (.14, (-.18, .16, .13)), (.26, (-.18, .22, .1)), (.62, (-.16, .02, .1)), (1, (-.15, -.02, .1))], pitchR=[(0, 0.), (.4, 14.), (.64, -14.), (1, -20.)],
        kneeL=[(0, (.22, -1, 0)), (.4, (.2, -1, .5)), (.62, (.3, -.2, 1)), (1, (.4, -.1, 1))], kneeR=[(0, (-.5, -1, 0)), (.4, (-.4, -1, .5)), (.62, (-.4, -.2, 1)), (1, (-.5, -.1, 1))],
        cape=[(0, (1,) * 6), (.3, (8, 12, 16, 20, 24, 28)), (.5, (-20, -26, -30, -34, -36, -38)), (.62, (-80, -84, -86, -88, -88, -88)), (1, (-82, -86, -88, -89, -89, -89))],
        front=[(0, (0, 0, 0)), (.3, (-14, -18, -24)), (.5, (-60, -66, -74)), (.64, (-92, -84, -78)), (1, (-88, -82, -74))], back=[(0, (4, 4, 4)), (.4, (-30, -34, -40)), (.62, (-84, -86, -88)), (1, (-84, -86, -88))]))

def movements(S):
    """name: (pose at 0 to 1, seconds, does it repeat)"""
    return dict(ready=(idle, IDLE_SECONDS, True), walk=(walk, WALK_SECONDS, True), swing=(swing(S), SWING_SECONDS, False), struck=(struck(S), .6, False), fall=(fall(S), 1.5, False))
