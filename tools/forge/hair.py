"""Hair: one short style (`hair_short`) and the brows (`brows`), each a shell of the body's own skin.

- the cap: the head's surface above the hairline, pushed out, fuller at the crown, cut on the body as built (before
  its proportions are laid on), so it moves with the head and the nape with the neck, as the skin under it does
- the brows: a band across the face off the nose's tip, cut from the shaped face, which the shader cuts to its outline
  where the face's mesh is too coarse to draw it
- the material: the hair's ramp, streaked along its strands so its light is never one flat tone; the page may swap
  the ramp, so its pixels are marked as hair in the part pass"""
import math

import numpy as np

import anatomy
import materials

CRANIUM = (0.0, -0.03, 1.69)   # the bald head's cranium at rest (anatomy.HEAD): its middle
# the hairline: its height at rest round the head, from the brow (0) past the temple and over the ear to the nape (pi)
HAIRLINE = ([0.0, 0.55, 0.95, 1.35, 1.7, 2.1, 2.6, math.pi], [1.706, 1.7, 1.68, 1.668, 1.655, 1.63, 1.596, 1.586])
CAP = (0.009, 0.003)   # the short cap's push at its crown and at its edge
EYE = 0.034   # the eyes over the nose's tip
# the brows' band: its sides' reach from the middle, its lower and upper edges (height over the nose's tip, its rise
# across, its rise past a kink, where the kink is), and how far out it stands
BROWS = {'x': (0.008, 0.056), 'lo': (EYE + 0.008, 0.0, 0.0, 0.0), 'hi': (EYE + 0.028, 0.0, 0.0, 0.0), 'push': 0.004}
MARGIN = 0.012   # the brows' shell reaches this past the band, so the shader, not the mesh, draws its edge
STREAK = 0.04   # a streak of the hair's shading across, about three pixels: finer only speckles at a sprite's size
SHADE = (0.727, 1.273)   # the streaks' darkest and lightest, as shares of the hair's base colour


def hair_material(name='hair'):
    """The hair: matte, its base colour streaked darker and lighter along its strands."""
    m = materials.principled(name, look=materials.LOOKS['hair'])
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    base = b.inputs['Base Color'].default_value
    wave = nt.nodes.new('ShaderNodeTexWave')
    wave.wave_type, wave.bands_direction, wave.wave_profile = 'BANDS', 'X', 'SIN'
    wave.inputs['Scale'].default_value = 2 * math.pi / (20.0 * STREAK)   # a wave's bands are 20 to a unit
    wave.inputs['Distortion'].default_value = 1.0
    nt.links.new(materials.scaled_rest(m, (1.0, 1.0, 1.0)), wave.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    for e, k in zip(ramp.color_ramp.elements, SHADE):
        e.color = (base[0] * k, base[1] * k, base[2] * k, 1)
    nt.links.new(wave.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    return m


def round_head(p, c):
    """Each point's way round the head from the brow (0) to the nape (pi), either side."""
    return np.arctan2(np.abs(p[:, 0] - c[0]), -(p[:, 1] - c[1]))


def cap_of(p):
    """Which points at rest (as built) the short cap covers, and how far out each is pushed: above the hairline, the
    push rising from its edge's to its crown's over the first 5 cm above it."""
    line = np.interp(round_head(p, CRANIUM), *HAIRLINE)
    t = np.clip((p[:, 2] - line) / 0.05, 0.0, 1.0)
    return p[:, 2] > line, CAP[1] + (CAP[0] - CAP[1]) * t * t * (3 - 2 * t)


def nose_tip(p, skull):
    """The head's foremost point down its middle: its nose's tip."""
    ridge = p[skull & (np.abs(p[:, 0]) < 0.006) & (p[:, 2] > 1.58) & (p[:, 2] < 1.72)]
    return ridge[np.argmin(ridge[:, 1])]


def edge(e, x):
    """A band's edge over the nose's tip at `x` across: its height, its rise across, and its rise past its kink."""
    a, rise, kink, at = e
    return a + rise * x + kink * np.maximum(0.0, x - at)


def brows_of(p, skull):
    """Which of the head's points (`skull` marks the skull's) the brows' shell covers: the band, `MARGIN` round it."""
    tip = nose_tip(p, skull)
    x, y, z = np.abs(p[:, 0] - tip[0]), p[:, 1] - tip[1], p[:, 2] - tip[2]
    return (skull & (y < 0.08) & (x > BROWS['x'][0] - MARGIN) & (x < BROWS['x'][1] + MARGIN)
            & (z > edge(BROWS['lo'], x) - MARGIN) & (z < edge(BROWS['hi'], x) + MARGIN))


def brows_material(tip):
    """The hair's material drawn inside the brows' band, laid off `tip` (the nose's tip at rest), clear elsewhere."""
    m = hair_material('hair.brows')
    nt = m.node_tree
    xyz = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(materials.rest_coords(nt), xyz.inputs[0])

    def op(kind, a, b=0.0):
        return materials.math_op(nt, kind, a, b)
    x = op('ABSOLUTE', op('SUBTRACT', xyz.outputs['X'], float(tip[0])))
    z = op('SUBTRACT', xyz.outputs['Z'], float(tip[2]))

    def line(e):
        a, rise, kink, at = e
        out = op('ADD', op('MULTIPLY', x, float(rise)), float(a))
        return op('ADD', out, op('MULTIPLY', op('MAXIMUM', op('SUBTRACT', x, float(at))), float(kink)))
    inside = op('MULTIPLY', op('GREATER_THAN', x, float(BROWS['x'][0])), op('LESS_THAN', x, float(BROWS['x'][1])))
    inside = op('MULTIPLY', inside, op('GREATER_THAN', op('SUBTRACT', z, line(BROWS['lo'])), 0.0))
    inside = op('MULTIPLY', inside, op('LESS_THAN', op('SUBTRACT', z, line(BROWS['hi'])), 0.0))
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    lit = out.inputs['Surface'].links[0].from_socket
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(inside, mix.inputs['Fac'])
    nt.links.new(nt.nodes.new('ShaderNodeBsdfTransparent').outputs[0], mix.inputs[1])
    nt.links.new(lit, mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    return m


def cap(figure):
    """The short cap, cut on `figure`'s body as built: its shell."""
    on, push = cap_of(figure.skin.rest)
    return figure.wear('hair_short', hair_material(), on, push)


def brows(figure):
    """The brows, cut from `figure`'s shaped face: its shell, its pattern read off the shaped head."""
    b = figure.skin
    skull = np.argmax(b.alpha, axis=1) == anatomy.PIECES.index('skull')
    shell = b.shell('brows', brows_material(nose_tip(b.rest, skull)), brows_of(b.rest, skull), BROWS['push'])
    attrs = shell.me.attributes   # the shell's own rest (the shaped head) in place of the body's as built
    if 'rest.001' in attrs:
        attrs.remove(attrs['rest'])
        attrs['rest.001'].name = 'rest'
    figure.skins.append(shell)
    return shell
