"""A painted suit's own pieces on the first-person arm (fparm.py): the faces of the model's left sleeve and bracer that
lie on its forearm, carried from the model's forearm onto the first-person one, each paint class a garment of its own
in its class's look (`garments`).

The model's forearm runs from its forearm bone's head (the elbow) to its hand bone's head (the wrist), its hand's back
square to the knuckles' line; first person's from the elbow at the origin up +Z to the wrist, the back of the hand
+Y. A point keeps its share of the way along and its turn round the arm; its distance off the arm's line is grown
as the model's sleeve is to first person's sleeve at that share, across and deep apart (`_carry`)."""
import numpy as np

import fparm
import suitmodel

KEEP = (-0.08, 0.9)   # the share of the forearm kept: from just past the elbow to under the glove's cuff
REACH = 0.08   # metres off the forearm's line a face lies within, every point of it, to be on the forearm
BANDS = 12   # the sleeve's girth measured in this many bands along the forearm


def _frame(bones):
    """The model's left forearm: its elbow, its length and its axes (across toward the little finger, the hand's
    back, along to the wrist)."""
    names = [b[0] for b in bones]
    at = lambda name: bones[names.index(name)][2]   # noqa: E731
    elbow, wrist = at('forearm.L'), at('hand.L')
    z = wrist - elbow
    length = float(np.linalg.norm(z))
    z /= length
    x = at('little.01.L') - at('index.01.L')
    x -= z * (x @ z)
    x /= np.linalg.norm(x)
    return elbow, length, np.stack([x, np.cross(z, x), z])


def _local(p, frame):
    """Points `p` in the forearm's own frame: across, deep, and the share of the way to the wrist."""
    elbow, length, axes = frame
    q = (p - elbow) @ axes.T
    q[:, 2] /= length
    return q


def _forearm_faces(suit, file, frame):
    """Piece `file`'s faces on the forearm: the points in the forearm's frame, those triangles, each one's class."""
    p, tris, mats, *_ = suitmodel.load(suit, file)
    q = _local(p, frame)
    on = (q[:, 2] > KEEP[0]) & (q[:, 2] < KEEP[1]) & (np.hypot(q[:, 0], q[:, 1]) < REACH)
    keep = on[tris].all(axis=1)
    return q, tris[keep], mats[keep]


def _girth(q, tris):
    """The sleeve's mean distance off the forearm's line, across and deep, as a smooth function of the share."""
    s = q[np.unique(tris), :]
    mid = np.linspace(*KEEP, BANDS)
    band = np.clip(np.digitize(s[:, 2], mid) - 1, 0, BANDS - 2)
    centre = (mid[:-1] + mid[1:]) / 2
    used = [b for b in range(BANDS - 1) if (band == b).sum() > 8]
    fit = [np.polyfit(centre[used], [np.abs(s[band == b, i]).mean() for b in used], 2) for i in (0, 1)]
    return lambda t: (np.polyval(fit[0], t), np.polyval(fit[1], t))


def _carry(q, girth, r):
    """Points `q` (the forearm's frame) on first person's forearm of sleeve girth `r`: each grown off the line as the
    model's sleeve is to first person's at its share, across and deep apart."""
    t = q[:, 2]
    a = fparm.sleeve_r(np.clip(t, 0.0, 1.0), r)
    across, deep = girth(t)
    mean = 2.0 / np.pi   # an ellipse's mean distance off its axis along one way, a share of its half width
    return np.stack([q[:, 0] * a * mean / across, q[:, 1] * a * 0.88 * mean / deep, t * fparm.WRIST], axis=1)


def garments(suit, sleeve, over=()):
    """Suit `suit`'s forearm as garments: its sleeve piece `sleeve` and the pieces `over` it, each of their classes a
    garment `<suit>_fp_<piece>_<class>` in look `<suit>_<class>`, the sleeve's main class first (it gives the upper
    arm). Gives the (garment, look) pairs, registered with fparm."""
    _, _, _, _, bones, _ = suitmodel.load(suit, sleeve)
    frame = _frame(bones)
    q, tris, _ = _forearm_faces(suit, sleeve, frame)
    girth = _girth(q, tris)
    out = []
    for file in (sleeve, *over):
        q, tris, mats = _forearm_faces(suit, file, frame)
        classes, counts = np.unique(mats, return_counts=True)
        for c in classes[np.argsort(-counts)]:
            name = f'{suit}_fp_{file}_{c}'
            pick = tris[mats == c]

            def make(k, r, cuff_z, q=q, pick=pick):
                used, t = np.unique(pick, return_inverse=True)
                v = _carry(q[used], girth, r)
                return v, t.reshape(-1, 3), np.full(len(v), -1)   # a turn and a growth: wound as the model is
            fparm.add(name, 'arm', make, fparm.GARMENTS['sleeve'].upper if not out else None)
            out.append((name, f'{suit}_{c}'))
    return tuple(out)

