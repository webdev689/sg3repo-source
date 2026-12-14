"""What a ship's engines, jets and weapons put out, and the drone they practise on, each built for one frame of its
effect pointing its way along +Y from its origin, where the page lays it on its mount (vesper.py `MOUNTS`).

A plume, a jet's puff, a muzzle's flash and a bolt are light of their own: leaves of glow lying flat in the ship's
plane, stacked so the hottest lies on top and shows from above, each a palette step, so the raster alone draws them.
What has no way (a blast, a spark, the phaser's burn) faces the camera and is drawn once. A missile and the drone are
solid and lit like the ship. Each frame of a flicker is its own shape, made the same every run."""
import math

import materials
import shipstage
import weaponkit as kit

GLOWS = {
    'fx_plume_outer': ('photon', 8), 'fx_plume_mid': ('photon', 11), 'fx_plume_core': ('photon', 14),
    'fx_plume_hot': ('photon', 15), 'fx_gas_outer': ('gunmetal', 11), 'fx_gas_core': ('gunmetal', 14),
    'fx_bolt_outer': ('ember', 9), 'fx_bolt_core': ('ember', 13), 'fx_flash_outer': ('ember', 10),
    'fx_flash_core': ('ember', 14), 'fx_fire_outer': ('hazard', 9), 'fx_fire_core': ('hazard', 14),
    'fx_blast_ember': ('ember', 7), 'fx_blast_fire': ('hazard', 10), 'fx_blast_core': ('hazard', 14),
    'fx_smoke': ('void', 4), 'fx_smoke_dark': ('void', 2), 'fx_beam_outer': ('photon', 12),
    'fx_beam_core': ('photon', 15), 'fx_drone_lamp': ('ember', 10),
}
LIT = {'fx_missile_body': ('ceramic', 12, 0.5, 0.1), 'fx_missile_nose': ('ember', 8, 0.45, 0.0),
       'fx_missile_fin': ('gunmetal', 6, 0.45, 0.6), 'fx_drone_body': ('gunmetal', 7, 0.45, 0.6),
       'fx_drone_panel': ('hazard', 9, 0.5, 0.0), 'fx_drone_lamp_off': ('ember', 4, 0.4, 0.0)}
for _name, (_ramp, _step) in GLOWS.items():
    materials.add(_name, materials.Look(_ramp, _step, glow=True))
for _name, (_ramp, _step, _rough, _metal) in LIT.items():
    materials.add(_name, materials.Look(_ramp, _step, rough=_rough, metal=_metal, spec=0.5, curve='gun'))

STACK = 0.03   # metres each leaf lies over the one under it


def leaf(name, outline, mat, layer=0, facing=False):
    """A flat leaf of material `mat` with `outline` [(u, v), ...] about its middle: in the ship's plane (u right, v
    its way), `layer` leaves up; or `facing` the camera (u right, v up the page), `layer` leaves nearer."""
    import bpy
    e = math.radians(shipstage.ELEVATION)
    if facing:
        up, toward = (0.0, math.sin(e), math.cos(e)), (0.0, -math.cos(e), math.sin(e))
        place = [tuple(u * (c == 0) + v * up[c] + layer * STACK * toward[c] for c in range(3)) for u, v in outline]
    else:
        place = [(u, v, layer * STACK) for u, v in outline]
    me = bpy.data.meshes.new(name)
    me.from_pydata(place, [], [list(range(len(place)))])
    me.materials.append(kit.material(mat))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def taper(length, width, start=0.0, head=0.18, tail=1.4, n=12):
    """A flame's outline along +v from `start`: swelling over its first `head` share to `width`, then narrowing to a
    point at `length`, the narrowing's power `tail`."""
    side = []
    for k in range(1, n):
        t = k / n
        half = width / 2 * (math.sqrt(t / head) if t < head else (1 - (t - head) / (1 - head)) ** tail)
        side.append((half, start + t * length))
    return [(0.0, start)] + side + [(0.0, start + length)] + [(-u, v) for u, v in reversed(side)]


def blob(r, n=16, rough=0.0, seed=0.0, squash=1.0):
    """A round outline of radius `r`, its edge ragged by `rough` of it, the same every run for one `seed`."""
    return [(r * (1 + rough * math.sin(3 * a + seed) * math.cos(5 * a - 2 * seed)) * math.cos(a),
             squash * r * (1 + rough * math.sin(3 * a + seed) * math.cos(5 * a - 2 * seed)) * math.sin(a))
            for a in (2 * math.pi * k / n for k in range(n))]


def star(r_out, r_in, points, turn=0.0):
    """A star's outline, `points` tips at `r_out` and the notches between at `r_in`, its first tip along +v."""
    return [((r_out if k % 2 == 0 else r_in) * math.sin(turn + math.pi * k / points),
             (r_out if k % 2 == 0 else r_in) * math.cos(turn + math.pi * k / points)) for k in range(2 * points)]


FLICKER = (1.0, 0.84, 0.93)   # each frame's length, of the flame's full


def plume(high):
    """An engine's plume, low or `high` power: an outer flame, a middle and a core, the high's longer with a white-hot
    heart, and a disc lighting the nozzle's mouth."""
    def frame(f):
        k = FLICKER[f]
        sizes = ((5.6, 1.5), (3.8, 1.1), (2.2, 0.75), (0.9, 0.42)) if high else ((2.6, 1.15), (1.6, 0.8), (0.8, 0.5))
        mats = ('fx_plume_outer', 'fx_plume_mid', 'fx_plume_core', 'fx_plume_hot')
        obs = [leaf(f'fx_plume_{n}', taper(length * (k if n else 1.0 + 0.5 * (k - 1.0)), width, start=-0.1),
                    mats[n], layer=n) for n, (length, width) in enumerate(sizes)]
        mouth = kit.ring('fx_plume_mouth', -0.04, 0.0, 0.3, 0.0, 'fx_plume_core', n=14)
        return obs + [mouth]
    return frame


def puff(f):
    """A jet's puff of gas: a short burst, at its fullest, then thinning."""
    length, width, core = ((0.7, 0.4, True), (1.2, 0.7, True), (1.4, 0.8, False))[f]
    obs = [leaf('fx_gas_outer', taper(length, width, head=0.35, tail=0.8), 'fx_gas_outer')]
    if core:
        obs.append(leaf('fx_gas_core', taper(length * 0.55, width * 0.5, head=0.35), 'fx_gas_core', layer=1))
    return obs


def flash(f):
    """A blaster's muzzle flash: a star thrown forward, then smaller."""
    k = (1.0, 0.72, 0.45)[f]
    return [leaf('fx_flash_outer', [(u * k, v * k + 0.35 * k) for u, v in star(1.2, 0.4, 4)], 'fx_flash_outer'),
            leaf('fx_flash_core', taper(1.3 * k, 0.36 * k, head=0.3), 'fx_flash_core', layer=1)]


def bolt(f):
    """A blaster's bolt, its middle on its origin, flying along +v."""
    return [leaf('fx_bolt_outer', taper(2.6, 0.46, start=-1.3, head=0.75, tail=0.7), 'fx_bolt_outer'),
            leaf('fx_bolt_core', taper(1.9, 0.2, start=-0.9, head=0.75, tail=0.7), 'fx_bolt_core', layer=1)]


MISSILE_SCALE = 1.4   # the missile drawn a size up, so it reads at the ship's scale


def missile(f):
    """A missile, its middle on its origin, flying along +v, drawn `MISSILE_SCALE` its size: a lit body, a red nose,
    four fins, and its motor's fire behind it, flickering."""
    body = kit.ring('fx_missile_body', -0.7, 0.5, 0.13, 0.0, 'fx_missile_body', n=10)
    nose = kit.loft('fx_missile_nose', [[(x, y, z) for x, z in kit.circle(r, 10)] for y, r in
                                        ((0.5, 0.13), (0.68, 0.1), (0.82, 0.03))], 'fx_missile_nose', smooth=True)
    fins = [kit.box(f'fx_missile_fin_{k}', (-0.02, -0.7, 0.0), (0.02, -0.4, 0.26), 'fx_missile_fin') for k in range(4)]
    for k, fin in enumerate(fins):
        fin.rotation_euler = (0.0, math.pi / 4 + k * math.pi / 2, 0.0)
    k = FLICKER[f]
    fire = [leaf('fx_fire_outer', [(u, -v) for u, v in taper(1.5 * k, 0.36, start=0.68)], 'fx_fire_outer'),
            leaf('fx_fire_core', [(u, -v) for u, v in taper(0.8 * k, 0.18, start=0.68)], 'fx_fire_core', layer=1)]
    obs = [body, nose] + fins + fire
    for ob in obs:
        ob.scale = (MISSILE_SCALE,) * 3
    return obs


BLAST = ((0.9, 1.0, 1.0, 1.0, 0.0), (2.0, 1.0, 1.0, 0.7, 0.0), (3.1, 1.0, 0.9, 0.5, 0.0), (3.9, 1.0, 0.75, 0.3, 0.6),
         (4.5, 0.9, 0.55, 0.0, 0.8), (4.9, 0.75, 0.3, 0.0, 0.9), (5.2, 0.5, 0.0, 0.0, 1.0), (5.4, 0.0, 0.0, 0.0, 1.0))


def blast(f):
    """A missile's blast, facing the camera, over eight frames: a white-hot flash swelling into fire and embers, then
    a ring of smoke thinning out. Each frame: its radius, and the share of it the smoke, the embers, the fire and the
    core take, each over the one before."""
    r, ember, fire, core, smoke = BLAST[f]
    parts = ((smoke, 'fx_smoke' if f < len(BLAST) - 1 else 'fx_smoke_dark', 0.16), (ember, 'fx_blast_ember', 0.2),
             (fire, 'fx_blast_fire', 0.2), (core, 'fx_blast_core', 0.2))
    return [leaf(f'fx_blast_{n}', blob(r * share, 20, rough, seed=f + n), mat, layer=n, facing=True)
            for n, (share, mat, rough) in enumerate(parts) if share]


def spark(f):
    """A bolt's spark where it strikes, facing the camera: a flare that fades over four frames."""
    k = (0.7, 1.0, 0.75, 0.4)[f]
    return [leaf('fx_spark_outer', star(1.3 * k, 0.45 * k, 4, turn=f * 0.4), 'fx_flash_outer', facing=True),
            leaf('fx_spark_core', blob(0.42 * k, 10), 'fx_blast_core', layer=1, facing=True)]


def burn(f):
    """The phaser's burn, facing the camera: at its lens as it fires and where its beam strikes, flickering."""
    k = (1.0, 0.8, 1.15)[f]
    return [leaf('fx_burn_outer', blob(0.95 * k, 14, 0.12, seed=f), 'fx_beam_outer', facing=True),
            leaf('fx_burn_core', blob(0.45 * k, 10), 'fx_beam_core', layer=1, facing=True)]


def drone(f):
    """The practice drone the weapons are tried on: an octagonal hub with hazard panels round it and a cap, and a
    lamp on top that blinks (frame 1 dark)."""
    hub = kit.prism('fx_drone_hub', kit.chamfered(5.6, 5.6, 1.6), -0.6, 0.6, 'fx_drone_body', axis=2, bevel=0.06)
    cap = kit.prism('fx_drone_cap', kit.chamfered(3.2, 3.2, 1.0), 0.6, 1.05, 'fx_drone_body', axis=2, bevel=0.04)
    panels = []
    for k in range(4):
        panel = kit.box(f'fx_drone_panel_{k}', (-0.9, 2.78, -0.36), (0.9, 2.84, 0.36), 'fx_drone_panel')
        panel.rotation_euler = (0.0, 0.0, k * math.pi / 2)
        panels.append(panel)
    lamp = kit.box('fx_drone_lamp', (-0.28, -0.28, 1.05), (0.28, 0.28, 1.3),
                   'fx_drone_lamp' if f == 0 else 'fx_drone_lamp_off')
    return [hub, cap, lamp] + panels


# Each effect: how many ways it is drawn (64 for one with a way, 1 for one that faces the camera), its frames, and
# what builds a frame.
EFFECTS = {
    'plume_low': (shipstage.HEADINGS, 3, plume(False)),
    'plume_high': (shipstage.HEADINGS, 3, plume(True)),
    'puff': (shipstage.HEADINGS, 3, puff),
    'muzzle': (shipstage.HEADINGS, 3, flash),
    'bolt': (shipstage.HEADINGS, 1, bolt),
    'missile': (shipstage.HEADINGS, 2, missile),
    'blast': (1, len(BLAST), blast),
    'spark': (1, 4, spark),
    'burn': (1, 3, burn),
    'drone': (1, 2, drone),
}
