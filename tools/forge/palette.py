"""Stargrim's palette (shared/palette.json) and the grade that lays every rendered pixel on it.

The palette is sixteen named ramps of sixteen colours, dark to light. Each material names a ramp and a base step and
is rendered in that step's colour (materials.py). The grade keeps the render's light and takes the colour from the
ramp: a pixel's light is its brightness over what a surface of its colour facing the camera shows under the stage's
lights (`light`, measured once a run), and the pixel takes the ramp's step whose brightness lies nearest the base
step's times that light, nearness judged by lightness as the eye sees it. A surface facing the camera keeps its base
step; one turned toward the key light rises along the ramp, one turned away falls."""
import json
import os

import numpy as np

PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'shared', 'palette.json')
_RAMPS = {}


def ramps(path=PATH):
    """Every ramp by name: (16, 3) uint8 sRGB, dark to light."""
    if not _RAMPS:
        with open(path) as f:
            for r in json.load(f)['ramps']:
                _RAMPS[r['name']] = np.array([[int(h[i:i + 2], 16) for i in (1, 3, 5)] for h in r['steps']], np.uint8)
    return _RAMPS


def to_linear(c8):
    """sRGB 0-255 to linear light 0-1."""
    c = np.asarray(c8, np.float64) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def luminance(lin):
    """Linear light's luminance (Rec. 709)."""
    lin = np.asarray(lin, np.float64)
    return lin[..., 0] * 0.2126 + lin[..., 1] * 0.7152 + lin[..., 2] * 0.0722


def lightness(y):
    """Luminance as the eye sees it: CIE L*, 0 to 100."""
    y = np.asarray(y, np.float64)
    return np.where(y > 216 / 24389, 116 * np.cbrt(y) - 16, y * 24389 / 27)


def base_colour(ramp, step):
    """The linear colour a material of ramp `ramp`, base step `step`, is rendered in."""
    return tuple(float(c) for c in to_linear(ramps()[ramp][step]))


def steps(rgb8, ramp, step, light):
    """The ramp step each rendered pixel (N, 3 sRGB) of a material on `ramp` at base `step` takes, under the stage's
    `light` (a camera-facing surface's brightness over its colour's)."""
    ramp_y = luminance(to_linear(ramps()[ramp]))
    want = luminance(to_linear(rgb8)) / light
    return np.abs(lightness(ramp_y)[None, :] - lightness(want)[:, None]).argmin(axis=1)


def grade(work, ids, table, light):
    """The frame `work` (h, w, 4) with every drawn pixel laid on its material's ramp. `ids` gives each pixel's material
    id, `table` each id's (ramp, base step). A drawn pixel with no ramp is a mistake: every colour a figure shows is the
    palette's."""
    out = work.copy()
    drawn = work[..., 3] > 0
    for mid in np.unique(ids[drawn]):
        if int(mid) not in table:
            raise ValueError(f'material id {int(mid)} is drawn but names no palette ramp')
        ramp, step = table[int(mid)]
        m = drawn & (ids == mid)
        out[m, :3] = ramps()[ramp][steps(work[m, :3], ramp, step, light)]
    return out


def colours():
    """Every palette colour as one 24-bit number each."""
    every = np.concatenate(list(ramps().values())).astype(np.int64)
    return set((every[:, 0] << 16 | every[:, 1] << 8 | every[:, 2]).tolist())


def off_palette(rgba):
    """How many drawn pixels of an RGBA strip are not palette colours."""
    rgba = np.asarray(rgba)
    drawn = rgba[..., 3] > 0
    px = rgba[drawn][:, :3].astype(np.int64)
    keys = px[:, 0] << 16 | px[:, 1] << 8 | px[:, 2]
    return int((~np.isin(keys, list(colours()))).sum())
