"""The rifle's moves, keyed in body space, the same in every view: carried at port arms (`ready`, `walk`, `run`), fired
from the shoulder again and again while the trigger is held (`shot`: frames 2 to 5 go round), and reloaded, the left
hand drawing the spent cell off and seating a full one from the left hip (`reload`); the shot and the reload walking.

A key is the rifle's grip, the way its muzzle points and the way its top faces; the right fist is solved onto the grip
and the left onto the forestock. The gear's `right` is the rifle's frame (grip at the origin, muzzle along +Z, belly
along +X), `left` the cell's while the left hand holds it, `flash` the muzzle flash's on a frame a shot leaves on.
The rifle model must put `MUZZLE`, `FORESTOCK`, `BUTT` and the cell's `CELL_AT` where the hands meet them."""
import math

from mathx import Matrix, Quaternion, Vector
import blade
import keyed
import posing
import rig

RAKE = 14.0   # degrees the grip is raked back from square to the barrel
BORE = 0.088   # the bore over the grip (-X in the rifle's frame)
MUZZLE = (-BORE, 0.0, 0.69)
FORESTOCK = (-BORE + 0.035, 0.0, 0.43)   # under the barrel, where the left fist holds it
BUTT = (-(BORE - 0.069), 0.0, -0.330)   # the butt plate's middle, set to the shoulder aimed
CELL_AT, CELL_R = (0.176, -0.012), 0.055   # the cell's middle up the rifle and toward its belly, and its radius
POLE_R, POLE_L = (-1.0, 0.4, -0.6), (1.0, 0.4, -0.6)
FISTS = {'L': True, 'R': True}

# the stances: an alert stand, the left foot a little ahead; bladed to the shot, the right shoulder back and the cheek
# down on the stock
READY = {'pelvis': (0, 0, -6), 'spine': (4, 0, -2), 'chest': (2, 0, -6), 'neck': (4, 0, 4), 'head': (-6, 2, 4),
         'thigh_L': (-10, -6, -8), 'shin_L': (8, 0, 0), 'foot_L': (2, 0, 8),
         'thigh_R': (8, 8, 12), 'shin_R': (10, 0, 0), 'foot_R': (2, 0, -10)}
AIM = {'pelvis': (0, 0, -16), 'spine': (6, 0, -10), 'chest': (4, 0, -16), 'neck': (10, 0, 18), 'head': (2, 10, 20),
       'thigh_L': (-20, -8, -14), 'shin_L': (14, 0, 0), 'foot_L': (6, 0, 12),
       'thigh_R': (14, 10, 22), 'shin_R': (12, 0, 0), 'foot_R': (2, 0, -16), 'clav_R': (0, 0, 6)}
# port arms: the right fist low before the right hip, the muzzle up past the left shoulder and a little ahead, the top
# toward the chest
PORT = ((-0.13, -0.24, 1.04), (0.55, -0.22, 0.81), (0.0, 1.0, -0.1))
RIFLE_SWAY = (0.0, 0.0, -0.03, 0.0)   # its sway through the walk: out ahead on a stride, never back
WALK_LIFT = (0.0, 0.015, 0.0, 0.015)   # and its rise on each passing step
AIM_WAY = (0.08, -1.0, 0.0)   # the aim, a little across the body so the barrel is never quite end on
POCKET = (0.05, -0.07, -0.02)   # the butt's place in the chest's frame from the right shoulder: in, ahead, down
# the fire: brought down toward the aim, then held in the shoulder: (None, the muzzle's rise in degrees, how far it is
# thrust back in metres), its grip following from the pocket. Frames 2 to 5 fire twice and go round
SHOT = [((-0.16, -0.37, 1.22), (0.22, -0.90, 0.38), (0.0, -0.4, 1.0)), (None, 0.5, 0.0), (None, 1.5, 0.012),
        (None, 3.5, 0.028), (None, 1.0, 0.010), (None, 3.0, 0.024)]
SHOT_LEAN = [2, 6, 5, 3, 5, 3]   # the chest leant into the fire, degrees, rocked a little by each kick
FIRES = (2, 4)   # the frames a shot leaves on
# the reload: across the body on the right fist, the muzzle up toward the left shoulder and well out ahead, the belly
# down so the cell hangs where the left hand finds it; where the cell is, frame by frame: seated (None), its middle
# moved off its seat (body space, metres: to the left, ahead, up), or at the left hip where a full one is taken
RELOAD = ((-0.13, -0.27, 1.06), (0.66, -0.52, 0.54), (0.0, 0.15, 1.0))
POUCH = (0.25, -0.13, 0.99)
CELL = [None, None, (0.05, 0.0, -0.13), 'pouch', (0.02, 0.0, -0.07), None]
RELOAD_LIFT = [0.0, 0.0, 0.01, 0.01, 0.0, 0.03]
FORE_SLIDE = (0.0, -0.03, -0.06, -0.09)   # how far back along the forestock the left fist may slide to reach it
STRAIGHTEN = 6   # rounds of turning the left fist onto its forearm and solving the arm again


def stance(extra, yaw, lean=0.0):
    rot = dict(extra)
    c = rot.get('chest', (0, 0, 0))
    rot['chest'] = (c[0] + lean, c[1], c[2])
    with posing.adjusted({}):
        return posing.stance(rot, yaw)


def _ways(aim, top):
    aim = Vector(aim).normalized()
    top = Vector(top)
    return aim, (top - top.project(aim)).normalized()


def to_body(p, w):
    """A world point in body space."""
    return posing.root_matrix(p).inverted() @ Vector(w)


def rifle_at(p, at, aim, top, pole=POLE_R):
    """The rifle with its grip at `at` (body space), its muzzle along `aim` and its top toward `top`, as the gear's
    frame; the right fist closed round its grip, the grip held where the fist holds it."""
    aim, top = _ways(aim, top)
    r = math.radians(RAKE)
    up_grip = top * math.cos(r) + aim * math.sin(r)   # up the raked grip, toward the barrel
    at_w, _, _ = posing.grip(p, 'R', tuple(at), tuple(up_grip), pole, knuckles=tuple(aim))
    rot = posing.root_matrix(p).to_3x3()
    return posing.frame_matrix(at_w, rot @ aim, rot @ -top)


def hold_forestock(p, M, port=False):
    """The left fist on the forestock, its wrist under it: as far out along it as the arm reaches. At port arms the
    fist turns about the forestock onto its forearm's line, so the wrist does not fold back."""
    rot = posing.root_matrix(p).inverted().to_3x3()
    aim, belly = posing.column(M, 2), posing.column(M, 0)
    shoulder = p.world()['uarm_L'].translation
    for back in FORE_SLIDE:
        at = M @ (Vector(FORESTOCK) + Vector((0.0, 0.0, back)))
        if (at + belly * posing.FIST - shoulder).length <= rig.reach('L'):
            break
    knuckles, haft = rot @ -belly, rot @ aim
    for _ in range(STRAIGHTEN if port else 1):
        posing.grip(p, 'L', tuple(to_body(p, at)), tuple(haft), POLE_L, knuckles=tuple(knuckles))
        W = p.world()
        fore = rot @ (W['hand_L'].translation - W['farm_L'].translation)
        fore -= fore.project(haft)
        if fore.length < 1e-6:
            break
        knuckles = fore.normalized()
    return at


def flash(M, yaw):
    """The flash's place: a little out ahead of the muzzle, turned with the body to face the camera."""
    at = M @ Vector(MUZZLE) + posing.column(M, 2) * 0.06
    return Matrix.Translation(at) @ Matrix.Rotation(math.radians(yaw), 4, 'Z')


def _on_chest(p, key, yaw):
    """A hold (grip, muzzle's way, top's way, body space) carried by the chest: where it sits on the standing chest
    (`READY`), laid on `p`'s, its ways turned as the chest turns."""
    q = stance(READY, yaw)
    Rp, Rq = posing.root_matrix(p), posing.root_matrix(q)
    move = Rp.inverted() @ p.world()['chest'] @ q.world()['chest'].inverted() @ Rq
    at, aim, top = key
    rot = move.to_quaternion().to_matrix()
    return tuple(move @ Vector(at)), tuple(rot @ Vector(aim)), tuple(rot @ Vector(top))


def ready(frame, view, yaw):
    """At port arms, standing alert."""
    p = stance(READY, yaw)
    M = rifle_at(p, *PORT)
    hold_forestock(p, M, port=True)
    return p, {'right': M, 'fist': dict(FISTS)}


def walk(frame, view, yaw):
    """Walking at port arms, the rifle carried on the chest as it turns with the stride."""
    p = stance(keyed.walk_legs(frame), yaw)
    (x, y, z), aim, top = PORT
    M = rifle_at(p, *_on_chest(p, ((x, y + RIFLE_SWAY[frame], z + WALK_LIFT[frame]), aim, top), yaw))
    hold_forestock(p, M, port=True)
    return p, {'right': M, 'fist': dict(FISTS)}


# the sprint at port arms: the shoulders kept square, so the rifle across the chest rides the stride and never swings
# with it. Each frame's chest keeps this share of its own roll and twist off the sprint's mean, the rest taken out at
# the spine; the head keeps its captured gaze. The rifle rides higher on the chest than at the ready, clear of the knees
RUN_SWAY = 0.35
RUN_PORT = ((-0.13, -0.28, 1.26), PORT[1], PORT[2])
RUN_FRAMES = 4
_RUN_MEAN = []


def _run_mean():
    """The captured sprint's chest (body space), its turns averaged over the sprint's frames."""
    if not _RUN_MEAN:
        qs = []
        for f in range(RUN_FRAMES):
            p = posing.captured('run', f, 0.0)
            q = (posing.root_matrix(p).to_3x3().inverted() @ p.world()['chest'].to_3x3()).to_quaternion()
            qs.append(q if not qs or q.dot(qs[0]) >= 0 else -q)
        _RUN_MEAN.append(Quaternion(tuple(sum(q[i] for q in qs) for i in range(4))).normalized())
    return _RUN_MEAN[0]


def _squared(p, keep=RUN_SWAY):
    """`p`'s chest brought `1 - keep` of the way to the sprint's mean, turned at the spine, the head's gaze kept."""
    W = p.world()
    R = posing.root_matrix(p).to_3x3()
    chest = (R.inverted() @ W['chest'].to_3x3()).to_quaternion()
    mean = _run_mean()
    target = mean.slerp(chest if chest.dot(mean) >= 0 else -chest, keep)
    turn = R @ (target @ chest.inverted()).to_matrix() @ R.inverted()
    head = W['head'].to_3x3()
    p.quat['spine'] = (W['pelvis'].to_3x3().inverted() @ turn @ W['spine'].to_3x3()).to_quaternion()
    p.quat['head'] = (p.world()['neck'].to_3x3().inverted() @ head).to_quaternion()
    return p


def run(frame, view, yaw):
    """Sprinting at port arms, the shoulders square."""
    p = _squared(posing.captured('run', frame, yaw))
    M = rifle_at(p, *_on_chest(p, RUN_PORT, yaw))
    hold_forestock(p, M, port=True)
    return p, {'right': M, 'fist': dict(FISTS)}


def _raised(aim, top, deg):
    """The muzzle raised `deg` degrees about the rifle's own across."""
    aim, top = _ways(aim, top)
    R = Matrix.Rotation(math.radians(deg), 3, aim.cross(top))
    return R @ aim, R @ top


def aimed(p, raise_deg, back):
    """The grip, muzzle and top aimed: the butt in the right shoulder's pocket, the muzzle `raise_deg` up, thrust back
    `back` metres by the kick."""
    aim, top = _raised(AIM_WAY, (0.0, 0.0, 1.0), raise_deg)
    W = p.world()
    butt = to_body(p, W['uarm_R'].translation + W['chest'].to_3x3() @ Vector(POCKET)) - aim * back
    bx, _, bz = BUTT
    return tuple(butt + aim * -bz + top * bx), tuple(aim), tuple(top)


def shot(frame, view, yaw):
    """Firing from the shoulder, held there while the trigger is held."""
    p = stance(AIM, yaw, lean=SHOT_LEAN[frame])
    key = SHOT[frame]
    if key[0] is None:
        key = aimed(p, key[1], key[2])
    M = rifle_at(p, *key)
    hold_forestock(p, M)
    gear = {'right': M, 'fist': dict(FISTS)}
    if frame in FIRES:
        gear['flash'] = flash(M, yaw)
    return p, gear


def _cell_seat():
    """The cell's middle and the boss at its foot, in the rifle's own frame."""
    y, z = CELL_AT
    return Vector((-z, 0.0, y)), Vector((-z + CELL_R + 0.011, 0.0, y))


def reload(frame, view, yaw):
    """The cell swapped: the gear's `left` is the cell's own frame, the rifle's while it is seated."""
    p = stance({**READY, 'spine': (8, 0, -2), 'chest': (6, 0, -8), 'neck': (16, 0, 10), 'head': (8, 4, 8)}, yaw)
    (x, y, z), aim, top = RELOAD
    M = rifle_at(p, (x, y, z + RELOAD_LIFT[frame]), aim, top)
    if frame == 0:   # still on the forestock
        hold_forestock(p, M)
        return p, {'right': M, 'left': M.copy(), 'fist': dict(FISTS)}
    middle, boss = _cell_seat()
    where = CELL[frame]
    R = posing.root_matrix(p)
    if where is None:
        move = Vector((0.0, 0.0, 0.0))
    elif where == 'pouch':
        move = R @ Vector(POUCH) - M @ middle
    else:
        move = R.to_3x3() @ Vector(where)
    cell = Matrix.Translation(move) @ M
    posing.grip(p, 'L', tuple(to_body(p, cell @ boss)), tuple(R.inverted().to_3x3() @ posing.column(M, 0)), POLE_L)
    return p, {'right': M, 'left': cell, 'fist': dict(FISTS)}


shot_walk = blade.moving(shot, len(SHOT), walk)
reload_walk = blade.moving(reload, len(CELL), walk)
