"""Every move the forge draws, by its Stargrim name: what plays it, how many frames a view it has, and how far below
the ground its work frame reaches.

A move is a function (frame, view, yaw) -> (pose, gear) (posing.py). A module that brings new moves adds them to
`MOVES` with `add`; the blade's draw and holster and the rifle's are the weapons' own (weapon_moves.py)."""
from collections import namedtuple

import agility
import blade
import keyed
import rifle
import weapon_moves

Move = namedtuple('Move', 'play frames below', defaults=(12,))
MOVES = {}
MARKS = []   # each `mark(body, move, cell, root)`: what a move's index entry carries beside its frames (a muzzle)


def add(name, play, frames, below=12):
    """Register move `name`; a name taken twice is a mistake."""
    assert name not in MOVES, f'move {name} is already registered'
    MOVES[name] = Move(play, frames, below)


def marks(body, move, cell, root):
    """Everything the registered marks (`MARKS`) give body `body`'s move `move`, drawn in `cell` about `root`."""
    out = {}
    for mark in MARKS:
        out.update(mark(body, move, cell, root))
    return out


def frame_of(play, frame):
    """A one-frame move that holds frame `frame` of another."""
    def held_frame(_frame, view, yaw):
        return play(frame, view, yaw)
    return held_frame


DOWN = 60   # a body lying its length on the ground reaches this far below the root on screen
VIEW_YAW = [-45.0 * k for k in range(8)]   # view k: the body turned k eighths of a turn to the viewer's left

add('idle', keyed.idle, 1)
add('walk', keyed.walk, 4)
add('run', agility.run, 4)
add('crouch', agility.crouch, 1)
add('crouch_walk', agility.crouch_walk, 4)
add('jump', agility.jump, 3)
add('fall', frame_of(agility.jump, 2), 1)
add('land', frame_of(agility.jump, 0), 1)
add('mantle', agility.mantle, 4)
add('vault', agility.vault, 4)
add('roll', agility.roll, 6)
add('hurt', keyed.hurt, 1)
add('death', keyed.death, keyed.DEATH_FRAMES, DOWN)
add('dead', keyed.dead, 1, DOWN)

add('blade_idle', keyed.carry_idle, 1)
add('blade_walk', keyed.carry_walk, 4)
add('blade_run', agility.run, 4)
for _stroke in blade.STROKES:
    add(f'blade_{_stroke}', blade.blow(_stroke), blade.FRAMES)
    add(f'blade_{_stroke}_walk', blade.blow_walking(_stroke), blade.FRAMES)
add('blade_attack', keyed.attack, 6)
add('blade_parry', blade.parry, 3)

add('rifle_ready', rifle.ready, 1)
add('rifle_walk', rifle.walk, 4)
add('rifle_run', rifle.run, 4)
add('rifle_shot', rifle.shot, len(rifle.SHOT))
add('rifle_reload', rifle.reload, len(rifle.CELL))
add('rifle_shot_walk', rifle.shot_walk, len(rifle.SHOT))
add('rifle_reload_walk', rifle.reload_walk, len(rifle.CELL))
for _name, (_play, _frames) in weapon_moves.MOVES.items():
    add(_name, _play, _frames)


def pose(name, frame, view, yaw):
    """Frame `frame` of move `name` in `view`, the body turned `yaw` degrees: its pose and its gear, which names the
    frame (`key`) for what is laid afresh each frame through the move's keys (hair that hangs)."""
    p, gear = MOVES[name].play(frame, view, yaw)
    gear.setdefault('fist', {'L': False, 'R': False})
    return p, {**gear, 'key': (name, frame, view, yaw)}
