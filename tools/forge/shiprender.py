"""The ships' one entry: draw every ship's layers at every heading and every effect's frames onto sheets, with the
index (sheets.py).

    python -I tools/forge/shiprender.py --out forge-out
    python -I tools/forge/shiprender.py --out forge-out --headings 8      (a quick look: eight headings)

Needs Blender as a Python module (bpy 5.2.3 on Python 3.13). The sheets and `ships.json` go to `<out>/ships/`, all
drawn anew each run. A ship's layers: its hull, still; its gear from stowed to down; its launchers' doors from shut to
open. An effect with a way is drawn at as many ways as a ship has headings."""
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

GEAR_FRAMES = 6
DOOR_FRAMES = 4


def remove(obs):
    """Take objects and everything hung on them out of the scene."""
    for ob in obs:
        for child in list(ob.children_recursive):
            bpy.data.objects.remove(child, do_unlink=True)
        bpy.data.objects.remove(ob, do_unlink=True)


def ship(drawn, light, tmp, headings, say):
    """Vesper's layers at every heading, into `drawn`."""
    parts, hinges = vesper.build()
    drawer = shipdraw.Drawer(parts, light, tmp)
    for layer, frames in (('hull', 1), ('gear', GEAR_FRAMES), ('doors', DOOR_FRAMES)):
        for f in range(frames):
            share = f / max(frames - 1, 1)
            vesper.pose_gear(hinges['gear'], share if layer == 'gear' else 1.0)
            vesper.pose_doors(hinges['doors'], share if layer == 'doors' else 0.0)
            for h in range(headings):
                what = f'vesper {layer} frame {f} heading {h}'
                drawn.append((('ship', 'vesper', layer, f, h), drawer.frame(layer, shipstage.yaw_of(h, headings),
                                                                          what)))
            say(f'vesper {layer} frame {f}')
    remove([drawer.root])


def effects(drawn, light, tmp, headings, say):
    """Every effect's frames at every way it has, into `drawn`."""
    for name, (ways, frames, build) in shipfx.EFFECTS.items():
        ways = headings if ways > 1 else 1
        for f in range(frames):
            drawer = shipdraw.Drawer({name: build(f)}, light, tmp)
            for w in range(ways):
                what = f'{name} frame {f} way {w}'
                drawn.append((('effect', name, None, f, w), drawer.frame(name, shipstage.yaw_of(w, ways), what)))
            remove([drawer.root])
        say(name)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--out', default='forge-out')
    ap.add_argument('--headings', type=int, default=shipstage.HEADINGS, help='headings a turn is drawn at')
    ap.add_argument('--samples', type=int, default=shipstage.SAMPLES)
    ap.add_argument('--threads', type=int, default=2, help="the machine's cores Cycles may use")
    args = ap.parse_args(argv)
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
        ship(drawn, light, tmp, args.headings, say)
        effects(drawn, light, tmp, args.headings, say)
    origin = (shipstage.WORK // 2, shipstage.WORK - shipstage.WORK // 2)
    index = sheets.write(os.path.join(args.out, 'ships'), drawn, origin, args.headings, {'vesper': vesper.MOUNTS})
    say(f'{len(index["pages"])} pages, {sum(f is not None for _, f in drawn)} frames, origin {origin}')


if __name__ == '__main__':
    main()
