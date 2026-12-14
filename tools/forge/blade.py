"""The blade's blows and its parry, played from captured motion (specs/moves.json), and each blow struck on the move.

Three blows of nine frames, the same in every view: the overhead (`over`), the side cut (`side`, a lunge drawn home by
the last frame) and the thrust (`thrust`, its arm driven straight ahead by keys of its own, `THRUST`), each landing on
frame `AT`. The captured hand holds the blade along its own +Z, its edge to its +Y.

On the move (`moving`), the blow's chest, arms, head and blade ride over the walk's legs and hips, one stride over its
frames: the upper body keeps the blow's turn in the world and half its lean, the spine turned against the hips."""
from mathx import Quaternion, Vector
import keyed
import posing

STROKES = ('over', 'side', 'thrust')
FRAMES = 9
AT = 4   # the frame the blade lands on
CLIP = {stroke: f'{stroke}1h' for stroke in STROKES}
FISTS = {'L': True, 'R': True}
# the thrust's blade arm by frame: the fist off the right shoulder (body space) and the blade's way, drawn back by the
# hip as the body coils, driven straight out ahead at the shoulder's height on the hit, held, and drawn in; the guard
# and the last two frames as captured
THRUST = {1: ((0.02, 0.16, -0.34), (0.0, -0.95, 0.30)), 2: ((0.0, 0.22, -0.30), (0.0, -0.93, 0.36)),
          3: ((0.04, -0.20, -0.18), (0.0, -0.99, 0.12)), 4: ((0.10, -0.60, -0.06), (0.0, -1.0, 0.02)),
          5: ((0.09, -0.56, -0.08), (0.0, -1.0, 0.0)), 6: ((0.04, -0.34, -0.24), (0.0, -0.96, 0.28))}
THRUST_EDGE = (0.0, 0.0, 1.0)   # its edges up and down
THRUST_ELBOW = (-0.6, 0.2, -1.0)   # the right elbow down and out


def thrust_arm(p, frame):
    """The thrust's right fist laid where `THRUST` puts it off the shoulder, or None where the capture keeps its own.
    Gives the blade's way and its edge (body space)."""
    if frame not in THRUST:
        return None
    off, way = THRUST[frame]
    R = posing.root_matrix(p).inverted()
    shoulder = R @ p.world()['uarm_R'].translation
    posing.grip(p, 'R', tuple(shoulder + Vector(off)), way, THRUST_ELBOW)
    return way, THRUST_EDGE


def struck(p, stroke, frame):
    """The blade at `frame` of `stroke` in the right fist of body `p`, the thrust's arm laid by its keys."""
    line, edge = (thrust_arm(p, frame) if stroke == 'thrust' else None) or posing.captured_blade(CLIP[stroke], frame)
    return {'right': posing.held(p, line, 'R', edge=edge), 'fist': dict(FISTS)}


def aimed(stroke, frame):
    """Whether the blow's arm at `frame` is keyed (`THRUST`), not the capture's."""
    return stroke == 'thrust' and frame in THRUST


def blow(stroke):
    def frame_of(frame, view, yaw):
        p = posing.captured(CLIP[stroke], frame, yaw)
        return p, struck(p, stroke, frame)
    frame_of.__doc__ = f'The {stroke} blow.'
    return frame_of


def parry(frame, view, yaw):
    """Crouched into the guard with the blade across the body, the blow taken on it, risen out of it."""
    p = posing.captured('parry', frame, yaw)
    return p, {'right': posing.in_hand(p), 'fist': {'L': False, 'R': True}}


STRIDE = 4   # a walk's frames: one stride over the action
LEAN = 0.5   # the share of the action's lean the walking chest keeps
LEGS = tuple(f'{j}_{s}' for s in 'LR' for j in ('thigh', 'shin', 'foot'))


def _turn(p, j):
    """Joint `j`'s local turn as a quaternion, set by IK or keyed."""
    return p.quat[j].copy() if j in p.quat else p.local(j).to_quaternion()


def _upright(act, walk):
    """The action's chest turn `act` over the walk's `walk`: all its turn about the vertical, LEAN of its tilt."""
    d = act @ walk.inverted()
    twist = Quaternion((d.w, 0.0, 0.0, d.z)).normalized()
    return Quaternion().slerp(d @ twist.inverted(), LEAN) @ twist @ walk


def moving(action, frames, walk=keyed.walk, restrike=None):
    """`action` played over the walk's legs, one stride over its `frames`. What it holds moves with its chest; with
    `restrike(p, frame)`, a frame's keyed arms are laid again on the walking body instead, giving its gear (or None)."""
    def frame_of(frame, view, yaw):
        p, gear = action(frame, view, yaw)
        w, _ = walk(frame * STRIDE // frames, view, yaw)
        before = p.world()
        p.root_loc, p.yaw = w.root_loc.copy(), w.yaw   # the hips go the walk's way, whatever turn the action stands in
        for j in ('pelvis', *LEGS):
            p.quat[j] = _turn(w, j)
        chest = _upright(before['spine'].to_quaternion(), w.world()['spine'].to_quaternion())
        p.quat['spine'] = p.world()['pelvis'].to_quaternion().inverted() @ chest
        again = restrike(p, frame) if restrike else None
        if again is not None:
            return p, again
        T = p.world()['spine'] @ before['spine'].inverted()
        return p, {k: (T @ v if k in ('right', 'left', 'flash') else v) for k, v in gear.items()}
    frame_of.__doc__ = f'{action.__doc__.rstrip(".")}, walking.'
    return frame_of


def blow_walking(stroke):
    return moving(blow(stroke), FRAMES,
                  restrike=lambda p, frame: struck(p, stroke, frame) if aimed(stroke, frame) else None)
