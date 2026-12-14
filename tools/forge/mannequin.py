"""The mannequin: the bare body (anatomy.py), its hands open and closed round a grip, and the figure a frame is drawn
from (`Figure`), which lays a pose on every mesh it holds: its skinned meshes (the body and every worn shell of it),
its rigid parts hung on joints, the hand shown open or closed as the frame's gear says, and what each hand holds laid
on the gear's frame for that hand.

A worn layer (an outfit, hair, brows) is a shell of the body's own skin (`Skinned.shell`), cut on the body as built,
before the proportions are laid on, so it bends as the skin under it does. A held or hung thing is a rigid part: held,
it is laid each frame on the frame the move gives that hand (`right`, `left`); hung, it rides a joint (`hang`); a
plate may bend as the skin nearest it does (`follow`), and a glove is shown as the hand under it is (`cover`)."""
import math

import bpy
import numpy as np

import anatomy
import materials
import shape
from body import Skinned, blob, bone, coords, rest_attr
from mathx import Matrix, Vector
from rig import rest


def _rigid(name, me, mat):
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    me.materials.append(mat)
    return ob


def hang(parts, ob, joint):
    """Hang rigid part `ob` on `joint`: its mesh moved into the joint's own space, its rest kept for its patterns."""
    ob.data.transform(Matrix.Translation(-rest(joint)))
    rest_attr(ob.data)
    parts.append((ob, joint))


# the four fingers, index first: across the palm (toward the thumb +), each knuckle's depth below the wrist joint,
# the finger's length and radius; each finger's three bones as shares of its length
FINGERS = [(0.03, 0.093, 0.074, 0.0106), (0.0105, 0.096, 0.082, 0.0109), (-0.009, 0.093, 0.077, 0.0102),
           (-0.0265, 0.086, 0.060, 0.0092)]
PHALANX = (0.46, 0.30, 0.24)
GRIP_AT = 0.075   # wrist joint to the held haft's centre (posing.py FIST)


def hand_frame(x):
    """The hand's frame about its wrist joint: `P(o, f, d)` the point `o` out of its back, `f` toward the thumb and
    `d` down the hand."""
    s = 1.0 if x > 0 else -1.0
    J = rest('hand_L' if x > 0 else 'hand_R')
    return lambda o, f, d: tuple(J + Vector((o * s, -f, -d)))


def hand_bones(x, closed):
    """The bones of a hand's four fingers, index first, and of its thumb, each a list of (a, b, radius): open, each
    finger's three curl a little toward the palm, the little finger most; closed, each wraps the haft's circle at the
    grip, its tip pressed back into the palm, and the thumb crosses them outside. A glove is laid on them."""
    P = hand_frame(x)
    fingers = []
    if not closed:
        for i, (f, d, length, r) in enumerate(FINGERS):
            splay, flex = (1.5 - i) * 0.05, (12 + 4 * i, 22 + 4 * i, 14)
            o, ang, bones = 0.002, 0.0, []
            for k, share in enumerate(PHALANX):
                ang += math.radians(flex[k])
                n = length * share
                o2, d2, f2 = o - n * math.sin(ang), d + n * math.cos(ang), f + n * splay * math.cos(ang)
                bones.append((P(o, f, d), P(o2, f2, d2), r * (1 - 0.08 * k)))
                o, d, f = o2, d2, f2
            fingers.append(bones)
        thumb = [P(-0.004, 0.022, 0.03), P(-0.014, 0.046, 0.058), P(-0.02, 0.058, 0.084), P(-0.024, 0.063, 0.104)]
    else:
        wrap = 0.0275
        for f, d, length, r in FINGERS:
            pts = [(0.019, knuckle_at(d))]
            pts += [(wrap * math.cos(math.radians(a)), GRIP_AT + wrap * math.sin(math.radians(a)))
                    for a in (118, 192, 250)]
            fingers.append([(P(o1, f, d1), P(o2, f, d2), r * (1 - 0.08 * k))
                            for k, ((o1, d1), (o2, d2)) in enumerate(zip(pts, pts[1:]))])
        thumb = [P(-0.002, 0.024, 0.03), P(-0.016, 0.044, 0.054), P(-0.036, 0.036, 0.072), P(-0.04, 0.015, 0.083)]
    return fingers, [(thumb[k], thumb[k + 1], r) for k, r in enumerate((0.0128, 0.0112, 0.0102))]


def knuckle_at(d):
    """How far down the hand a closed finger's knuckle lies, the finger's open knuckle `d` down."""
    return GRIP_AT + 0.019 + (d - 0.093) * 0.4


def hand_blobs(x, closed):
    """A hand's blobs about its wrist joint: the palm faces the thigh, the thumb comes off its front, the four fingers
    lie front to back, the index foremost, on their bones (`hand_bones`)."""
    P = hand_frame(x)
    fingers, thumb = hand_bones(x, closed)
    parts = [blob(P(0.0, 0.001, 0.004), (0.02, 0.027, 0.033)),        # the wrist, run up into the forearm
             blob(P(0.003, 0.003, 0.042), (0.016, 0.034, 0.028)),     # the palm's heel
             blob(P(-0.007, -0.025, 0.054), (0.01, 0.012, 0.028)),    # its outer pad
             blob(P(-0.006, 0.025, 0.046), (0.013, 0.015, 0.023))]    # the thumb's pad
    if not closed:
        parts += [blob(P(0.002, 0.002, 0.08), (0.0135, 0.041, 0.022)),    # the knuckles' row
                  blob(P(-0.001, 0.002, 0.096), (0.0105, 0.036, 0.01))]   # the web between the fingers
        for bones in fingers:
            parts += [bone(a, b, r, 0.35, 0.3 if k < 2 else 0.05) for k, (a, b, r) in enumerate(bones)]
    else:
        parts.append(blob(P(0.022, 0.002, 0.07), (0.013, 0.041, 0.024)))   # the palm against the haft
        for (f, d, _, r), bones in zip(FINGERS, fingers):
            parts.append(blob(P(0.024, f, knuckle_at(d) - 0.002), (0.012, r * 1.05, 0.012)))   # the knuckle
            parts += [bone(a, b, rr, 0.3, 0.3 if k < 2 else 0.05) for k, (a, b, rr) in enumerate(bones)]
    for k, (a, b, r) in enumerate(thumb):
        parts.append(bone(a, b, r, 0.3, 0.3 if k < 2 else 0.05))
    return parts


class Figure:
    """One body ('unisex') built bare in Blender, with what it wears and holds. Build it, add its worn shells
    (`wear`, cut on the body as built), its hung parts (`hang`) and what its hands hold (`hold`), then `shaped` lays
    the body's proportions on every mesh once; from then on `place` lays a frame's pose and gear on them all."""

    def __init__(self, body, cuts=()):
        """`cuts`: heights at rest the body's mesh is cut along, where a garment worn over it will end."""
        anatomy.use(body)
        shape.load_shape(shape.path_of(body))
        self.body = body
        self.M = materials.made()
        skin, self.parts, self.hands = anatomy.build(self.M, hand_blobs, _rigid, hang, cuts)
        self.skins = [skin]
        self.held = {'right': [], 'left': [], 'flash': []}   # each laid on the gear's frame of that name
        self.placing = []   # what lays a frame's own state on its pieces once the frame is placed (`on_place`)
        self.covers = []   # (hand mesh, what is worn over it), shown as the hand is
        # what an `on_place` lays afresh each frame (hair that hangs): drawn as it stands, keyed by every joint and by
        # what it is laid by: {object: (its code's files, the figure it is laid clear of or None)} (madeof.py)
        self.remade = {}
        self.is_shaped = False

    @property
    def skin(self):
        """The bare body's own skinned mesh."""
        return self.skins[0]

    def piece(self):
        """Each of the body's vertices' piece of anatomy's PIECES, by name (an array): where a shell is cut."""
        return np.array(anatomy.PIECES)[np.argmax(self.skin.alpha, axis=1)]

    def wear(self, name, mat, mask, push, axis=None):
        """A worn shell over the body's vertices where `mask` holds, pushed `push` metres out (a number or one a
        vertex): cut before the proportions are laid on, so it bends and is shaped as the skin under it is."""
        assert not self.is_shaped, 'a shell is cut on the body as built'
        sk = self.skin.shell(name, mat, mask, push, axis=axis)
        self.skins.append(sk)
        return sk

    def hang(self, ob, joint):
        """Hang rigid part `ob`, made about the body at rest, on `joint`."""
        hang(self.parts, ob, joint)

    def follow(self, name, me, mats, pieces=None, near=6):
        """A piece made over the body as it stands (Blender mesh `me`, its faces' slots `mats`), bent as the skin
        nearest it bends: each vertex takes the joints' weights and the pieces' shares of its `near` nearest skin
        vertices, of the body's `pieces` alone where named (a list of names, or one such a vertex). Hung rigid on one
        joint, a plate stays still while the skin under it moves with the next and juts through it. Gives its
        Skinned."""
        from scipy.spatial import cKDTree
        b, at, piece = self.skin, coords(me), self.piece()
        each = [tuple(pieces or ())] * len(at) if not pieces or isinstance(pieces[0], str) else list(map(tuple, pieces))
        idx = np.empty((len(at), near), dtype=int)
        for on in set(each):
            m = np.array([e == on for e in each])
            pick = np.flatnonzero(np.isin(piece, on)) if on else np.arange(len(b.rest))
            idx[m] = pick[cKDTree(b.rest[pick]).query(at[m], k=near)[1]]
        sk = Skinned(name, me, list(mats), b.joints, b.w[idx].mean(axis=1))
        sk.alpha, sk.axes = b.alpha[idx].mean(axis=1), b.axes
        self.skins.append(sk)
        return sk

    def cover(self, hand, ob):
        """Wear rigid `ob`, made in the space of hand mesh `hand` (one of `hands`' open or closed: its joint's), over
        it: hung on that joint and shown as the hand is."""
        rest_attr(ob.data)
        self.parts.append((ob, next(j for o, j in self.parts if o is hand)))
        self.covers.append((hand, ob))

    def hold(self, key, obs):
        """Lay objects `obs` (made in a held thing's frame: posing.py) on the gear's `key` frame each frame: 'right',
        'left', or 'flash'."""
        self.held[key] += list(obs)

    def on_place(self, lay):
        """Call `lay(figure, pose, gear)` each time a frame is placed, after everything else: a weapon whose pieces
        move within it (a blade unfolding, a cell carried off) or show by the frame's state lays them there."""
        self.placing.append(lay)

    def shaped(self):
        """Lay the body's proportions (shape.py) on every skinned and hung mesh. What a hand holds keeps its size."""
        for sk in self.skins:
            sk.rest = shape.transform(sk.ob.name, sk.rest, alpha=sk.alpha)
            sk.me.vertices.foreach_set('co', sk.rest.ravel())
            sk.me.update()
        for ob, _ in self.parts:
            ob.data.vertices.foreach_set('co', shape.transform(ob.name, coords(ob.data)).ravel())
            ob.data.update()
        self.is_shaped = True

    def place(self, pose, gear):
        """Lay frame `pose`, `gear` (posing.py) on every mesh: the parts on their joints, the skins posed, each hand
        open or closed, and what is held laid on its frame, hidden where the frame gives none."""
        W = pose.world()
        for ob, j in self.parts:
            ob.matrix_world = W[j]
        for sk in self.skins:
            sk.pose(W)
        fists = gear.get('fist', {})
        for side, kinds in self.hands.items():
            closed = bool(fists.get(side, False))
            kinds['fist'].hide_render = not closed
            kinds['open'].hide_render = closed
        for hand, ob in self.covers:
            ob.hide_render = hand.hide_render
        for key, obs in self.held.items():
            m = gear.get(key)
            for ob in obs:
                ob.hide_render = m is None
                if m is not None:
                    ob.matrix_world = Matrix(m) if not isinstance(m, Matrix) else m
        self.W = W
        for lay in self.placing:
            lay(self, pose, gear)
