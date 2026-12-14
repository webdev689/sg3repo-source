"""A suit's gloves on the first-person arm (fparm.py), as patrolgear.py makes them on the figure: fparm's glove in the
suit's leather, and over it the knuckle plate across the back of the hand with a pad behind it toward the wrist, in
the suit's looks (`hands`). The forearm the suit's own model gives (suitfp.py).

The arm's space is fparm's: the elbow at the origin, the forearm up +Z to the wrist, the back of the hand +Y, a left
hand's thumb toward -X. The plate and its pad ride the palm, so they bend with the hand as the glove does."""
import numpy as np

import fparm
import fphand
from outfitkit import Mesh, sleeve, tube
from patrol import slot

WRIST = fphand.WRIST
PLATE, PAD = slot('usc_plate'), slot('usc_pad')
PALM = fphand.PIECES.index('palm')


def knuckles(m):
    """The knuckle plate across the back of the knuckles, its edges rolled, and its pad behind it toward the wrist."""
    zk = WRIST + fphand.KNUCKLES - 0.009
    g = sleeve(m, (-0.047, 0.004, zk), (0.044, 0.004, zk), 0.02, (0.0, 1.0, 0.25), 1.15, 0.0018, PLATE, rows=3, cols=9)
    tube(m, g[:, 0], 0.0012, PLATE, n=4)
    tube(m, g[:, -1], 0.0012, PLATE, n=4)
    zp = zk - 0.024
    sleeve(m, (-0.04, 0.0, zp), (0.038, 0.0, zp), 0.022, (0.0, 1.0, 0.1), 0.95, 0.003, PAD, rows=2, cols=7)


def piece(material):
    """A garment's maker (fparm.py `Garment`) of the knuckles' faces in `material`, riding the palm, grown with the hand
    about the wrist: (vertices, triangles, each vertex's piece)."""
    def made(k, r, cuff_z):
        m = Mesh()
        knuckles(m)
        t, slots = m.triangles()
        used, t = np.unique(t[slots == slot(material)], return_inverse=True)
        v = m.verts()[used]
        wrist = np.array([0.0, 0.0, WRIST])
        return wrist + (v - wrist) * k, t.reshape(-1, 3), np.full(len(v), PALM)
    return made


fparm.add('usc_knuckles', 'hand', piece('usc_plate'))
fparm.add('usc_knuckle_pad', 'hand', piece('usc_pad'))


def hands(kit):
    """The gloves of a suit whose gear is `kit` (patrolgear.py): (garment, look) pairs, the glove first."""
    return (('glove', kit['leather']), ('usc_knuckles', kit['plate']), ('usc_knuckle_pad', kit['pad']))
