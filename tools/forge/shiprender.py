"""The ships' one entry: draw every ship's layers in every view of the grid and every free effect's frames onto
sheets, with the index (sheets.py).

    python -I tools/forge/shiprender.py --out forge-out
    python -I tools/forge/shiprender.py --out forge-out --quick      (a look at the grid's corners and middle)

Needs Blender as a Python module (bpy 5.2.3 on Python 3.13). The sheets and `ships.json` go to `<out>/ships/`, all
drawn anew each run. A ship's layers: its hull; each leg from stowed to down; each launcher's door from shut to open;
and what starts on it (shipfx.py `MOUNTED`): the plumes, the jets' puffs, the muzzles' flashes, the lens alight."""
import argparse
import os
import sys
import tempfile
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402

import drawing  # noqa: E402
import sheets  # noqa: E402
import shipdraw  # noqa: E402
import shipfx  # noqa: E402
import shipstage  # noqa: E402
import vesper  # noqa: E402

GEAR_FRAMES = 5
DOOR_FRAMES = 3
QUICK = ((-30.0, 0.0, 30.0), (-20.0, 0.0, 20.0), (-45.0, 0.0, 45.0))


def remove(obs):
    """Take objects and everything hung on them out of the scene."""
    for ob in obs:
        for child in list(ob.children_recursive):
            bpy.data.objects.remove(child, do_unlink=True)
        bpy.data.objects.remove(ob, do_unlink=True)


def ship(drawn, light, tmp, views, say):
    """Vesper's layers in every view, into `drawn`; its paint's channels and patterns."""
    parts, hinges = vesper.build()
    layers = {'hull': [parts['hull']]}
    for moving in ('gear', 'doors'):
        layers[moving] = [list(h.children) for h in hinges[moving].values()]
    for name, (frames, build) in shipfx.MOUNTED.items():
        for f in range(frames):
            layers[f'{name}:{f}'] = [build(f)]
    drawer = shipdraw.Drawer(layers, light, tmp, {**vesper.PAINT, **shipfx.PAINT}, list(vesper.PATTERNS.values()))
    named = {'gear': [f'gear_{leg}' for leg in hinges['gear']], 'doors': [f'door_{side}' for side in hinges['doors']]}
    for v, view in enumerate(views):
        drawer.view(view)
        for moving, frames, pose in (('gear', GEAR_FRAMES, vesper.pose_gear),
                                     ('doors', DOOR_FRAMES, vesper.pose_doors)):
            for f in range(frames):
                pose(hinges[moving], f / (frames - 1))
                bpy.context.view_layer.update()
                for name, cut in zip(named[moving], drawer.frame(moving, f'vesper {moving} {f} view {view}')):
                    drawn.append((('ship', 'vesper', name, f, v), cut))
        drawn.append((('ship', 'vesper', 'hull', 0, v), drawer.frame('hull', f'vesper hull view {view}')[0]))
        for name, (frames, _) in shipfx.MOUNTED.items():
            for f in range(frames):
                drawn.append((('ship', 'vesper', name, f, v), drawer.frame(f'{name}:{f}', name)[0]))
        if v % 7 == 6 or v == len(views) - 1:
            say(f'vesper: {v + 1} of {len(views)} views')
    remove([drawer.root])
    return {'channels': [{'name': n, 'ramp': r, 'step': s} for n, r, s in vesper.CHANNELS],
            'patterns': list(vesper.PATTERNS)}


def effects(drawn, light, tmp, say):
    """Every free effect's frames, facing the camera, into `drawn`."""
    for name, (frames, build) in shipfx.WORLD.items():
        for f in range(frames):
            drawer = shipdraw.Drawer({name: [build(f)]}, light, tmp, {}, [])
            drawer.view((0.0, 0.0, 0.0))
            drawn.append((('effect', name, None, f, 0), drawer.frame(name, f'{name} frame {f}')[0]))
            remove([drawer.root])
        say(name)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--out', default='forge-out')
    ap.add_argument('--quick', action='store_true', help="the grid's corners and middle alone")
    ap.add_argument('--samples', type=int, default=shipstage.SAMPLES)
    ap.add_argument('--threads', type=int, default=2, help="the machine's cores Cycles may use")
    args = ap.parse_args(argv)
    grid = QUICK if args.quick else (shipstage.YAWS, shipstage.PITCHES, shipstage.ROLLS)
    start = time.time()

    def say(what):
        print(f'{time.time() - start:7.1f}s  {what}', flush=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    shipstage.setup(args.samples, args.threads)
    drawn = []
    with tempfile.TemporaryDirectory() as folder:
        tmp = os.path.join(folder, 'frame.png')
        light = drawing.measure_light(tmp, shipstage.facing_square())
        say(f'the stage measured, light {light:.3f}')
        meta = ship(drawn, light, tmp, shipstage.views(*grid), say)
        effects(drawn, light, tmp, say)
    views = {'yaws': list(grid[0]), 'pitches': list(grid[1]), 'rolls': list(grid[2])}
    index = sheets.write(os.path.join(args.out, 'ships'), drawn, shipstage.ORIGIN, views, {'vesper': meta})
    say(f'{len(index["pages"])} pages, {sum(f is not None for _, f in drawn)} frames')


if __name__ == '__main__':
    main()
