"""The body's own moves: the run, the crouch, still and walking, the jump, the mantle over a lip, the vault over a low
wall and the dodge roll, each played from captured motion (specs/moves.json).

The run is the captured sprint's stride: a foot down, the other knee through, the other foot down, the first knee
through, both fists pumping thumb up. The run, the crouch and the jump close the right fist where a carried blade is
held (`right`), so a blade layer is drawn over the same body as the bare one. The mantle and the vault put the hands on
the wall, and the roll opens them: nothing is held. The mantle's first frame, the pull up from the hang, is keyed here
with the hands laid on the lip by the arm's reach (`rig.solve_arm`); its others and the vault play the captured climb
onto a box (`climbup`)."""
import math

from mathx import Matrix, Vector
import posing
from posing import captured, grounded, held, root_matrix
from rig import JOINTS, Pose, solve_arm

# the captured climb onto a box, its frames as baked: plant, deep, tucked, knee up, rising, stepping, stepped off
MANTLE_KEYS, VAULT_KEYS = (1, 3, 5), (0, 2, 4, 6)
DOWN = (0.45, 0.35, -1.0)   # a pulling arm's elbow: down along the body, a little out and back


def _hands(p, at, grip=True, elbows=(1.0, 0.45, -0.2)):
    """Each wrist laid at `at[side]`: (out from the body's middle, ahead of its shoulder, up from its shoulder),
    metres in body space; each elbow toward `elbows` (out, back, up; out mirrored). Gripping, the knuckles lie over
    the hold."""
    R = root_matrix(p)
    rot = R.to_3x3()
    W = p.world()
    for side, sx in (('L', 1.0), ('R', -1.0)):
        shoulder = R.inverted() @ W[f'uarm_{side}'].translation
        out, ahead, up = at[side]
        target = R @ Vector((sx * out, shoulder.y + ahead, shoulder.z + up))
        knuckles = rot @ (Vector((0.0, -0.7, 0.7)) if grip else Vector((0.0, -0.2, -1.0)))
        solve_arm(p, side, target, rot @ Vector((sx * elbows[0], elbows[1], elbows[2])), hand_dir=knuckles)
    return p


def _pull_pose(yaw):
    rot = {'spine': (10, 0, 0), 'chest': (6, 0, 0), 'neck': (-4, 0, 0), 'head': (-8, 0, 0),
           'clav_L': (0, -10, 0), 'clav_R': (0, 10, 0),
           'thigh_L': (-6, -2, 0), 'shin_L': (24, 0, 0), 'foot_L': (26, 0, 0),
           'thigh_R': (-48, 2, 0), 'shin_R': (82, 0, 0), 'foot_R': (-6, 0, 0)}
    return grounded(Pose(rot, yaw=yaw))


def mantle(frame, view, yaw):
    """Up over a lip: pulled up, the chest at the lip and a knee coming up; then pushed up on straight arms, the knee
    onto the top, and risen onto it."""
    if frame == 0:
        p = _pull_pose(yaw)
        at = {s: (0.22, -0.30, 0.10) for s in 'LR'}
        return _hands(p, at, elbows=DOWN), {'fist': {'L': True, 'R': True}}
    return captured('climbup', MANTLE_KEYS[frame - 1], yaw), {'fist': {'L': False, 'R': False}}


def vault(frame, view, yaw):
    """Over a low wall without stopping: the hands planted, the legs tucked over them, landed, stepped off."""
    return captured('climbup', VAULT_KEYS[frame], yaw), {'fist': {'L': False, 'R': False}}


# the sprint's right thumb, and so its weapon, up and a little ahead, squared to the forearm (`pumping`; the left's
# mirrored)
PUMP = (-0.0999, -0.5496, 0.8294)
# the crouch's carried blade: its line and its edge's way (body space), low and ahead
CROUCH_HOLD = ((-0.10, -0.85, -0.50), (0.0, -0.5, 0.86))
JUMP_EDGE = (-0.7, 0.1, 0.7)
FISTS = {'L': True, 'R': True}


def _mirrored(v):
    return (-v[0], v[1], v[2])


def pumping(p, side):
    """`side`'s fist laid again where the sprint has it, as a sprinter pumps it: the wrist straight along the forearm
    and the thumb up and a little ahead (`PUMP`; the clip's hands come palm down). Gives the thumb's way and the
    forearm's (body space)."""
    W = p.world()
    R = root_matrix(p).inverted()
    H = W[f'hand_{side}']
    fist = R @ (H.translation + H.to_3x3() @ Vector((0.0, 0.0, -posing.FIST)))
    shoulder, elbow, wrist = (R @ W[f'{b}_{side}'].translation for b in ('uarm', 'farm', 'hand'))
    fore = (wrist - elbow).normalized()
    up = Vector(PUMP if side == 'R' else _mirrored(PUMP))
    thumb = (up - up.project(fore)).normalized()
    line = (fist - shoulder).normalized()
    pole = (elbow - shoulder) - (elbow - shoulder).project(line)
    posing.grip(p, side, tuple(fist), tuple(thumb), tuple(pole), knuckles=tuple(fore))
    return thumb, fore


def run(frame, view, yaw):
    """The sprint's stride, both fists pumping thumb up; a carried blade out past the right thumb, its edge to the
    front, ready to strike."""
    p = captured('run', frame, yaw)
    pumping(p, 'L')
    thumb, fore = pumping(p, 'R')
    return p, {'right': held(p, tuple(thumb), edge=tuple(fore), knuckles=tuple(fore)), 'fist': dict(FISTS)}


def crouch(frame, view, yaw):
    p = captured('crouch_idle', frame, yaw)
    return p, {'right': held(p, CROUCH_HOLD[0], edge=CROUCH_HOLD[1]), 'fist': dict(FISTS)}


def crouch_walk(frame, view, yaw):
    p = captured('crouch_walk', frame, yaw)
    return p, {'right': held(p, CROUCH_HOLD[0], edge=CROUCH_HOLD[1]), 'fist': dict(FISTS)}


def _forearm_up(p, side):
    """The jump's weapon line from `side`'s fist: up along the forearm, the arm out for the balance (body space)."""
    W = p.world()
    fore = (W[f'hand_{side}'].translation - W[f'farm_{side}'].translation).normalized()
    return tuple(root_matrix(p).inverted().to_3x3() @ (fore + Vector((0.0, 0.0, 0.6))))


JUMP_SPREAD = 60.0   # the jump's arms out at most this far from hanging: raised higher, the armpit's skin sheets out


def _arms_down(p, most=JUMP_SPREAD):
    """The captured arms let down at the shoulder, about the body's front-to-back axis, to `most` degrees out from the
    side; an arm already lower is left as captured."""
    R = root_matrix(p).to_3x3()
    axis = R @ Vector((0.0, 1.0, 0.0))
    for side, sign in (('L', 1.0), ('R', -1.0)):
        W = p.world()
        j = f'uarm_{side}'
        d = (R.inverted() @ (W[f'farm_{side}'].translation - W[j].translation)).normalized()
        spread = math.degrees(math.atan2(abs(d.x), -d.z))
        if spread > most:
            turn = Matrix.Rotation(math.radians(sign * (spread - most)), 3, axis)
            p.quat[j] = (W[JOINTS[j][0]].to_3x3().inverted() @ turn @ W[j].to_3x3()).to_quaternion()


def jump_pose(frame, yaw):
    """The captured jump at `frame` (up, at the top, coming down), the arms out for the balance."""
    p = captured('jump', frame, yaw)
    _arms_down(p)
    return p


def jump(frame, view, yaw):
    """Up, at the top, coming down; a carried blade up along the forearm."""
    p = jump_pose(frame, yaw)
    return p, {'right': held(p, _forearm_up(p, 'R'), edge=JUMP_EDGE), 'fist': dict(FISTS)}


def roll(frame, view, yaw):
    """The dodge roll: crouched, diving, over on the shoulders, the legs over, sat up, rising; the hands open."""
    return captured('roll', frame, yaw), {'fist': {'L': False, 'R': False}}
