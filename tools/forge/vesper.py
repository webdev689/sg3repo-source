"""Vesper 07, the first starship: the owner's model (made in Astra, kept as `specs/vesper-mesh.json`), its nose along
+Y, +Z up, +X its right, 13.1 m long and 14.9 m across the wings, with what the forge adds to fly and fight it: a
blaster on each nacelle's flank, a missile launcher on each shoulder behind the canopy under a door, a phaser under
the chin, jets at the nose and the tail for strafing and turning, and three legs that fold away: one under the chin
and a strut under each wingtip.

Its moving parts hang on hinges (`build`), posed by `pose_gear` and `pose_doors`. Where each effect starts is in
`MOUNTS`, in the ship's frame, so the page lays each effect where its part is; the flight rules fire from the same
places (crates/flight)."""
import math
import os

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

ENGINE_X, EXHAUST_Y = 2.12, -5.06
GUN_X, GUN_Z, MUZZLE_Y = 3.45, 0.35, 1.7
POD_X, POD_Y, POD_Z = 1.2, (-2.0, -0.2), 1.12
LENS = (0.0, 6.6, -0.62)
# Where each effect starts, ship's frame, metres, and the way it points: a bearing from the nose, clockwise.
MOUNTS = {
    'thrust_left': ((-ENGINE_X, EXHAUST_Y, 0.02), math.pi),
    'thrust_right': ((ENGINE_X, EXHAUST_Y, 0.02), math.pi),
    'muzzle_left': ((-GUN_X, MUZZLE_Y, GUN_Z), 0.0),
    'muzzle_right': ((GUN_X, MUZZLE_Y, GUN_Z), 0.0),
    'missile_left': ((-POD_X, -1.0, POD_Z), 0.0),
    'missile_right': ((POD_X, -1.0, POD_Z), 0.0),
    'phaser': (LENS, 0.0),
    # The jets: each pushes the ship the opposite way to the way it fires.
    'nose_left': ((-0.92, 5.0, 0.08), -math.pi / 2),
    'nose_right': ((0.92, 5.0, 0.08), math.pi / 2),
    'nose_front_left': ((-0.7, 5.42, 0.08), 0.0),
    'nose_front_right': ((0.7, 5.42, 0.08), 0.0),
    'tail_left': ((-3.42, -4.0, 0.3), -math.pi / 2),
    'tail_right': ((3.42, -4.0, 0.3), math.pi / 2),
}
# The legs, each on a hinge under the hull: its length, and its turn (about +X, then +Y, degrees) stowed and down.
# The nose's folds back under the chin; the struts under the wingtips fold in under the wings, and stand out past
# them, so the camera high over the ship sees them come down at most headings.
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
    """The jets' blocks: one each side of the nose, firing out and forward, and one on each tail fin's root, firing
    out; each nozzle a dark mouth on its block's face."""
    obs = []
    for name in ('left', 'right'):
        s = side_of(name)
        (nx, ny, nz), _ = MOUNTS[f'nose_{name}']
        obs.append(kit.box(f'vesper_jet_nose_{name}', (nx - s * 0.2 - 0.1, 4.7, nz - 0.12),
                           (nx - s * 0.2 + 0.1, 5.4, nz + 0.12), 'vesper_titanium', bevel=0.015))
        obs.append(kit.box(f'vesper_jet_nose_mouth_{name}', (nx - s * 0.1 - 0.02, 4.88, nz - 0.07),
                           (nx - s * 0.1 + 0.02, 5.12, nz + 0.07), 'vesper_intake'))
        (tx, ty, tz), _ = MOUNTS[f'tail_{name}']
        obs.append(kit.box(f'vesper_jet_tail_{name}', (tx - s * 0.2 - 0.12, ty - 0.35, tz - 0.16),
                           (tx - s * 0.2 + 0.12, ty + 0.35, tz + 0.16), 'vesper_titanium', bevel=0.015))
        obs.append(kit.box(f'vesper_jet_tail_mouth_{name}', (tx - s * 0.1 - 0.02, ty - 0.14, tz - 0.08),
                           (tx - s * 0.1 + 0.02, ty + 0.14, tz + 0.08), 'vesper_intake'))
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
