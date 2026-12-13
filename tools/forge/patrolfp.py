"""The USC patrol attire on the first-person arm (fparm.py): the under-suit's plain charcoal sleeve with two ribs round
it by the elbow, the dark glove, and over them the off-white bracer on the forearm, open on its inner side, a raised
band by the wrist under a recessed line, and the off-white knuckle plate across the back of the hand with a dark pad
behind it toward the wrist.

The arm's space is fparm's: the elbow at the origin, the forearm up +Z to the wrist, the back of the hand +Y, a left
hand's thumb toward -X. Each piece is a garment of its own in one material (`GARMENTS`, worn by the attire's layer in
fplayers.py): the bracer and the ribs ride the forearm, the knuckle plate and its pad the palm, so they bend with the
hand as the glove does."""
import math

import numpy as np

import fparm
import fphand
from outfitkit import Mesh, sleeve, solid, tube
from patrol import slot

WRIST = fphand.WRIST
BRACER = (0.085, WRIST - 0.032)   # its top and its foot along the forearm: as the figure's, clear of the elbow's bend
# its middle round the forearm, from the back of the hand toward its outer side, and its reach either way: the inner
# side left open
BRACER_MID, BRACER_HALF = math.pi / 2 - 0.25, 1.95
BAND = 0.25   # the share of the bracer by the wrist its band covers
PLATE, SEAM, PAD = slot('usc_plate'), slot('usc_seam'), slot('usc_pad')
PALM = fphand.PIECES.index('palm')


def _round(z, r, out):
    """The forearm's girth `out` past the sleeve at heights `z`: (across, deep), as the sleeve's section is."""
    rad = fparm.sleeve_r(z / WRIST, r) + out
    return rad, rad * 0.9


def _lift(row, by):
    """A ring of points pushed `by` out from the forearm's axis."""
    out = row[:, :2] / np.linalg.norm(row[:, :2], axis=1, keepdims=True) * by
    return row + np.concatenate([out, np.zeros((len(row), 1))], axis=1)


def bracer(m, r):
    """The bracer, its rolled top by the elbow, and the recessed line above its band by the wrist."""
    z = np.linspace(*BRACER, 10)
    th = np.linspace(BRACER_MID - BRACER_HALF, BRACER_MID + BRACER_HALF, 31)
    band = (z - BRACER[0]) / (BRACER[1] - BRACER[0]) > 1.0 - BAND
    rows = []
    for zi, b in zip(z, band):
        a, d = _round(zi, r, 0.006 + 0.0035 * b)
        rows.append(np.stack([a * np.cos(th), d * np.sin(th), np.full(len(th), zi)], axis=1))
    g = solid(m, np.array(rows), 0.0022, PLATE, inward=lambda gg: np.concatenate(
        [-gg[..., :2], np.zeros(gg.shape[:-1] + (1,))], axis=-1))
    tube(m, _lift(g[0], 0.0008), 0.0018, PLATE, n=5)
    tube(m, _lift(g[int(np.argmax(band)) - 1], 0.0006), 0.001, SEAM, n=4)


def ribs(m, r):
    """Two ribs round the sleeve between the elbow and the bracer, as the under-suit's ribs run round the arm."""
    th = np.linspace(0.0, 2 * math.pi, 33)[:-1]
    for zi in (0.035, 0.06):
        a, d = _round(zi, r, 0.0015)
        tube(m, np.stack([a * np.cos(th), d * np.sin(th), np.full(len(th), zi)], axis=1), 0.0016, PAD, n=4,
             closed=True)


def knuckles(m):
    """The knuckle plate across the back of the knuckles, its edges rolled, and its pad behind it toward the wrist."""
    zk = WRIST + fphand.KNUCKLES - 0.009
    g = sleeve(m, (-0.047, 0.004, zk), (0.044, 0.004, zk), 0.02, (0.0, 1.0, 0.25), 1.15, 0.0018, PLATE, rows=3, cols=9)
    tube(m, g[:, 0], 0.0012, PLATE, n=4)
    tube(m, g[:, -1], 0.0012, PLATE, n=4)
    zp = zk - 0.024
    sleeve(m, (-0.04, 0.0, zp), (0.038, 0.0, zp), 0.022, (0.0, 1.0, 0.1), 0.95, 0.003, PAD, rows=2, cols=7)


def plain_sleeve(k, r, cuff_z):
    """The under-suit's sleeve from the elbow to inside the glove's cuff: fitted cloth, smooth, its ribs apart."""
    z = np.linspace(0.0, cuff_z + 0.012 * k, 32)
    rad = fparm.sleeve_r(z / WRIST, r)
    v, t = fparm.axis_loft(z, rad, rad * 0.88, caps=(True, False), n=48)
    return v, t, np.full(len(v), -1)


def piece(make, material, on_hand):
    """A garment's maker (fparm.py `Garment`) of the faces in `material` that `make(mesh, girth)` lays, riding the
    palm (grown with the hand about the wrist) or the forearm: (vertices, triangles, each vertex's piece)."""
    def made(k, r, cuff_z):
        m = Mesh()
        make(m, r)
        t, slots = m.triangles()
        used, t = np.unique(t[slots == slot(material)], return_inverse=True)
        v = m.verts()[used]
        if on_hand:
            wrist = np.array([0.0, 0.0, WRIST])
            v = wrist + (v - wrist) * k
        return v, t.reshape(-1, 3), np.full(len(v), PALM if on_hand else -1)
    return made


fparm.add('usc_sleeve', 'arm', plain_sleeve, fparm.GARMENTS['sleeve'].upper)
fparm.add('usc_bracer', 'arm', piece(bracer, 'usc_plate', False))
fparm.add('usc_bracer_line', 'arm', piece(bracer, 'usc_seam', False))
fparm.add('usc_ribs', 'arm', piece(ribs, 'usc_pad', False))
fparm.add('usc_knuckles', 'hand', piece(lambda m, r: knuckles(m), 'usc_plate', True))
fparm.add('usc_knuckle_pad', 'hand', piece(lambda m, r: knuckles(m), 'usc_pad', True))
# what the attire's first-person layer wears, each garment in its material: the sleeve first, as it gives the upper
# arm in a hold that shows it (fpheld.py)
GARMENTS = (('usc_sleeve', 'usc_suit'), ('glove', 'usc_glove'), ('usc_ribs', 'usc_pad'), ('usc_bracer', 'usc_plate'),
            ('usc_bracer_line', 'usc_seam'), ('usc_knuckles', 'usc_plate'), ('usc_knuckle_pad', 'usc_pad'))
