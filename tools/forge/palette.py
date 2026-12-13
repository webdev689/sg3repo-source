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


# Each class of material's light (`Look.curve`), the shading the owner chose: darker in the middle and brighter at the
# top than a matte light gives, each on its own ramp so it keeps its hue. Set by hand, by eye: (a face's light as a
# share of its base step's, the share it is drawn at)
CURVES = {'skin': ((0.0, 0.15, 0.45, 0.75, 0.95, 1.1, 1.25, 9.0), (0.0, 0.05, 0.28, 0.72, 1.75, 3.1, 4.0, 30.0)),
          'hair': ((0.0, 0.15, 0.45, 0.75, 0.95, 1.1, 1.25, 9.0), (0.0, 0.05, 0.28, 0.72, 1.75, 3.1, 4.0, 30.0)),
          'cloth': ((0.0, 0.2, 0.5, 0.8, 1.0, 1.2, 9.0), (0.0, 0.1, 0.33, 0.68, 1.0, 1.35, 10.0)),
          'gun': ((0.0, 0.3, 0.6, 0.9, 1.1, 1.4, 9.0), (0.0, 0.16, 0.42, 0.8, 1.2, 2.0, 13.0))}
NOISE = 4.0   # lightness: how far a texel strays from its face's tone by the render's noise alone, never laid back


def steps(y, ramp, step, light, curve=None, texture=0.0):
    """The ramp step each rendered pixel of linear luminance `y` (N) of a material on `ramp` at base `step` takes,
    under the stage's `light` (a camera-facing surface's brightness over its colour's), through `curve` if given, with
    `texture` (N, lightness) laid over it after."""
    ramp_y = luminance(to_linear(ramps()[ramp]))
    want = np.asarray(y, np.float64) / light
    if curve is not None:
        base = max(float(ramp_y[step]), 1e-9)
        want = np.interp(want / base, *curve) * base
    return np.abs(lightness(ramp_y)[None, :] - (lightness(want) + texture)[:, None]).argmin(axis=1)


def tone(y, m):
    """The light `y` (h, w) of mask `m`'s texels with their texture taken out: each one's the median of its 3x3 within
    `m`, so a face keeps its edges and its tone and loses its mottle."""
    pad = np.pad(np.where(m, y, np.nan), 1, constant_values=np.nan)
    ys, xs = np.nonzero(m)
    return np.maximum(np.nanmedian([pad[ys + a, xs + b] for a in range(3) for b in range(3)], axis=0), 1e-9)


def grade(work, ids, table, light, figure=1.0):
    """The frame `work` (h, w, 4) with every drawn pixel laid on its material's ramp. `ids` gives each pixel's material
    id, `table` each id's (ramp, base step, class). A class's light goes through its curve (`CURVES`) by each face's
    tone, and its texture (a seam, a bolt's head) is laid back over that at its own contrast, less the render's noise
    (`NOISE`): graded texel by texel, that noise would turn to speckle. A figure's light is taken over `figure` first
    (how much harder the light falls on it than on the square it was measured on); a material of no class (a light of
    its own, a glass) is graded as rendered. A drawn pixel with no ramp is a mistake: every colour a figure shows is
    the palette's."""
    out = work.copy()
    drawn = work[..., 3] > 0
    y = luminance(to_linear(work[..., :3]))
    for mid in np.unique(ids[drawn]):
        if int(mid) not in table:
            raise ValueError(f'material id {int(mid)} is drawn but names no palette ramp')
        ramp, step, kind = table[int(mid)]
        m = drawn & (ids == mid)
        if kind is None:
            out[m, :3] = ramps()[ramp][steps(y[m], ramp, step, light)]
            continue
        at = light * (1.0 if kind == 'gun' else figure)
        face = tone(y, m)
        texture = lightness(y[m] / at) - lightness(face / at)
        texture = np.sign(texture) * np.maximum(np.abs(texture) - NOISE, 0.0)
        out[m, :3] = ramps()[ramp][steps(face, ramp, step, at, CURVES[kind], texture)]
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
