"""The USC patrol helmet: an off-white shell close over the skull with a raised crest from brow to nape, dark padded
sides over the ears with a cup on each, a dark smoked visor over the eyes and the upper face with one thin cyan glint
line across it, an off-white guard over the mouth and the jaw with a small dark breathing grille, and a short antenna
nub on the left. All of it is rigid, hung on the head.

Each part is laid on the skull's reach from a point inside it (`Radial`): its farthest vertex each way, widened and
smoothed, so a shell laid at it plus a gap clears the head everywhere and runs smooth over the nose, the brow and the
ears, on the man's head and the woman's alike. Heights are set off the nose's tip, as the face's paint is."""
import math

import numpy as np

from outfitkit import TAU, Mesh, box, dome, solid, tube
from patrol import slot
from patrolsuit import BACK, FRONT

SHELL_GAP = 0.016   # the shell's face off the skull: its padding's depth and its own thickness
SHELL_THICK = 0.007
VISOR_GAP = 0.014   # off the face's foremost point under it: clear of the nose
EYE, MOUTH = 0.034, -0.033   # the eyes' line and the mouth's over the nose's tip (hair.py `EYE`)


class Radial:
    """The skull's reach from `centre`: the farthest of its vertices in each of a grid of directions (latitude from
    the foot up, longitude round from +X), a bin wider each way and smoothed. Lat and lon in radians."""

    def __init__(self, pts, centre, nlat=24, nlon=48):
        from scipy import ndimage
        self.c, self.nlat, self.nlon = np.asarray(centre, float), nlat, nlon
        d = pts - self.c
        r = np.linalg.norm(d, axis=1)
        lat = np.arcsin(np.clip(d[:, 2] / r, -1.0, 1.0))
        lon = np.mod(np.arctan2(d[:, 1], d[:, 0]), TAU)
        i = np.clip(((lat + math.pi / 2) / math.pi * nlat).astype(int), 0, nlat - 1)
        k = (lon / TAU * nlon).astype(int) % nlon
        R = np.full((nlat, nlon), np.nan)
        np.fmax.at(R, (i, k), r)
        rows = np.arange(nlat)
        for col in range(nlon):   # an empty bin takes its column's nearest, past the skull's foot its lowest
            ok = ~np.isnan(R[:, col])
            if ok.any():
                R[:, col] = np.interp(rows, rows[ok], R[ok, col])
        cols = np.arange(nlon)
        for row in range(nlat):
            ok = ~np.isnan(R[row])
            R[row] = np.interp(cols, cols[ok], R[row, ok], period=nlon)
        R = ndimage.maximum_filter(R, size=3, mode=('nearest', 'wrap'))
        R = ndimage.uniform_filter(R, size=3, mode=('nearest', 'wrap'))
        R[0], R[-1] = R[0].mean(), R[-1].mean()   # each pole one point
        self.R = R

    def reach(self, lat, lon):
        """The reach at (lat, lon), each an array; read between bins."""
        fi = np.clip((np.asarray(lat) + math.pi / 2) / math.pi * self.nlat - 0.5, 0, self.nlat - 1)
        fk = np.mod(np.asarray(lon), TAU) / TAU * self.nlon - 0.5
        i0 = np.minimum(np.floor(fi).astype(int), self.nlat - 2)
        k0 = np.floor(fk).astype(int)
        a, b = fi - i0, fk - k0
        k0, k1 = k0 % self.nlon, (k0 + 1) % self.nlon
        R = self.R
        return ((1 - a) * ((1 - b) * R[i0, k0] + b * R[i0, k1]) + a * ((1 - b) * R[i0 + 1, k0] + b * R[i0 + 1, k1]))

    def way(self, lat, lon):
        lat, lon = np.asarray(lat, float), np.asarray(lon, float)
        return np.stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)], axis=-1)

    def point(self, lat, lon, out):
        """The point `out` metres past the reach at (lat, lon)."""
        return self.c + self.way(lat, lon) * (self.reach(lat, lon) + out)[..., None]

    def lat_at(self, z, lon, out):
        """The latitude at which the surface `out` past the reach stands at height `z`, each longitude."""
        lat = np.zeros_like(np.asarray(lon, float))
        for _ in range(8):
            lat = np.arcsin(np.clip((z - self.c[2]) / (self.reach(lat, lon) + out), -1.0, 1.0))
        return lat

    def band(self, lon, zs, out, bulge=None):
        """A plate's outer surface: a row each height of `zs` (each a number, or one a column), top row first, a
        column each longitude, `out` (a number, or one a column) past the reach and `bulge(row, lon)` more."""
        lon = np.asarray(lon, float)
        rows = []
        for i, z in enumerate(zs):
            o = np.broadcast_to(np.asarray(out, float), lon.shape) + (bulge(i, lon) if bulge is not None else 0.0)
            rows.append(self.point(self.lat_at(np.broadcast_to(z, lon.shape), lon, o), lon, o))
        return np.array(rows)


def _off_front(lon):
    """How far round from the front each longitude is, 0 to pi."""
    return np.abs((np.asarray(lon) - FRONT + math.pi) % TAU - math.pi)


def head_of(fit):
    """The skull's points, the reach about its middle, the nose's tip and the chin's foot."""
    pts = fit.body.rest[fit.piece == 'skull']
    lo, hi = pts.min(axis=0), pts.max(axis=0)
    centre = np.array([0.0, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2 + 0.012])
    return pts, Radial(pts, centre), fit.tip, fit.chin


def helmet(fit):
    """Every part of the helmet, hung on the head. Gives its objects."""
    _, rad, tip, chin = head_of(fit)
    nz = float(tip[2])
    brow, ear, nape = nz + 0.072, nz + 0.03, nz - 0.022   # the shell's foot, front to side to back

    def shell_foot(lon):
        return np.interp(_off_front(lon), [0.0, 0.75, 1.25, 2.3, math.pi], [brow, brow, ear, ear, nape])

    shell = Mesh()
    ring = np.linspace(0.0, TAU, 48, endpoint=False)
    top = rad.c[2] + rad.reach(math.pi / 2, 0.0) + SHELL_GAP
    foot = shell_foot(ring)
    zs = [foot + (top - foot) * math.sin(math.pi / 2 * (1 - i / 11)) for i in range(12)]   # finer to the crown
    g = solid(shell, rad.band(ring, zs, SHELL_GAP), SHELL_THICK, slot('usc_plate'), closed=True, inward=rad.c)
    n = len(ring)   # its crown shut: the top row is a ring a few millimetres across, not a point
    shell.add(np.vstack([g[0].mean(axis=0), g[0]]), [(0, 1 + k, 1 + (k + 1) % n) for k in range(n)],
              [slot('usc_plate')] * n)
    tube(shell, g[-1], 0.0035, slot('usc_plate'), closed=True)   # the rolled rim round its foot
    _crest(shell, rad, brow, nape)
    pads = _pads(rad, nz, shell_foot)
    visor = _visor(rad, nz, brow)
    guard = _guard(rad, nz, chin)
    _antenna(shell, rad, nz)
    return fit.hang([('usc_helmet', shell, 'head'), ('usc_helmet_pads', pads, 'head'), ('usc_visor', visor, 'head'),
                     ('usc_helmet_guard', guard, 'head')])


def _crest(m, rad, brow, nape):
    """A low ridge from the brow over the crown to the nape, along the head's middle."""
    lat0 = float(rad.lat_at(brow + 0.008, FRONT, SHELL_GAP))
    lat1 = float(rad.lat_at(nape + 0.02, BACK, SHELL_GAP))
    phi = np.linspace(lat0, math.pi - lat1, 26)   # from the front over the top to the back
    lat = np.where(phi <= math.pi / 2, phi, math.pi - phi)
    lon = np.where(phi <= math.pi / 2, FRONT, BACK)
    pts = rad.point(lat, lon, SHELL_GAP + 0.001)
    tube(m, pts, 0.004, slot('usc_plate'), n=6)


def _pads(rad, nz, shell_foot):
    """The padded band round the sides and the back under the shell's foot, down to the jaw and the nape, and a cup
    over each ear."""
    m = Mesh()
    lon = np.linspace(FRONT + 0.92, FRONT + TAU - 0.92, 37)
    d = _off_front(lon)
    top = shell_foot(lon) + 0.01   # tucked up under the shell
    foot = np.interp(d, [0.92, 1.3, math.pi], [nz - 0.08, nz - 0.09, nz - 0.095])
    cushion = lambda i, t: 0.004 * math.sin(math.pi * i / 4)   # noqa: E731
    solid(m, rad.band(lon, [top + (foot - top) * i / 4 for i in range(5)], SHELL_GAP - 0.004, cushion), 0.01,
          slot('usc_pad'), inward=rad.c)
    for lo in (0.0, math.pi):   # the ears' cups, on the left and the right
        lat = float(rad.lat_at(nz + 0.012, lo, SHELL_GAP))
        p = rad.point(lat, lo, SHELL_GAP + 0.001)
        o = rad.way(lat, lo)
        dome(m, p, 0.031, o, slot('usc_pad'), height=0.011, n=14)
        dome(m, p + o * 0.009, 0.013, o, slot('usc_metal'), height=0.004, n=10)
    return m


def _visor(rad, nz, brow):
    """The visor over the eyes and the upper face, from under the shell's brow to below the nose's tip: smooth, its
    reach each way the farthest of the face's under it, the glint a thin band across it at the eyes."""
    m = Mesh()
    lon = np.linspace(FRONT - 1.12, FRONT + 1.12, 29)
    zs = np.array([brow + 0.008, nz + 0.05, nz + EYE + 0.012, nz + EYE - 0.005, nz + 0.008, nz - 0.022])
    lat = np.array([rad.lat_at(z, lon, VISOR_GAP) for z in zs])
    # each row out as far as the face under it and never in from the row above: it leans back to the brow, under the
    # shell's rim, and stands clear of the nose and the lip below it
    reach = np.maximum.accumulate(rad.reach(lat, lon[None, :]), axis=0)
    reach = np.array([np.convolve(np.pad(r, 3, mode='edge'), np.ones(7) / 7, mode='valid') for r in reach])
    r = reach + VISOR_GAP - 0.006 * (_off_front(lon) / 1.12) ** 2   # drawn in a little at its sides, to the pads
    g = np.array([rad.c + rad.way(np.arcsin(np.clip((z - rad.c[2]) / ri, -1.0, 1.0)), lon) * ri[:, None]
                  for z, ri in zip(zs, r)])
    face = np.full((len(zs) - 1, len(lon) - 1), slot('usc_visor'))
    face[2] = slot('usc_glint')   # the band between the glint's two rows: thin, yet a whole row of texels across
    solid(m, g, 0.004, slot('usc_visor'), inward=rad.c, outer=face)
    for col in (0, -1):   # its frame's sides, where it meets the pads
        tube(m, g[:, col], 0.0035, slot('usc_metal'), n=6)
    return m


def _guard(rad, nz, chin):
    """The guard over the mouth and the jaw under the visor, a keel down its middle and the grille at the mouth."""
    m = Mesh()
    lon = np.linspace(FRONT - 1.0, FRONT + 1.0, 25)
    d = _off_front(lon)
    top = nz - 0.012   # behind the visor's foot
    foot = np.interp(d, [0.0, 0.5, 1.0], [chin - 0.016, chin - 0.012, nz - 0.085])
    keel = 0.004 * np.cos(np.clip(d / 0.25, 0, 1) * math.pi / 2) ** 2
    zs = [top + (foot - top) * i / 5 for i in range(6)]
    # each row out as far as the face under it and never in from the row above, so it hangs down before the chin
    # (laid on the reach alone it curves back under the chin and the chin stands through it); its foot turned in
    # under the chin toward the neck
    lat = np.array([rad.lat_at(z, lon, 0.016) for z in zs])
    r = np.maximum.accumulate(rad.reach(lat, lon[None, :]), axis=0) + 0.016 + keel
    rows = [rad.c + rad.way(np.arcsin(np.clip((z - rad.c[2]) / ri, -1.0, 1.0)), lon) * ri[:, None]
            for z, ri in zip(zs, r)]
    under = rad.c + (rows[-1] - rad.c) * np.array([0.82, 0.82, 1.0]) - np.array([0.0, 0.0, 0.008])
    g = solid(m, np.array(rows + [under]), 0.006, slot('usc_plate'), inward=rad.c)
    tube(m, g[-1], 0.003, slot('usc_plate'), n=6)
    k = len(lon) // 2   # the grille on the guard's face at the mouth, between its rows
    i = int(np.argmin(np.abs(np.array([z if np.ndim(z) == 0 else z[k] for z in zs]) - (nz + MOUTH))))
    p = g[i, k]
    o = (p - rad.c) * np.array([1.0, 1.0, 0.0])
    o /= np.linalg.norm(o)
    box(m, p, (0.042, 0.026, 0.004), o, (0, 0, 1), slot('usc_grille'), bevel=0.002)
    for dz in (-0.0075, -0.0025, 0.0025, 0.0075):   # its slats
        box(m, p + o * 0.003 + np.array([0.0, 0.0, dz]), (0.036, 0.0028, 0.002), o, (0, 0, 1), slot('usc_metal'))
    return m


def _antenna(m, rad, nz):
    """A short antenna on the left, a little behind the ear: a block on the shell and a stub rising from it."""
    lon = 0.45
    lat = float(rad.lat_at(nz + 0.05, lon, SHELL_GAP))
    p, o = rad.point(lat, lon, SHELL_GAP), rad.way(lat, lon)
    box(m, p - o * 0.002, (0.02, 0.026, 0.009), o, (0, 0, 1), slot('usc_metal'), bevel=0.002)
    base = p + o * 0.006
    up = np.array([0.0, 0.0, 1.0]) + o * 0.35 + np.array([0.0, 0.25, 0.0])
    up /= np.linalg.norm(up)
    pts = [base + up * t for t in np.linspace(0.0, 0.05, 6)]
    tube(m, pts, np.linspace(0.0035, 0.0025, 6), slot('usc_metal'), n=6)
    dome(m, pts[-1], 0.0035, up, slot('usc_metal'), height=0.003, n=6)
