"""The weapons' layers on the figure: the folding blade drawn (`blade`), folded in the hand (`blade_folded`) and at
the hip (`blade_hip`); the photon rifle in the hands (`rifle`) and slung (`rifle_back`); each sight on it
(`sight_<name>`) and slung with it (`sight_<name>_back`). The blade and the rifle with each sight (`rifle_<name>`)
are drawn as items.

Which shows in a frame is the frame's gear (weapon_moves.py); each layer lays its pieces by it once the frame is placed
(mannequin.Figure `on_place`). Each move that draws the rifle carries its muzzle in each view and frame (`muzzle`), in
its cell's pixels, where the page's fire starts."""
import json
import os

import numpy as np

from mathx import Matrix, Vector
import folding_blade
import fpheld
import layers
import moves
import photon_rifle
import posing
import raster
import rifle
import sights
import weapon_moves
import weaponkit as wk

# the moves that are neither the blade's nor the rifle's whose fist holds the blade's place: the drawn blade is drawn
# in them too, for the page to show it held there
HELD = ('run', 'crouch', 'crouch_walk', 'jump', 'fall', 'land', 'death', 'dead')
DRAWS_BLADE = ('blade_draw', 'blade_holster')
DRAWS_RIFLE = ('rifle_draw', 'rifle_holster')


def _of(prefix):
    return tuple(m for m in moves.MOVES if m.startswith(prefix))


BLADE, RIFLE = _of('blade_'), _of('rifle_')
GENERAL = tuple(m for m in moves.MOVES if m not in BLADE + RIFLE)
MOVES = {'blade': BLADE + HELD, 'blade_folded': DRAWS_BLADE, 'blade_hip': GENERAL + RIFLE + DRAWS_BLADE,
         'rifle': RIFLE, 'rifle_back': GENERAL + BLADE + DRAWS_RIFLE}


# each layer's weapon and the place it shows it in (weapon_moves.py's gear)
PLACE = {'blade': ('blade', 'drawn'), 'blade_folded': ('blade', 'folded'), 'blade_hip': ('blade', 'hip'),
         'rifle': ('rifle', 'hand'), 'rifle_back': ('rifle', 'back')}


def shows(layer, gear):
    """Whether layer `layer` shows its weapon in a frame of `gear`: where the frame puts the weapon in the layer's
    place, or says nothing of it (a move the layer is drawn in, not a draw or a holster)."""
    key, place = PLACE[layer]
    return gear.get(key, place) == place


def _hide(obs, hidden):
    for ob in obs:
        ob.hide_render = ob.hide_render or hidden


def _hung(figure, obs, hold):
    """`obs` (made in a held weapon's frame) worn at `hold` (weapon_moves.py `HIP`, `BACK`), riding its joint."""
    wk.transform(obs, weapon_moves.hold_frame(hold))
    for ob in obs:
        figure.hang(ob, hold[0])
    return obs


def _blade(figure):
    made = folding_blade.build()
    folding_blade.set_state(made, 1.0, 1.0)
    figure.hold('right', made['all'])
    figure.on_place(lambda f, pose, gear: _hide(made['all'], not shows('blade', gear)))
    return made['all']


def _blade_folded(figure):
    made = folding_blade.build()
    figure.hold('right', made['all'])

    def lay(f, pose, gear):
        if shows('blade_folded', gear) and gear.get('right') is not None:
            folding_blade.set_state(made, *gear.get('fold', (1.0, 1.0)), frame=gear['right'])
        else:
            _hide(made['all'], True)
    figure.on_place(lay)
    return made['all']


def _blade_hip(figure):
    obs = _hung(figure, folding_blade.hilt(), weapon_moves.hip(figure.body))
    figure.on_place(lambda f, pose, gear: _hide(obs, not shows('blade_hip', gear)))
    return obs


def _rifle(figure):
    made = photon_rifle.build()
    flash = photon_rifle.flash()
    figure.hold('right', made['body'] + made['cell'])
    figure.hold('flash', flash)

    def lay(f, pose, gear):
        if not shows('rifle', gear):
            _hide(made['body'] + made['cell'] + flash, True)
            return
        if gear.get('left') is not None:   # the cell where the left hand has it, or seated as the rifle's own
            for ob in made['cell']:
                ob.matrix_world = gear['left']
        if gear.get('flash') is not None and gear.get('right') is not None:   # out along the muzzle's way
            for ob in flash:
                ob.matrix_world = Matrix.Translation(gear['flash'].translation) @ gear['right'].to_3x3().to_4x4()
    figure.on_place(lay)
    return made['body'] + made['cell'] + flash


def _rifle_back(figure):
    made = photon_rifle.build()
    obs = _hung(figure, made['body'] + made['cell'], weapon_moves.BACK)
    figure.on_place(lambda f, pose, gear: _hide(obs, not shows('rifle_back', gear)))
    return obs


def _sight(name):
    def make(figure):
        obs = sights.build(name)
        figure.hold('right', obs)
        figure.on_place(lambda f, pose, gear: _hide(obs, not shows('rifle', gear)))
        return obs
    return make


def _sight_back(name):
    def make(figure):
        obs = _hung(figure, sights.build(name), weapon_moves.BACK)
        figure.on_place(lambda f, pose, gear: _hide(obs, not shows('rifle_back', gear)))
        return obs
    return make


def _fitted(name):
    """The rifle with sight `name` fitted, as an item."""
    def make(figure):
        made = photon_rifle.build()
        obs = made['body'] + made['cell'] + sights.build(name)
        figure.hold('right', obs)
        return obs
    return make


def body_scale(body):
    """Body `body`'s pixels a metre past the stage's (specs/<body>-shape.json `scale`)."""
    with open(os.path.join(posing.SPECS, f'{body}-shape.json')) as f:
        return json.load(f).get('scale', 1.0)


def muzzle_at(move, frame, view):
    """The muzzle's middle in the world at `frame` of `move` in `view`: in the hands, or slung on the back."""
    pose, gear = moves.pose(move, frame, view, moves.VIEW_YAW[view])
    M = gear['right'] if shows('rifle', gear) else weapon_moves.worn(pose, weapon_moves.BACK)
    return M @ Vector(rifle.MUZZLE)


def muzzle_cells(move, root, k, elevation):
    """The muzzle in every view and frame of `move`, in the cell's pixels from its top left: [[[x, y], ...frames],
    ...views], its root at `root`, `k` pixels a metre, seen from `elevation` degrees above."""
    out = []
    for view in range(len(moves.VIEW_YAW)):
        at = np.array([tuple(muzzle_at(move, f, view)) for f in range(moves.MOVES[move].frames)])
        x, y, _ = raster.lay_out(at, root, k, elevation)
        out.append([[round(float(a), 2), round(float(b), 2)] for a, b in zip(x, y)])
    return out


def muzzles(body, move, cell, root):
    """The index's mark for a move that draws the rifle: its muzzle (`muzzle_cells`)."""
    if not layers.draws('rifle', move):
        return {}
    import stage
    return {'muzzle': muzzle_cells(move, root, stage.BASE_PX_PER_M * body_scale(body), stage.ELEVATION)}


# the hands' contacts on each held weapon, as first person declares them; a carry or a sight declares none
CONTACTS = {n: fpheld.holds()[n]['contacts'] for n in ('blade', 'rifle')}
layers.add('blade', _blade, moves=MOVES['blade'], item=True, contacts=CONTACTS['blade'])
layers.add('blade_folded', _blade_folded, moves=MOVES['blade_folded'], contacts=CONTACTS['blade'])
layers.add('blade_hip', _blade_hip, moves=MOVES['blade_hip'], contacts={})
layers.add('rifle', _rifle, moves=MOVES['rifle'], contacts=CONTACTS['rifle'])
layers.add('rifle_back', _rifle_back, moves=MOVES['rifle_back'], contacts={})
for _name in sights.NAMES:
    layers.add(f'sight_{_name}', _sight(_name), moves=MOVES['rifle'], contacts={})
    layers.add(f'sight_{_name}_back', _sight_back(_name), moves=MOVES['rifle_back'], contacts={})
    layers.add(f'rifle_{_name}', _fitted(_name), moves=(), item=True, contacts={})
moves.MARKS.append(muzzles)
