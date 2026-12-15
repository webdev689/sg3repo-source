"""What a ship's engines, jets and weapons put out, and the drone they practise on.

What starts on the ship (`MOUNTED`) is built on its mount (vesper.py) in the ship's frame and drawn as one of the
ship's layers in every view, so it turns with the ship: a plume, a jet's puff, a muzzle's flash, the phaser's lens
alight. What flies free (`WORLD`) faces the camera and is drawn once, for the page to lay anywhere at any size: a
blast, a spark, the phaser's burn where it strikes, a missile's motor, the drone. Light of its own is cones and leaves
of glow, each a palette step, drawn in the order built so the hottest shows over the rest as a flame's core shows
through it; the drone is lit like the ship. Each frame of a flicker is its own shape."""
import math

import numpy as np

import materials
import shipstage
import vesper
import weaponkit as kit

GLOWS = {
    'fx_plume_outer': ('photon', 8), 'fx_plume_mid': ('photon', 11), 'fx_plume_core': ('photon', 14),
    'fx_plume_hot': ('photon', 15), 'fx_gas_outer': ('photon', 11), 'fx_gas_core': ('photon', 14),
    'fx_flash_outer': ('ember', 10), 'fx_flash_core': ('ember', 14), 'fx_fire_outer': ('hazard', 9),
    'fx_fire_core': ('hazard', 14), 'fx_blast_ember': ('ember', 7), 'fx_blast_fire': ('hazard', 10),
    'fx_blast_core': ('hazard', 14), 'fx_smoke': ('void', 4), 'fx_smoke_dark': ('void', 2),
    'fx_beam_outer': ('photon', 12), 'fx_beam_core': ('photon', 15), 'fx_drone_lamp': ('ember', 10),
}
LIT = {'fx_drone_body': ('gunmetal', 7, 0.45, 0.6), 'fx_drone_band': ('hazard', 9, 0.5, 0.0),
       'fx_drone_lamp_off': ('ember', 4, 0.4, 0.0)}
for _name, (_ramp, _step) in GLOWS.items():
    materials.add(_name, materials.Look(_ramp, _step, glow=True))
for _name, (_ramp, _step, _rough, _metal) in LIT.items():
    materials.add(_name, materials.Look(_ramp, _step, rough=_rough, metal=_metal, spec=0.5, curve='gun'))
# The plumes and the jets' puffs are the engines' light, which the page recolours with the ship's (vesper.py
# `CHANNELS`).
PAINT = {name: 4 for name in ('fx_plume_outer', 'fx_plume_mid', 'fx_plume_core', 'fx_plume_hot', 'fx_gas_outer',
                              'fx_gas_core')}

STACK = 0.03   # metres each camera-facing leaf lies nearer than the one under it


def basis(way):
    """`way` made unit, and two unit vectors square to it and to each other."""
    w = np.asarray(way, np.float64) / np.linalg.norm(way)
    u = np.cross(w, (0.0, 0.0, 1.0) if abs(w[2]) < 0.9 else (1.0, 0.0, 0.0))
    u /= np.linalg.norm(u)
    return w, u, np.cross(w, u)


def cone(name, at, way, profile, mat, n=10):
    """A body of turning along `way` from `at`: `profile` [(along, radius), ...] in metres."""
    w, u, v = basis(way)
    rings = [[tuple(np.asarray(at) + w * t + r * (math.cos(a) * u + math.sin(a) * v))
              for a in (2 * math.pi * k / n for k in range(n))] for t, r in profile]
    return kit.loft(name, rings, mat)


def flame(length, width, head=0.2, tail=1.3, n=7):
    """A flame's profile: swelling over its first `head` share to `width` across, then narrowing nearly to a point."""
    out = []
    for k in range(n + 1):
        t = k / n
        half = width / 2 * (math.sqrt(t / head) if t < head else (1 - (t - head) / (1 - head)) ** tail)
        out.append((t * length, max(half, 0.004)))
    return out


def leaf(name, outline, mat, layer=0):
    """A flat leaf of material `mat` facing the camera, `outline` [(u, v), ...] about its middle (u right, v up the
    page), `layer` leaves nearer than the first."""
    import bpy
    right, up, fwd = shipstage.axes()
    place = [tuple(u * right + v * up - layer * STACK * fwd) for u, v in outline]
    me = bpy.data.meshes.new(name)
    me.from_pydata(place, [], [list(range(len(place)))])
    me.materials.append(kit.material(mat))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def blob(r, n=16, rough=0.0, seed=0.0):
    """A round outline of radius `r`, its edge ragged by `rough` of it, the same every run for one `seed`."""
    out = []
    for k in range(n):
        a = 2 * math.pi * k / n
        s = r * (1 + rough * math.sin(3 * a + seed) * math.cos(5 * a - 2 * seed))
        out.append((s * math.cos(a), s * math.sin(a)))
    return out


def star(r_out, r_in, points, turn=0.0):
    """A star's outline, `points` tips at `r_out` and the notches between at `r_in`."""
    return [((r_out if k % 2 == 0 else r_in) * math.sin(turn + math.pi * k / points),
             (r_out if k % 2 == 0 else r_in) * math.cos(turn + math.pi * k / points)) for k in range(2 * points)]


FLICKER = (1.0, 0.84, 0.93)   # each frame's length, of the flame's full
# Each power's plume, outermost first: each flame's length and width, metres, and its glow. The high's, a boost's, is
# over three times the low's length and a step hotter throughout.
PLUMES = {
    False: (((2.6, 0.95), 'fx_plume_outer'), ((1.7, 0.72), 'fx_plume_mid'), ((0.9, 0.46), 'fx_plume_core')),
    True: (((8.5, 1.5), 'fx_plume_mid'), ((5.6, 1.1), 'fx_plume_core'), ((3.0, 0.7), 'fx_plume_hot')),
}


def plumes(high):
    """Both engines' plumes, low or `high` power (`PLUMES`), outermost first: an outer flame, a middle, a core, and
    the nozzle's mouth alight, the high's white-hot."""
    def frame(f):
        k = FLICKER[f]
        obs = []
        for n, ((length, width), mat) in enumerate(PLUMES[high]):
            for side in ('left', 'right'):
                at, way = vesper.MOUNTS[f'thrust_{side}']
                obs.append(cone(f'fx_plume_{n}_{side}', at, way,
                                flame(length * (k if n else 0.5 + 0.5 * k), width), mat))
        for side in ('left', 'right'):
            at, way = vesper.MOUNTS[f'thrust_{side}']
            obs.append(cone(f'fx_plume_mouth_{side}', at, way, [(0.0, 0.3), (0.05, 0.3), (0.06, 0.004)],
                            'fx_plume_hot' if high else 'fx_plume_core'))
        return obs
    return frame


def puffs(jet):
    """A jet's flare of the engines' light from each of its nozzles: a short burst as it lights and as it dies (frame
    0), then at its fullest, flickering as the plumes do (a frame for each of `FLICKER`)."""
    def frame(f):
        length, width = (0.8, 0.45) if f == 0 else (1.5 * FLICKER[f - 1], 0.8)
        nozzles = vesper.JETS[jet]
        return ([cone(f'fx_gas_outer_{k}', at, way, flame(length, width, head=0.35, tail=0.8), 'fx_gas_outer')
                 for k, (at, way) in enumerate(nozzles)]
                + [cone(f'fx_gas_core_{k}', at, way, flame(length * 0.55, width * 0.5, head=0.35), 'fx_gas_core')
                   for k, (at, way) in enumerate(nozzles)])
    return frame


def flash(side):
    """A blaster's muzzle flash: three crossed blades of light thrown forward and a hot core, then smaller."""
    def frame(f):
        at, way = vesper.MOUNTS[f'muzzle_{side}']
        at, k = np.asarray(at), (1.0, 0.6)[f]
        w, u, v = basis(way)
        blades = []
        for n, across in enumerate((u, v, (u + v) / math.sqrt(2))):
            wide = across * 0.45 * k
            pts = [at - wide, at + w * 0.5 * k + wide * 1.4, at + w * 1.6 * k, at + w * 0.5 * k - wide * 1.4,
                   at + wide]
            blades.append(plane(f'fx_flash_blade_{n}', pts, 'fx_flash_outer'))
        return blades + [cone('fx_flash_core', at, way, flame(1.0 * k, 0.4 * k, head=0.3), 'fx_flash_core')]
    return frame


def plane(name, pts, mat):
    """One flat face through `pts`, of material `mat`."""
    import bpy
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in pts], [], [list(range(len(pts)))])
    me.materials.append(kit.material(mat))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def ball(name, at, r, mat, n=10):
    """A ball of radius `r` about `at`."""
    rings = [[(at[0] + r * math.sin(b) * math.cos(a), at[1] + r * math.sin(b) * math.sin(a), at[2] + r * math.cos(b))
              for a in (2 * math.pi * k / n for k in range(n))] for b in (math.pi * j / 6 for j in range(1, 6))]
    return kit.loft(name, rings, mat, smooth=True)


def lens(f):
    """The phaser's lens alight as it fires: a halo and a white core, flickering."""
    at, _ = vesper.MOUNTS['phaser']
    k = (1.0, 0.8)[f]
    return [ball('fx_lens_halo', at, 0.42 * k, 'fx_beam_outer'), ball('fx_lens_core', at, 0.2 * k, 'fx_beam_core')]


BLAST = ((0.9, 1.0, 1.0, 1.0, 0.0), (2.0, 1.0, 1.0, 0.7, 0.0), (3.1, 1.0, 0.9, 0.5, 0.0), (3.9, 1.0, 0.75, 0.3, 0.6),
         (4.5, 0.9, 0.55, 0.0, 0.8), (4.9, 0.75, 0.3, 0.0, 0.9), (5.2, 0.5, 0.0, 0.0, 1.0), (5.4, 0.0, 0.0, 0.0, 1.0))


def blast(f):
    """A missile's blast over eight frames: a white-hot flash swelling into fire and embers, then a ring of smoke
    thinning out. Each frame: its radius, and the share of it the embers, the fire, the core and the smoke take."""
    r, ember, fire, core, smoke = BLAST[f]
    parts = ((smoke, 'fx_smoke' if f < len(BLAST) - 1 else 'fx_smoke_dark', 0.16), (ember, 'fx_blast_ember', 0.2),
             (fire, 'fx_blast_fire', 0.2), (core, 'fx_blast_core', 0.2))
    return [leaf(f'fx_blast_{n}', blob(r * share, 20, rough, seed=f + n), mat, layer=n)
            for n, (share, mat, rough) in enumerate(parts) if share]


def spark(f):
    """A bolt's spark where it strikes: a flare that fades over four frames."""
    k = (0.7, 1.0, 0.75, 0.4)[f]
    return [leaf('fx_spark_outer', star(1.3 * k, 0.45 * k, 4, turn=f * 0.4), 'fx_flash_outer'),
            leaf('fx_spark_core', blob(0.42 * k, 10), 'fx_blast_core', layer=1)]


def burn(f):
    """The phaser's burn where its beam strikes, flickering."""
    k = (1.0, 0.8, 1.15)[f]
    return [leaf('fx_burn_outer', blob(0.95 * k, 14, 0.12, seed=f), 'fx_beam_outer'),
            leaf('fx_burn_core', blob(0.45 * k, 10), 'fx_beam_core', layer=1)]


def flare(f):
    """A missile's motor as the chasing camera sees it: a ragged fire about a hot core."""
    k = (1.0, 0.8)[f]
    return [leaf('fx_flare_outer', blob(0.6 * k, 12, 0.25, seed=3 * f), 'fx_fire_outer'),
            leaf('fx_flare_core', blob(0.26 * k, 8), 'fx_fire_core', layer=1)]


def drone(f):
    """The practice drone: a ball with hazard bands about it and a lamp on top that blinks (frame 1 dark)."""
    body = ball('fx_drone_body', (0.0, 0.0, 0.0), 2.6, 'fx_drone_body', n=16)
    bands = [kit.ring(f'fx_drone_band_{k}', -0.25, 0.25, 2.66, 2.3, 'fx_drone_band', n=16) for k in range(2)]
    bands[1].rotation_euler = (0.0, 0.0, math.pi / 2)
    lamp = kit.box('fx_drone_lamp', (-0.3, -0.3, 2.45), (0.3, 0.3, 2.95),
                   'fx_drone_lamp' if f == 0 else 'fx_drone_lamp_off')
    return [body, lamp] + bands


# What starts on the ship, by the layer it is drawn as: its frames and what builds a frame.
MOUNTED = {'thrust_low': (3, plumes(False)), 'thrust_high': (3, plumes(True)),
           **{f'jet_{jet}': (1 + len(FLICKER), puffs(jet)) for jet in vesper.JETS},
           'muzzle_left': (2, flash('left')), 'muzzle_right': (2, flash('right')), 'phaser': (2, lens)}
# What flies free: its frames and what builds a frame.
WORLD = {'blast': (len(BLAST), blast), 'spark': (4, spark), 'burn': (3, burn), 'flare': (2, flare),
         'drone': (2, drone)}
