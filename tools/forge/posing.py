"""What every move is built from: the body set on the ground, a fist closed round what it holds, a weapon's frame laid
where the fist holds it, and the captured motion (specs/moves.json) turned to a view. A move is a function (frame,
view, yaw) -> (pose, gear): the gear's `fist` ({'L', 'R'} -> closed) and a 4x4 frame for what each hand holds (`right`,
`left`), its grip at the origin, its business end along +Z and its edge, belly or flat along +X.

Points and ways are in body space: the ground under the body, +X its left, -Y ahead, +Z up. Rotations are degrees
about the joint's rest axes: a thigh or arm swings forward on -X, a knee bends on +X, an elbow on -X, the trunk leans
forward on +X; a left limb spreads out on -Y, a right on +Y."""
import contextlib
import json
import math
import os

from mathx import Matrix, Quaternion, Vector
from rig import JOINTS, Pose, reach, rehinge, rest, solve_arm

SPECS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'specs')
FIST = 0.075   # wrist to the middle of a closed fist
BLADE_REACH = 1.045   # the blade's grip to its point, as the blade's keys were laid out for it
SOLE = [Vector((0, 0.04, -0.085)), Vector((0, -0.13, -0.08)), Vector((0, -0.19, -0.075))]

# A frame's adjustment of its keys: joint turns added ('rot', degrees), the body's turn ('turn'), the right fist's grip
# and the weapon's line ('grip', 'haft', body space), the attack's fist and point on screen ('fist', 'head'), the
# weapon's roll about its line ('roll', degrees), the fist's place along it ('slide', metres) and each solved elbow's
# swivel ('elbow_L', 'elbow_R', degrees). Set for one frame at a time (`adjusted`).
ADJ = {}


@contextlib.contextmanager
def adjusted(adj):
    """Build a frame under `adj`, the adjustment of its keys."""
    was = dict(ADJ)
    ADJ.clear()
    ADJ.update(adj or {})
    try:
        yield
    finally:
        ADJ.clear()
        ADJ.update(was)


def plus(a, key):
    """Point or way `a` moved by the frame's adjustment `key`."""
    d = ADJ.get(key)
    return Vector(a) + Vector(d) if d else Vector(a)


def frame_matrix(origin, z_dir, x_dir):
    """A held thing's frame: its grip at `origin`, its business end along `z_dir`, its edge along `x_dir`."""
    z = Vector(z_dir).normalized()
    x = Vector(x_dir)
    x = (x - x.project(z)).normalized()
    y = z.cross(x)
    m = Matrix((x, y, z)).transposed().to_4x4()
    m.translation = Vector(origin)
    return m


def column(m, k):
    """Axis `k` (0 X, 1 Y, 2 Z) of a frame, as a way."""
    return Vector((m[0][k], m[1][k], m[2][k]))


def root_matrix(pose):
    return pose.world()['root']


def grounded(pose):
    """Lower or lift the root so the lowest sole point touches the ground."""
    W = pose.world()
    low = min((W[f'foot_{s}'] @ p).z for s in 'LR' for p in SOLE)
    pose.root_loc.z -= low
    return pose


def _along(j, child, t, r):
    """A probe a share `t` of the way down joint `j`'s segment toward `child`'s head, `r` metres round."""
    return (j, (rest(child) - rest(j)) * t, r)


# the body's bulk as spheres on its joints (joint, offset from its head at rest, radius): what touches the ground when
# the body is down on a knee or lying, as no sole does
BULK = [('head', Vector((0, -0.03, 0.12)), 0.12), ('neck', Vector((0, 0, 0.02)), 0.07),
        ('chest', Vector((0, 0.01, 0.08)), 0.15), ('spine', Vector((0, 0.01, 0.06)), 0.13),
        ('pelvis', Vector((0, 0.01, -0.03)), 0.13)]
for _s in 'LR':
    BULK += [_along(f'uarm_{_s}', f'farm_{_s}', 0.0, 0.08), _along(f'uarm_{_s}', f'farm_{_s}', 0.5, 0.06),
             _along(f'farm_{_s}', f'hand_{_s}', 0.0, 0.05), _along(f'farm_{_s}', f'hand_{_s}', 0.5, 0.045),
             (f'hand_{_s}', Vector((0, 0, -0.07)), 0.045),
             _along(f'thigh_{_s}', f'shin_{_s}', 0.5, 0.085), _along(f'shin_{_s}', f'foot_{_s}', 0.0, 0.065),
             _along(f'shin_{_s}', f'foot_{_s}', 0.5, 0.055)]
ARM_JOINTS = ('uarm', 'farm', 'hand')


def lowest(pose, arms=True):
    """The height of the body's lowest point: its soles' or its bulk's, the arms' too unless `arms` is false."""
    W = pose.world()
    soles = min((W[f'foot_{s}'] @ p).z for s in 'LR' for p in SOLE)
    bulk = [(j, c, r) for j, c, r in BULK if arms or j[:4] not in ARM_JOINTS]
    return min(soles, min((W[j] @ c).z - r for j, c, r in bulk))


def grounded_body(pose, arms=False):
    """Lower or lift the root so the body's lowest point touches the ground: a knee, a hip or a chest as readily as a
    sole, and an arm with `arms`."""
    pose.root_loc.z -= lowest(pose, arms)
    return pose


def floor_matrix(pose):
    """The ground under the body, turned as it is, however far `grounded_body` sank the root."""
    return Matrix.Translation((pose.root_loc.x, pose.root_loc.y, 0.0)) @ Matrix.Rotation(math.radians(pose.yaw), 4, 'Z')


def stance(rot, yaw, ground=grounded):
    """A keyed pose, the frame's adjustment laid over its keys, set on the ground."""
    rot = dict(rot)
    for j, d in ADJ.get('rot', {}).items():
        rot[j] = tuple(a + b for a, b in zip(rot.get(j, (0, 0, 0)), d))
    p = Pose(rot, yaw=yaw + ADJ.get('turn', 0.0))
    ground(p)
    return p


def grip(pose, side, at, haft, pole, knuckles=None, thumb_up=False):
    """Close the `side` fist round a haft at body-space point `at` running along `haft`: the arm solved to it, the
    elbow toward `pole`. The fist's long axis is the forearm's line squared to the haft, or `knuckles` if given; the
    back of the hand faces the haft's way crossed with the knuckles', so the left thumb runs up the haft and the right
    down it, or up it too with `thumb_up`. Gives the grip as held (world), the haft's way and how far short of `at`
    the fist fell: past the arm's reach, it is held where the straight arm puts the fist."""
    R = root_matrix(pose)
    rot = R.to_3x3()
    at_w = R @ Vector(at)
    haft_w = (rot @ Vector(haft)).normalized()
    W = pose.world()
    shoulder = W[f'uarm_{side}'].translation
    k = (rot @ Vector(knuckles)) if knuckles is not None else (at_w - shoulder)
    k = (k - k.project(haft_w)).normalized()
    wrist = at_w - k * FIST
    short = max(0.0, (wrist - shoulder).length - reach(side))
    if short:
        wrist = shoulder + (wrist - shoulder).normalized() * reach(side)
        at_w = wrist + k * FIST
    pole_w = rot @ Vector(pole)
    swivel = ADJ.get(f'elbow_{side}')
    if swivel:   # the elbow turned about the shoulder-to-wrist line
        pole_w = Matrix.Rotation(math.radians(swivel), 3, (wrist - shoulder).normalized()) @ pole_w
    back = haft_w.cross(k)
    if thumb_up and side == 'R':
        back = -back
    solve_arm(pose, side, wrist, pole_w, hand_dir=k, hand_up=back)
    return at_w, haft_w, short


def hold(pose, grip_at, haft, edge, left_at=None, pole_r=(-1, 0.3, -0.5), pole_l=(1, 0.3, -0.5), slide=0.0):
    """A weapon held by its grip at `grip_at` in the right fist, its business end along `haft`, its edge along `edge`;
    with `left_at` (a distance along it from the right fist) the left fist holds it too. Gives its frame."""
    grip_at, haft = plus(grip_at, 'grip'), plus(haft, 'haft')
    at_w, haft_w, _ = grip(pose, 'R', grip_at, haft, pole_r)
    if left_at is not None:
        grip(pose, 'L', root_matrix(pose).inverted() @ (at_w + haft_w * left_at), haft, pole_l)
    edge_w = root_matrix(pose).to_3x3() @ Vector(edge)
    if ADJ.get('roll'):
        edge_w = Matrix.Rotation(math.radians(ADJ['roll']), 3, haft_w) @ edge_w
    return frame_matrix(at_w - haft_w * (slide + ADJ.get('slide', 0.0)), haft_w, edge_w)


def moves():
    """The captured keys (specs/moves.json): each clip's frames, each a joint's turn and the body's travel."""
    if not _MOVES:
        with open(os.path.join(SPECS, 'moves.json')) as f:
            _MOVES.update(json.load(f)['clips'])
    return _MOVES


_MOVES = {}


def captured(name, frame, yaw):
    """Frame `frame` of captured clip `name`: each joint turned as captured, the body moved by its travel over the
    ground and set on its lowest point, a knee, a hip or a shoulder blade as readily as a sole."""
    key = moves()[name]['keys'][frame]
    p = Pose(yaw=yaw + ADJ.get('turn', 0.0))
    for j, q in key.items():
        if j in JOINTS:   # a key's travel and its weapon's ways are no joint's
            p.quat[j] = Quaternion(q)
    tx, ty = key['travel']
    p.root_loc = Matrix.Rotation(math.radians(p.yaw), 3, 'Z') @ Vector((tx, ty, 0.0))
    for s in 'LR':   # baked by turns, each arm rolled onto its elbow's hinge where it is
        rehinge(p, s)
    grounded_body(p, arms=True)
    return p


def captured_blade(name, frame, side='R'):
    """The way the captured weapon in `side`'s fist ran and its edge faced at `frame` of clip `name` (body space), or
    None where the clip holds none."""
    key = moves()[name]['keys'][frame]
    if f'blade_{side}' not in key:
        return None
    return tuple(key[f'blade_{side}']), tuple(key[f'edge_{side}'])


def in_hand(pose, side='R'):
    """The weapon in `side`'s fist as the captured hand is turned: its grip in the fist, its business end out past the
    thumb, its edge along the knuckles."""
    H = pose.world()[f'hand_{side}']
    rot = H.to_3x3()
    knuckles = rot @ Vector((0, 0, -1))   # the hand's long axis, wrist to knuckles
    thumb = rot @ Vector((0, -1 if side == 'R' else 1, 0))
    return frame_matrix(H.translation + knuckles * FIST, thumb, knuckles)


def off_floor(fist, h, reach_=BLADE_REACH):
    """Way `h` (world) from `fist` raised, its heading kept, until a weapon's far end along it clears the floor."""
    if fist.z + h.z * reach_ < 0.03 and fist.z < reach_:
        z = (0.03 - fist.z) / reach_
        flat = Vector((h.x, h.y, 0.0)).normalized() * math.sqrt(max(0.0, 1 - z * z))
        h = Vector((flat.x, flat.y, z))
    return h


def held(pose, haft, side='R', edge=(-0.7, 0.1, 0.7), knuckles=None):
    """The weapon in `side`'s fist where the captured hand is, its line along `haft` (body space): the arm solved again
    to the same fist, its elbow kept, the knuckles toward `knuckles` if given, its point off the floor."""
    W = pose.world()
    R = root_matrix(pose)
    H = W[f'hand_{side}']
    fist = H.translation + H.to_3x3() @ Vector((0, 0, -FIST))
    shoulder, elbow = W[f'uarm_{side}'].translation, W[f'farm_{side}'].translation
    line = (fist - shoulder).normalized()
    pole = (elbow - shoulder) - (elbow - shoulder).project(line)
    h = off_floor(fist, (R.to_3x3() @ Vector(haft)).normalized())
    at_w, haft_w, _ = grip(pose, side, R.inverted() @ fist, R.inverted().to_3x3() @ h, R.inverted().to_3x3() @ pole,
                           knuckles)
    return frame_matrix(at_w, haft_w, R.to_3x3() @ Vector(edge))


def dropped(pose, at, along, lift=0.03):
    """The weapon let go, lying flat on the ground: its grip at `at` (over the ground under the body), its business
    end along `along`, its flat down. `lift` is half its thickness."""
    F = floor_matrix(pose)
    z = (F.to_3x3() @ Vector((along[0], along[1], 0))).normalized()
    return frame_matrix(F @ Vector((at[0], at[1], lift)), z, Vector((0, 0, 1)).cross(z))


def dropped_by(pose, side='R'):
    """The weapon let go from `side`'s hand: flat on the ground under it, pointing on out from the arm."""
    W = pose.world()
    Fi = floor_matrix(pose).inverted()
    hand, shoulder = Fi @ W[f'hand_{side}'].translation, Fi @ W[f'uarm_{side}'].translation
    out = Vector((hand.x - shoulder.x, hand.y - shoulder.y))
    out = out.normalized() if out.length > 1e-3 else Vector((-1.0, 0.0))
    return dropped(pose, (hand.x + out.x * 0.04, hand.y + out.y * 0.04), (out.x, out.y))
