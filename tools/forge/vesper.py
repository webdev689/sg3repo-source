"""Vesper 07, the first starship: the owner's model (made in Astra, kept as `specs/vesper-mesh.json`), its nose along
+Y, +Z up, +X its right, 13.1 m long and 14.9 m across the wings, with what the forge adds to fly and fight it: a
blaster on each nacelle's flank, a missile launcher on each shoulder behind the canopy under a door, a phaser under
the chin, jets at the nose and the tail for strafing and turning, and three legs that fold away: one under the chin
and a strut under each wingtip.

Its moving parts hang on hinges (`build`), posed by `pose_gear` and `pose_doors`. Where each effect starts is in
`MOUNTS`, in the ship's frame, so each effect is built on its part; the flight rules fire from the same
places (crates/flight)."""
import math
import os

import numpy as np

import materials
import meshspec
import weaponkit as kit

SPEC = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'specs', 'vesper-mesh.json')

# Each look on the palette: ramp, base step, roughness, metal. Its paint and plates are graded on a gun's curve; its
# glass as rendered; its plasma and lamps are light of their own.
LOOKS = {
    'vesper_porcelain': ('sand', 13, 0.45, 0.0),
    'vesper_ceramic': ('ceramic', 10, 0.5, 0.0),
    'vesper_cinnabar': ('ember', 8, 0.45, 0.0),
    'vesper_oxblood': ('ember', 5, 0.5, 0.0),
    'vesper_carbon': ('gunmetal', 3, 0.6, 0.2),
    'vesper_gunmetal': ('gunmetal', 6, 0.45, 0.6),
    'vesper_titanium': ('gunmetal', 9, 0.4, 0.7),
    'vesper_brass': ('hazard', 11, 0.4, 0.7),
    'vesper_intake': ('void', 2, 0.9, 0.0),
    'vesper_core': ('photon', 3, 0.5, 0.0),
}
GLASS = {'vesper_ion_glass': ('photon', 7), 'vesper_polarized_glass': ('indigo', 4)}
GLOWS = {'vesper_plasma': ('photon', 11), 'vesper_lamp': ('ember', 10), 'vesper_lens': ('photon', 13)}
for _name, (_ramp, _step, _rough, _metal) in LOOKS.items():
    materials.add(_name, materials.Look(_ramp, _step, rough=_rough, metal=_metal, spec=0.5, curve='gun'))
for _name, (_ramp, _step) in GLASS.items():
    materials.add(_name, materials.Look(_ramp, _step, rough=0.08, spec=0.6, curve=None))
for _name, (_ramp, _step) in GLOWS.items():
    materials.add(_name, materials.Look(_ramp, _step, glow=True))

# The model's own materials, by the name it gives each, as the forge's looks. Its exhausts' cores are dark: the
# plumes (shipfx.py) light them while the engines burn.
MODEL_LOOKS = {
    '01 / Porcelain': 'vesper_porcelain', '02 / Warm grey ceramic': 'vesper_ceramic',
    '03 / Cinnabar': 'vesper_cinnabar', '04 / Oxblood': 'vesper_oxblood', '05 / Carbon': 'vesper_carbon',
    '06 / Gunmetal': 'vesper_gunmetal', '07 / Titanium': 'vesper_titanium', '08 / Brushed brass': 'vesper_brass',
    '09 / Intake': 'vesper_intake', '10 / Ion glass': 'vesper_ion_glass', '11 / Polarized glass':
    'vesper_polarized_glass', '12 / Plasma': 'vesper_plasma', '13 / Core': 'vesper_core', '14 / Position lamps':
    'vesper_lamp',
}

# The paint the page may change, a channel a look: the primary paint, the secondary, the trim and the engines' light,
# each as built (ramp, base step). The page swaps a channel's ramp for another, step for step.
CHANNELS = (('primary', 'sand', 13), ('secondary', 'ember', 8), ('trim', 'hazard', 11), ('engine', 'photon', 11))
PAINT = {'vesper_porcelain': 1, 'vesper_cinnabar': 2, 'vesper_oxblood': 2, 'vesper_brass': 3, 'vesper_plasma': 4}


def _waves(p):
    """A smooth rolling field over the ship's frame, the same every run: camouflage's blotches where it is high."""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    return np.sin(1.3 * np.abs(x) + 1.7) + np.sin(0.9 * y + 0.4) + np.sin(0.7 * (np.abs(x) + y) + 2.9 + z)


# The patterns the page may choose, each a mask over the ship's frame (metres): where it holds, the primary paint and
# the secondary trade places, so a pattern reads in whatever colours the page picks.
PATTERNS = {
    'stripes': lambda p: (np.abs(np.abs(p[..., 0]) - 0.5) < 0.16) | (np.abs(np.abs(p[..., 0]) - 2.12) < 0.2),
    'chevrons': lambda p: (np.abs(p[..., 0]) > 3.3) & (((p[..., 1] + 0.7 * np.abs(p[..., 0])) % 2.2) < 0.8),
    'split': lambda p: p[..., 0] < 0,
    'bands': lambda p: (p[..., 1] % 3.0) < 1.0,
    'camo': lambda p: _waves(p) > 0.6,
}

ENGINE_X, EXHAUST_Y = 2.12, -5.06
GUN_X, GUN_Z, MUZZLE_Y = 3.45, 0.35, 1.7
POD_X, POD_Y, POD_Z = 1.2, (-2.0, -0.2), 1.12
LENS = (0.0, 6.6, -0.62)
# Where each effect starts, ship's frame, metres, and the way it points: the engines, the guns, the launchers' tubes
# and the phaser's lens. The flight rules fire from the same places.
MOUNTS = {
    'thrust_left': ((-ENGINE_X, EXHAUST_Y, 0.02), (0.0, -1.0, 0.0)),
    'thrust_right': ((ENGINE_X, EXHAUST_Y, 0.02), (0.0, -1.0, 0.0)),
    'muzzle_left': ((-GUN_X, MUZZLE_Y, GUN_Z), (0.0, 1.0, 0.0)),
    'muzzle_right': ((GUN_X, MUZZLE_Y, GUN_Z), (0.0, 1.0, 0.0)),
    'missile_left': ((-POD_X, -1.0, POD_Z), (0.0, 1.0, 0.0)),
    'missile_right': ((POD_X, -1.0, POD_Z), (0.0, 1.0, 0.0)),
    'phaser': (LENS, (0.0, 1.0, 0.0)),
}
NOSE_JET, TAIL_JET = (0.86, 5.05, 0.08), (3.42, -4.0, 0.3)   # the right side's jet blocks' middles; the left mirrors


def _jet(block, side, way):
    """A nozzle's mouth on the `side` (-1 left, 1 right) block like `block`, firing `way` (its x for the right)."""
    (x, y, z), (dx, dy, dz) = block, way
    half = (0.15, 0.36, 0.17) if block is NOSE_JET else (0.19, 0.36, 0.19)
    return (side * x + dx * side * half[0], y + dy * half[1], z + dz * half[2]), (side * dx, dy, dz)


# The jets, each as the flight rules name it: the nozzles that fire together, each a mouth and the way it fires.
# Each pushes the ship the opposite way to the way it fires.
JETS = {
    'nose_left': [_jet(NOSE_JET, -1, (1, 0, 0))], 'nose_right': [_jet(NOSE_JET, 1, (1, 0, 0))],
    'nose_up': [_jet(NOSE_JET, s, (0, 0, 1)) for s in (-1, 1)],
    'nose_down': [_jet(NOSE_JET, s, (0, 0, -1)) for s in (-1, 1)],
    'nose_front_left': [_jet(NOSE_JET, -1, (0, 1, 0))], 'nose_front_right': [_jet(NOSE_JET, 1, (0, 1, 0))],
    'tail_left': [_jet(TAIL_JET, -1, (1, 0, 0))], 'tail_right': [_jet(TAIL_JET, 1, (1, 0, 0))],
    'tail_left_up': [_jet(TAIL_JET, -1, (0, 0, 1))], 'tail_left_down': [_jet(TAIL_JET, -1, (0, 0, -1))],
    'tail_right_up': [_jet(TAIL_JET, 1, (0, 0, 1))], 'tail_right_down': [_jet(TAIL_JET, 1, (0, 0, -1))],
}
# The legs, each on a hinge under the hull: its length, and its turn (about +X, then +Y, degrees) stowed and down.
# The nose's folds back under the chin; the struts under the wingtips fold in under the wings, and stand out past
# them, so the chasing camera sees them come down at the wings' ends.
GEAR = {
    'nose': {'hinge': (0.0, 4.3, -0.6), 'length': 1.85, 'stowed': (-92.0, 0.0), 'down': (0.0, 0.0)},
    'left': {'hinge': (-7.0, -4.4, -0.45), 'length': 2.0, 'stowed': (0.0, -90.0), 'down': (0.0, 10.0)},
    'right': {'hinge': (7.0, -4.4, -0.45), 'length': 2.0, 'stowed': (0.0, 90.0), 'down': (0.0, -10.0)},
}
DOOR_SWING = 112.0   # degrees each launcher door swings up and out
EDGE = 0.03          # metres: the added parts' hard edges rounded, a fifth of a pixel at the ship's scale


def side_of(name):
    return -1 if name.endswith('left') else 1


def guns():
    """A blaster along each nacelle's outer flank, its barrel past the wing's leading edge."""
    obs = []
    for name in ('left', 'right'):
        x = side_of(name) * GUN_X
        obs.append(kit.box(f'vesper_gun_{name}', (x - 0.25, -1.3, GUN_Z - 0.2), (x + 0.25, 0.9, GUN_Z + 0.2),
                           'vesper_gunmetal', bevel=EDGE))
        obs.append(kit.box(f'vesper_gun_stripe_{name}', (x - 0.08, -1.1, GUN_Z + 0.2), (x + 0.08, 0.6, GUN_Z + 0.23),
                           'vesper_cinnabar'))
        obs.append(kit.ring(f'vesper_gun_shroud_{name}', 0.9, 1.25, 0.16, 0.0, 'vesper_titanium', at=(x, GUN_Z),
                            n=12))
        obs.append(kit.ring(f'vesper_gun_barrel_{name}', 1.25, MUZZLE_Y, 0.09, 0.045, 'vesper_carbon', at=(x, GUN_Z),
                            n=10))
    return obs


def pods():
    """The launchers' housings on the shoulders behind the canopy, each two tubes' mouths at its front."""
    obs = []
    for name in ('left', 'right'):
        x = side_of(name) * POD_X
        obs.append(kit.box(f'vesper_pod_{name}', (x - 0.42, POD_Y[0], 0.78), (x + 0.42, POD_Y[1], POD_Z),
                           'vesper_gunmetal', bevel=EDGE))
        for k, dx in enumerate((-0.17, 0.17)):
            obs.append(kit.ring(f'vesper_pod_tube_{name}_{k}', POD_Y[1] - 0.02, POD_Y[1] + 0.04, 0.12, 0.08,
                                'vesper_titanium', at=(x + dx, POD_Z - 0.15), n=10))
    return obs


def phaser():
    """The phaser's emitter under the chin: a housing, a collar, and the lens at its front."""
    x, y, z = LENS
    housing = kit.prism('vesper_phaser_housing', kit.chamfered(0.4, 0.26, 0.08), 4.7, y - 0.17, 'vesper_titanium',
                        bevel=EDGE)
    housing.location.z = z
    return [housing,
            kit.ring('vesper_phaser_collar', y - 0.17, y - 0.06, 0.15, 0.0, 'vesper_gunmetal', at=(x, z), n=12),
            kit.ring('vesper_phaser_lens', y - 0.06, y, 0.1, 0.0, 'vesper_lens', at=(x, z), n=12)]


def jets():
    """The jets' blocks, one each side of the nose and one on each tail fin's root, each nozzle a dark mouth on its
    block's face."""
    obs = []
    for name in ('left', 'right'):
        side = side_of(name)
        for block in (NOSE_JET, TAIL_JET):
            (x, y, z), half = block, (0.15, 0.36, 0.17) if block is NOSE_JET else (0.19, 0.36, 0.19)
            x *= side
            where = 'nose' if block is NOSE_JET else 'tail'
            obs.append(kit.box(f'vesper_jet_{where}_{name}', (x - half[0], y - half[1], z - half[2]),
                               (x + half[0], y + half[1], z + half[2]), 'vesper_titanium', bevel=0.015))
    for jet, nozzles in JETS.items():
        for k, ((x, y, z), way) in enumerate(nozzles):
            size = [0.035 if w else 0.08 for w in way]
            obs.append(kit.box(f'vesper_jet_mouth_{jet}_{k}', tuple(c - h for c, h in zip((x, y, z), size)),
                               tuple(c + h for c, h in zip((x, y, z), size)), 'vesper_intake'))
    return obs


def doors():
    """A door over each launcher, hinged at its outer edge: {side: hinge}."""
    hinges = {}
    for name in ('left', 'right'):
        s = side_of(name)
        hinge = pivot(f'vesper_door_hinge_{name}', (s * (POD_X + 0.44), 0.0, POD_Z))
        inner = -s * 0.88
        door = kit.box(f'vesper_door_{name}', (min(inner, 0.0), POD_Y[0] - 0.05, 0.0),
                       (max(inner, 0.0), POD_Y[1] + 0.05, 0.06), 'vesper_porcelain', bevel=0.012)
        stripe = kit.box(f'vesper_door_stripe_{name}', (inner / 2 - 0.07, POD_Y[0] + 0.15, 0.06),
                         (inner / 2 + 0.07, POD_Y[1] - 0.15, 0.08), 'vesper_cinnabar')
        for ob in (door, stripe):
            ob.parent = hinge
        hinges[name] = hinge
    return hinges


def legs():
    """The three legs, each a strut, its sleeve and a pad, hung on its hinge: {leg: hinge}."""
    hinges = {}
    for name, spec in GEAR.items():
        hinge = pivot(f'vesper_gear_hinge_{name}', spec['hinge'])
        length = spec['length']
        parts = [
            kit.prism(f'vesper_gear_strut_{name}', kit.circle(0.11, 8), -length, 0.0, 'vesper_titanium', axis=2),
            kit.prism(f'vesper_gear_sleeve_{name}', kit.circle(0.18, 8), -length * 0.7, -0.15, 'vesper_ceramic',
                      axis=2),
            kit.box(f'vesper_gear_pad_{name}', (-0.28, -0.42, -length - 0.14), (0.28, 0.42, -length),
                    'vesper_porcelain', bevel=0.03),
            kit.box(f'vesper_gear_pad_stripe_{name}', (-0.08, -0.36, -length + 0.0), (0.08, 0.36, -length + 0.03),
                    'vesper_cinnabar'),
        ]
        for ob in parts:
            ob.parent = hinge
        hinges[name] = hinge
    return hinges


def pivot(name, at):
    """An empty to hinge parts on, its children built about it."""
    import bpy
    ob = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = at
    return ob


def build():
    """The ship, its parts by the layer that draws them, and its hinges: ({'hull': [...], 'gear': [...],
    'doors': [...]}, {'gear': {leg: hinge}, 'doors': {door: hinge}})."""
    hull = [meshspec.build(SPEC, MODEL_LOOKS, 'vesper_hull')] + guns() + pods() + phaser() + jets()
    hinges = {'gear': legs(), 'doors': doors()}
    every = lambda named: [ob for h in named.values() for ob in h.children]   # noqa: E731
    return {'hull': hull, 'gear': every(hinges['gear']), 'doors': every(hinges['doors'])}, hinges


def eased(share):
    """A share from 0 to 1 eased in and out, so a part starts and stops gently."""
    share = min(max(share, 0.0), 1.0)
    return share * share * (3 - 2 * share)


def pose_gear(hinges, down):
    """The legs from stowed (0), folded flat under the hull and the wings, to down (1)."""
    t = eased(down)
    for name, hinge in hinges.items():
        (sx, sy), (dx, dy) = GEAR[name]['stowed'], GEAR[name]['down']
        hinge.rotation_euler = (math.radians(sx + (dx - sx) * t), math.radians(sy + (dy - sy) * t), 0.0)


def pose_doors(hinges, open_share):
    """The launchers' doors from shut (0) to open (1), each swinging up and out about its outer edge."""
    t = eased(open_share)
    for name, hinge in hinges.items():
        hinge.rotation_euler = (0.0, math.radians(side_of(name) * DOOR_SWING * t), 0.0)
