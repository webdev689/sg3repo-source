"""The weapons' own moves and where each is worn: the folding blade's draw and holster from its clamp on the left hip
(`HIP`), the photon rifle's from its sling across the back (`BACK`); each holster is its draw played backward.

A move is a function (frame, view, yaw) -> (pose, gear), as every move of the forge's (moves.py adds these). Beside
the forge's own gear (`right`, `left`, `fist`) a frame says where each weapon is, so one layer a place can show or
hide it: `blade` 'hip', 'folded' (with `fold`, see folding_blade.py) or 'drawn'; `rifle` 'back' or 'hand'.
Points and ways are in body space: the ground under the body, +X its left, -Y ahead, +Z up; a worn place is in the
body's rest space, riding its joint."""
import math

from mathx import Matrix, Vector
import keyed
import posing
import rifle
import rig

# worn: (the joint it rides, its grip's middle, the way its business end runs, its flat's way), as a held weapon's
# frame: the grip at the origin, the business end +Z, the edge or the belly +X. The hilt stands in the belt's clamp
# on the left hip (the outfit's: a jaw of two rings round one axis, open to the front), its emitter up at the belt,
# its guard resting on the jaw's upper ring, the grip hanging down the hip, the edge to the front; the rifle lies
# across the back, its grip at the small of the back, its muzzle up past the right shoulder, its belly toward the
# right hip
CLAMP = {'man': (0.189, -0.059, 0.050), 'woman': (0.197, -0.069, 0.050)}   # the jaw's middle from the pelvis joint
CLAMP_AT = 0.014   # the jaw's middle up the hilt from the grip's middle: the guard's foot 4 mm over the upper ring
# the hilt's foot out from the body and back, degrees, turned about the jaw's middle from upright: hung straight the
# grip lies in the hip. From 14 out and 5 back it lies 1 cm clear of the bare body in every standing move it is worn
# in; a step more each way leaves room for the suit over the hip
HIP_LEAN = (16.0, 10.0)


def hip(body='man'):
    """The hilt's worn place on `body` ('man' or 'woman'): in the clamp the outfit hangs on its belt."""
    R = Matrix.Rotation(math.radians(HIP_LEAN[1]), 3, 'X') @ Matrix.Rotation(math.radians(-HIP_LEAN[0]), 3, 'Y')
    way, flat = R @ Vector((0.0, 0.0, 1.0)), R @ Vector((0.0, -1.0, 0.0))
    at = rig.rest('pelvis') + Vector(CLAMP[body]) - way * CLAMP_AT
    return ('pelvis', tuple(round(c, 4) for c in at), tuple(round(c, 4) for c in way),
            tuple(round(c, 4) for c in flat))


HIP = hip('man')
# the rifle's sling place, upright, and how far its butt is leant out from the back about the muzzle (degrees): the
# least lean that lies 1 cm clear of the outfit over the back in every standing move it is worn in
SLING = ('chest', (0.0, 0.16, 1.00), (-0.5, 0.0, 0.866), (-0.866, 0.0, -0.5))
BACK_LEAN = 8.0
MUZZLE_RUN = 0.69   # the muzzle up the rifle from its grip


def back():
    """The rifle's worn place across the back."""
    joint, at, way, flat = SLING
    R = Matrix.Rotation(math.radians(BACK_LEAN), 3, 'X')
    top = Vector(at) + Vector(way) * MUZZLE_RUN
    at = top + R @ (Vector(at) - top)
    return (joint, tuple(round(c, 4) for c in at), tuple(round(c, 4) for c in R @ Vector(way)),
            tuple(round(c, 4) for c in R @ Vector(flat)))


BACK = back()


def hold_frame(hold):
    """A worn place's frame in body rest space."""
    _, at, way, flat = hold
    z = Vector(way).normalized()
    x = Vector(flat)
    x = (x - x.project(z)).normalized()
    m = Matrix((x, z.cross(x), z)).transposed().to_4x4()
    m.translation = Vector(at)
    return m


def worn(p, hold):
    """A worn place's frame in the world, for pose `p`: riding its joint."""
    j = hold[0]
    return p.world()[j] @ Matrix.Translation(-Vector(rig.rest(j))) @ hold_frame(hold)


def clamp(body='man'):
    """Where the belt's clamp holds the hilt, for the outfit: the joint, the jaw's middle from it and in body rest
    space, the hilt's way up through it, and its lean from upright (degrees: the foot out, the foot back)."""
    joint, at, way, _ = hip(body)
    mid = Vector(at) + Vector(way) * CLAMP_AT
    return {'joint': joint, 'from_joint': tuple(round(c, 4) for c in mid - rig.rest(joint)),
            'at': tuple(round(c, 4) for c in mid), 'way': way, 'lean_out_back_deg': HIP_LEAN}


def _body(p, w):
    return posing.root_matrix(p).inverted() @ Vector(w)


def _way(p, w):
    return posing.root_matrix(p).inverted().to_3x3() @ Vector(w)


def _blend(a, b, k):
    """Pose `a`'s joint turns `1 - k` of the way to `b`'s, set on the ground: the trunk and legs of one stance easing
    into another's."""
    rot = {}
    for j in set(a.rot) | set(b.rot):
        ra, rb = a.rot.get(j, (0, 0, 0)), b.rot.get(j, (0, 0, 0))
        rot[j] = tuple(x + (y - x) * k for x, y in zip(ra, rb))
    with posing.adjusted({}):
        return posing.stance(rot, a.yaw + (b.yaw - a.yaw) * k)


def _turned(p, chest):
    """`p` with its chest turned and leant a little more (degrees, its own axes), the spine taking half."""
    if chest:
        for j, share in (('chest', 1.0), ('spine', 0.5)):
            r = p.rot.get(j, (0, 0, 0))
            p.rot[j] = tuple(x + y * share for x, y in zip(r, chest))
    return p


# ---- the blade

DRAW_FRAMES = 8
# each frame's chest, turned toward the left hip as the right hand reaches across and back as the blade comes up
DRAW_CHEST = [(6, 0, 14), (8, 0, 18), (5, 0, 12), (2, 0, 6), (1, 0, 3), (0, 0, 1), (0, 0, 0), None]
# the hilt in the right fist, frames 2 to 6: (the fist's middle, the blade's line, the edge's way, the elbow's pole);
# pulled forward out of the clamp's open jaw with its emitter up, raised before the belly as the blade comes out, then
# tipped forward and lowered into the carry, the edge turning from the front to the ground
DRAW_KEYS = {2: ((0.12, -0.22, 1.08), (-0.15, -0.30, 0.94), (0.0, -0.95, -0.30), (-1.0, 0.2, -0.6)),
             3: ((-0.02, -0.32, 1.12), (-0.05, -0.45, 0.89), (0.1, -0.89, -0.45), (-1.0, 0.4, -0.5)),
             4: ((-0.14, -0.34, 1.05), (-0.15, -0.75, 0.64), (0.3, -0.6, -0.75), (-1.0, 0.5, -0.4)),
             5: ((-0.25, -0.31, 0.93), (-0.16, -0.95, 0.27), (0.5, -0.1, -0.86), (-1.0, 0.6, -0.3)),
             6: ((-0.29, -0.29, 0.88), (-0.17, -0.985, 0.17), (0.5, -0.1, -0.86), (-1.0, 0.6, -0.3))}
# the blade's state through the draw: (unfolded, lit); its segments out as it rises, then lit as it settles
DRAW_FOLD = [(0.0, 0.0), (0.0, 0.0), (0.0, 0.0), (0.3, 0.0), (0.7, 0.0), (1.0, 0.0), (1.0, 0.55), (1.0, 1.0)]
REACH_SHARE = 0.6   # frame 0: the hand this share of the way from where it hangs to the hilt
HIP_POLE = (-1.0, 0.3, -0.6)


def _blade_ways(p, key):
    fist, line, edge, pole = key
    line = Vector(line).normalized()
    edge = Vector(edge)
    edge = (edge - edge.project(line)).normalized()
    return fist, line, edge, pole


def blade_draw(frame, view, yaw):
    """The folding blade drawn from the left hip into the carry: frame 0 the hand reaching, 1 on the hilt, 2 pulled
    out, 3 to 5 up and unfolding, 6 lighting, 7 the carry."""
    if frame == DRAW_FRAMES - 1:
        p, gear = keyed.carry_idle(0, view, yaw)
        return p, {**gear, 'blade': 'drawn', 'fold': (1.0, 1.0)}
    p, _ = keyed.idle(0, view, yaw)
    _turned(p, DRAW_CHEST[frame])
    fold = DRAW_FOLD[frame]
    if frame <= 1:
        H = worn(p, HIP)
        at, line = _body(p, H.translation), _way(p, posing.column(H, 2))
        if frame == 0:   # the open hand on its way across the belly
            W = p.world()
            hand = _body(p, W['hand_R'].translation)
            target = hand + (at - hand) * REACH_SHARE
            posing.grip(p, 'R', tuple(target), tuple(line), HIP_POLE)
            return p, {'fist': {'L': False, 'R': False}, 'blade': 'hip', 'fold': fold}
        at_w, _, _ = posing.grip(p, 'R', tuple(at), tuple(line), HIP_POLE)
        M = H.copy()
        M.translation = at_w   # where the fist closed: on the clamp, or as near as the arm reaches
        return p, {'right': M, 'fist': {'L': False, 'R': True}, 'blade': 'folded', 'fold': fold}
    fist, line, edge, pole = _blade_ways(p, DRAW_KEYS[frame])
    at_w, line_w, _ = posing.grip(p, 'R', fist, tuple(line), pole)
    M = posing.frame_matrix(at_w, line_w, posing.root_matrix(p).to_3x3() @ edge)
    return p, {'right': M, 'fist': {'L': False, 'R': True}, 'blade': 'folded', 'fold': fold}


def blade_holster(frame, view, yaw):
    """The draw played backward: the element dark from the point to the guard, the blade folding as it is lowered to
    the hip and clamped."""
    return blade_draw(DRAW_FRAMES - 1 - frame, view, yaw)


# ---- the rifle

RIFLE_FRAMES = 5
# the rifle in the right fist, frames 2 and 3: (grip, the muzzle's way, the top's way): swung round the right side,
# muzzle up, its top to the body; then up across the body, the left hand coming to the shroud
RIFLE_KEYS = {2: ((-0.30, 0.00, 1.06), (-0.12, 0.20, 0.97), (1.0, 0.0, 0.1)),
              3: ((-0.17, -0.27, 1.10), (0.38, -0.22, 0.90), (0.15, 1.0, 0.0))}
RIFLE_STANCE = [0.0, 0.1, 0.4, 0.8, 1.0]   # the share of the way from the stand to the ready's stance
BACK_POLE = (-1.0, 0.6, -0.3)


def rifle_draw(frame, view, yaw):
    """The photon rifle drawn from the back to port arms: frame 0 the hand reaching back, 1 on the grip, 2 swung round
    the right side, 3 across the body, the left hand taking the shroud, 4 the ready."""
    if frame == RIFLE_FRAMES - 1:
        p, gear = rifle.ready(0, view, yaw)
        return p, {**gear, 'rifle': 'hand'}
    stand, _ = keyed.idle(0, view, yaw)
    ready = rifle.stance(rifle.READY, yaw)
    p = _blend(stand, ready, RIFLE_STANCE[frame])
    for j in ('clav_L', 'uarm_L', 'farm_L', 'hand_L', 'clav_R', 'uarm_R', 'farm_R', 'hand_R'):   # the stand's arms
        if j in stand.rot:
            p.rot[j] = stand.rot[j]
    if frame <= 1:
        B = worn(p, BACK)
        at = _body(p, B.translation)
        belly = _way(p, posing.column(B, 0))
        aim = _way(p, posing.column(B, 2))
        r = math.radians(rifle.RAKE)
        up_grip = -belly * math.cos(r) + aim * math.sin(r)
        if frame == 0:
            W = p.world()
            hand = _body(p, W['hand_R'].translation)
            posing.grip(p, 'R', tuple(hand + (at - hand) * REACH_SHARE), tuple(up_grip), BACK_POLE)
            return p, {'fist': {'L': False, 'R': False}, 'rifle': 'back'}
        at_w, _, _ = posing.grip(p, 'R', tuple(at), tuple(up_grip), BACK_POLE, knuckles=tuple(aim))
        M = B.copy()
        M.translation = at_w
        return p, {'right': M, 'left': M.copy(), 'fist': {'L': False, 'R': True}, 'rifle': 'hand'}
    M = rifle.rifle_at(p, *RIFLE_KEYS[frame])
    fists = {'L': False, 'R': True}
    if frame == 3:
        rifle.hold_forestock(p, M, port=True)
        fists['L'] = True
    return p, {'right': M, 'left': M.copy(), 'fist': fists, 'rifle': 'hand'}


def rifle_holster(frame, view, yaw):
    """The draw played backward: from port arms round the right side onto the back."""
    return rifle_draw(RIFLE_FRAMES - 1 - frame, view, yaw)


MOVES = {'blade_draw': (blade_draw, DRAW_FRAMES), 'blade_holster': (blade_holster, DRAW_FRAMES),
         'rifle_draw': (rifle_draw, RIFLE_FRAMES), 'rifle_holster': (rifle_holster, RIFLE_FRAMES)}
