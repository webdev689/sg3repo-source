"""The ships' stage: the figure's stage (stage.py) with its camera raised high over the ship, looking down
`ELEVATION` degrees, and the ship turned through `HEADINGS` headings under it.

A heading is the way the nose points on the page as the flight rules count a bearing: heading 0 up the page (north),
each next one a turn of 360 / `HEADINGS` degrees clockwise. The lights ride the camera, the figure's own lights
pitched down with it, so every heading is lit alike, from the page's upper left. One metre on the ground is `PX_PER_M`
pixels across the page and `PX_PER_M * sin(ELEVATION)` up it, as the testspace draws its space."""
import math

import numpy as np

import raster

PX_PER_M = 7.0
ELEVATION = 60.0
HEADINGS = 64
WORK = 176                          # the work frame's side: room for the ship at any heading, gear down
DEPTH_BASE, DEPTH_SCALE = -16.0, 2000.0   # a depth from 16 m before the middle to 16 m behind, in half millimetres
SAMPLES = 32
MAX_EDGE = 0.3   # metres: the raster splits a ship's triangles until they span two or three pixels


def yaw_of(heading, headings=HEADINGS):
    """The turn about +Z, radians, that points a model's nose (+Y) at `heading` of `headings`, clockwise from north."""
    return -2 * math.pi * heading / headings


def pitched(v, angle):
    """Vector `v` turned down about +X by `angle` radians, as the camera is pitched down from the figure's."""
    x, y, z = v
    c, s = math.cos(angle), math.sin(angle)
    return [x, y * c + z * s, -y * s + z * c]


def setup(samples=SAMPLES, threads=2, work=WORK):
    """The scene set for the ships: the figure's stage at the ships' scale, its camera raised and its lights pitched
    with it, the middle of a work frame `work` pixels square on the origin."""
    import bpy
    import stage
    from mathx import Vector
    figure = stage.ELEVATION   # the lights are set for the figure's camera, this far down
    stage.PX_PER_M, stage.ELEVATION = PX_PER_M, ELEVATION
    raster.MAX_EDGE = MAX_EDGE
    cam = stage.setup(samples, threads)
    cam.data.clip_end = 400.0
    stage.resize(work, work, below=work // 2)
    pitch = math.radians(ELEVATION - figure)
    for name in ('key', 'fill', 'top'):
        bpy.data.objects[name].rotation_euler = Vector(pitched(stage.LIGHT[name][:3], pitch)).to_track_quat(
            '-Z', 'Y').to_euler()
    return cam


def project(pts, work=WORK):
    """Points in the world onto a work frame `work` square: (x, y, depth), depth along the camera's forward."""
    return raster.lay_out(np.asarray(pts, np.float64), (work // 2, work - work // 2), PX_PER_M, ELEVATION)


def facing_square(size=1.5):
    """The corners of a square at the middle turned square to the camera, for measuring the stage's light."""
    e = math.radians(ELEVATION)
    right = np.array([1.0, 0.0, 0.0])
    up = np.array([0.0, math.sin(e), math.cos(e)])
    return [tuple(float(c) for c in (a * right + b * up) * size) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
