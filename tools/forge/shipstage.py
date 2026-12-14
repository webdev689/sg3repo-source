"""The ships' stage: the figure's stage (stage.py) with its camera behind the ship and a little above it, looking
along the ship's nose and down `ELEVATION` degrees, as the testspace's camera chases it.

The ship is drawn at each view of a grid: turned off the camera's way by each of `YAWS` (nose right is positive), its
nose raised by each of `PITCHES`, and banked by each of `ROLLS` (right wing down is positive), in that order: a turn
about the camera's up, then about the ship's right, then about its nose. The lights ride the camera, the figure's own
lights pitched down with it, so every view is lit alike, from the page's upper left. One metre at the ship is
`PX_PER_M` pixels on the page."""
import math

import numpy as np

import raster

PX_PER_M = 10.0
ELEVATION = 12.0
YAWS = (-30.0, -20.0, -10.0, 0.0, 10.0, 20.0, 30.0)
PITCHES = (-20.0, -10.0, 0.0, 10.0, 20.0)
ROLLS = (-45.0, -30.0, -15.0, 0.0, 15.0, 30.0, 45.0)
WORK = (224, 176)                    # the work frame: room for the ship in any view, gear down, plumes at full
ORIGIN = (WORK[0] // 2, WORK[1] // 2)   # where the ship's middle lands on it
DEPTH_BASE, DEPTH_SCALE = -16.0, 2000.0   # a depth from 16 m before the middle to 16 m behind, in half millimetres
SAMPLES = 32
MAX_EDGE = 0.2   # metres: the raster splits a ship's triangles until they span about two pixels


def views(yaws=YAWS, pitches=PITCHES, rolls=ROLLS):
    """Every view of the grid as (yaw, pitch, roll) in degrees, rolls fastest: a view's number is its place here."""
    return [(y, p, r) for y in yaws for p in pitches for r in rolls]


def euler(view):
    """A view as the turn Blender gives an object in rotation mode 'YXZ': (about X, about Y, about Z), radians."""
    yaw, pitch, roll = (math.radians(a) for a in view)
    return pitch, roll, -yaw


def turned(view):
    """A view's turn as a matrix, the ship's frame to the stage's: about Z by -yaw, X by pitch, then Y by roll."""
    yaw, pitch, roll = (math.radians(a) for a in view)
    cz, sz, cx, sx = math.cos(-yaw), math.sin(-yaw), math.cos(pitch), math.sin(pitch)
    cy, sy = math.cos(roll), math.sin(roll)
    rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    return rz @ rx @ ry


def axes():
    """The camera's right, up and forward in the stage."""
    e = math.radians(ELEVATION)
    return (np.array([1.0, 0.0, 0.0]), np.array([0.0, math.sin(e), math.cos(e)]),
            np.array([0.0, math.cos(e), -math.sin(e)]))


def project(pts):
    """Points in the stage onto the work frame: (x, y, depth), depth along the camera's forward."""
    return raster.lay_out(np.asarray(pts, np.float64), ORIGIN, PX_PER_M, ELEVATION)


def unproject(xs, ys, depth):
    """The points in the stage under pixel centres `xs`, `ys` (arrays) at `depth` along the camera's forward."""
    right, up, fwd = axes()
    a = (np.asarray(xs, np.float64) - ORIGIN[0]) / PX_PER_M
    b = (ORIGIN[1] - np.asarray(ys, np.float64)) / PX_PER_M
    return a[..., None] * right + b[..., None] * up + np.asarray(depth, np.float64)[..., None] * fwd


def pitched(v, angle):
    """Vector `v` turned down about +X by `angle` radians, as the camera is pitched down from the figure's."""
    x, y, z = v
    c, s = math.cos(angle), math.sin(angle)
    return [x, y * c + z * s, -y * s + z * c]


def setup(samples=SAMPLES, threads=2):
    """The scene set for the ships: the figure's stage at the ships' scale, its camera behind and a little above, its
    lights pitched with it, the ship's middle on `ORIGIN`."""
    import bpy
    import stage
    from mathx import Vector
    figure = stage.ELEVATION   # the lights are set for the figure's camera, this far down
    stage.PX_PER_M, stage.ELEVATION = PX_PER_M, ELEVATION
    raster.MAX_EDGE = MAX_EDGE
    cam = stage.setup(samples, threads)
    cam.data.clip_end = 400.0
    stage.resize(*WORK, below=WORK[1] - ORIGIN[1])
    pitch = math.radians(ELEVATION - figure)
    for name in ('key', 'fill', 'top'):
        bpy.data.objects[name].rotation_euler = Vector(pitched(stage.LIGHT[name][:3], pitch)).to_track_quat(
            '-Z', 'Y').to_euler()
    return cam


def facing_square(size=1.5):
    """The corners of a square at the middle turned square to the camera, for measuring the stage's light."""
    right, up, _ = axes()
    return [tuple(float(c) for c in (a * right + b * up) * size) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
