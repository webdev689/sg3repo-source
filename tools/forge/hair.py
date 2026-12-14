"""Hair: fourteen styles, each a layer (`hair_<style>`), and the brows (`brows`).

- the cap: the head's surface above the hairline, pushed out, shaved and raised as the style is, cut on the body as
  built so it moves with the head and the nape with the neck
- what hangs (hairhang.py): laid afresh each frame from the head as it stands, clear of the bare body or of every
  outfit at once (`<layer>_suited`); a style shaved on one side is twinned shaved on the other (`<layer>_l`)
- the brows: a band across the face off the nose's tip, which the shader cuts to its outline
- the material: the hair's ramp streaked along its strands; the page may swap the ramp (the part pass marks it)"""
import math

import numpy as np

import hairhang
import materials

CRANIUM = (0.0, -0.03, 1.69)   # the bald head's cranium at rest (anatomy.HEAD): its middle
# the hairline: its height at rest round the head, from the brow (0) past the temple and over the ear to the nape (pi)
HAIRLINE = ([0.0, 0.55, 0.95, 1.35, 1.7, 2.1, 2.6, math.pi], [1.706, 1.7, 1.68, 1.668, 1.655, 1.63, 1.596, 1.586])
# each style: the cap's push at the crown and at its edge; what falls loose (its length below the root at the back
# and beside the face, how far round from the back it hangs, its flare); a tail's (its root's height and way round
# from the back, its length, its girth at the root and the tip, how braided, how far it stands out from its root, and
# how far below its root it lies on the head before it clears the body: `lie`). A cap may be shaved (`shave`: a strip
# over the top, the crown alone, or one side below the parting), and raised in knots (`knots`: each a dome at a point
# of the head as built, its radius and height) or in a braid wound round it (`ring`: its height at the brow and at the
# back, how high and wide it stands, its twists)
STYLE = {
    'crop': {'cap': (0.009, 0.003)},
    'shoulder': {'cap': (0.011, 0.004), 'fall': {'back': 0.19, 'side': 0.115, 'span': 2.1, 'flare': 0.012}},
    'tied': {'cap': (0.006, 0.0025), 'tails': [{'z': 1.678, 'at': 0.0, 'length': 0.21, 'girth': (0.017, 0.011),
                                                'braid': 0.0, 'kick': 0.025, 'lie': 0.08}]},
    'topknot': {'cap': (0.008, 0.003), 'shave': ('crown', 1.72),
                'knots': [((0.0, 0.01, 1.775), 0.028, 0.044), ((0.0, 0.045, 1.752), 0.018, 0.03)]},
    'warrior': {'cap': (0.011, 0.004), 'fall': {'back': 0.19, 'side': 0.115, 'span': 2.1, 'flare': 0.012},
                'tails': [{'z': 1.672, 'at': a, 'length': 0.24, 'girth': (0.019, 0.013), 'braid': 1.0, 'kick': 0.012,
                           'lie': 0.08} for a in (2.45, -2.45)]},
    'crest': {'cap': (0.05, 0.012), 'shave': ('strip', 0.036)},
    'long': {'cap': (0.01, 0.004), 'fall': {'back': 0.37, 'side': 0.14, 'span': 1.95, 'flare': 0.02}},
    'short': {'cap': (0.012, 0.0045), 'fall': {'back': 0.095, 'side': 0.075, 'span': 2.0, 'flare': 0.008}},
    'braid': {'cap': (0.006, 0.0025), 'tails': [{'z': 1.655, 'at': 0.0, 'length': 0.36, 'girth': (0.017, 0.008),
                                                 'braid': 1.0, 'kick': 0.025, 'lie': 0.08}]},
    'tails': {'cap': (0.007, 0.003), 'tails': [{'z': 1.67, 'at': a, 'length': 0.14, 'girth': (0.028, 0.022),
                                                'braid': 0.0, 'kick': 0.004, 'lie': 0.08} for a in (1.4, -1.4)]},
    'crown': {'cap': (0.004, 0.002), 'ring': (1.735, 1.69, 0.024, 0.009, 9)},
    'bun': {'cap': (0.006, 0.0025), 'knots': [((0.0, 0.058, 1.675), 0.036, 0.05)]},
    'sidebraid': {'cap': (0.006, 0.0025), 'shave': ('side', 0.025, 1.75),
                  'tails': [{'z': 1.655, 'at': 0.0, 'length': 0.42, 'girth': (0.017, 0.008), 'braid': 1.0,
                             'kick': 0.025, 'lie': 0.08}]},
    'ponytail': {'cap': (0.009, 0.003), 'tails': [{'z': 1.765, 'at': 0.0, 'length': 0.27, 'girth': (0.022, 0.01),
                                                   'braid': 0.0, 'kick': 0.05, 'lie': 0.08}]},
}
STYLES = tuple(STYLE)
TWINNED = ('sidebraid',)   # shaved on one side: drawn again shaved on the other (`<layer>_l`)
HANGING = tuple(s for s, v in STYLE.items() if 'fall' in v or 'tails' in v)
# each layer: (its name, its style, whether it hangs clear of the attire, whether it is the twin)
LAYERS = tuple((f'hair_{s}{"_suited" if suited else ""}{"_l" if twin else ""}', s, suited, twin) for s in STYLES
               for suited in ((False, True) if s in HANGING else (False,))
               for twin in ((False, True) if s in TWINNED else (False,)))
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


def cap_push(p, crown, edge):
    """The cap's push at each point: `edge` at the hairline, rising to `crown` over the first 5 cm above it."""
    t = np.clip((p[:, 2] - np.interp(round_head(p, CRANIUM), *HAIRLINE)) / 0.05, 0.0, 1.0)
    return edge + (crown - edge) * t * t * (3 - 2 * t)


def cap_of(p, style, twin=False):
    """Which points at rest (as built) the cap of `style` covers, and how far out each is pushed: above the hairline
    less what is shaved, pushed to its crown and raised in its knots and its ring. One side is shaved on the body's
    right, on its left in the twin."""
    s = STYLE[style]
    on, push = p[:, 2] > np.interp(round_head(p, CRANIUM), *HAIRLINE), cap_push(p, *s['cap'])
    x = p[:, 0] - CRANIUM[0]
    kind, *at = s.get('shave', (None,))
    if kind == 'strip':   # a ridge: rising from the scalp at the strip's edges to its crown down the middle
        on &= np.abs(x) < at[0]
        push = s['cap'][1] + (push - s['cap'][1]) * np.clip(1.0 - (x / at[0]) ** 2, 0.0, 1.0)
    elif kind == 'crown':
        on &= p[:, 2] > at[0]
    elif kind == 'side':
        on &= ~(((x > at[0]) if twin else (x < -at[0])) & (p[:, 2] < at[1]))
    for centre, r, h in s.get('knots', ()):
        d = np.linalg.norm(p - np.array(centre), axis=1) / r
        push = push + h * np.sqrt(np.clip(1.0 - d * d, 0.0, 1.0))
    if 'ring' in s:
        brow, back, h, w, twists = s['ring']
        level = np.interp(p[:, 1], [-0.12, 0.06], [brow, back])   # from the brow back to the crown's back
        d = (p[:, 2] - level) / w
        turn = np.arctan2(x, p[:, 1] - CRANIUM[1])
        push = push + h * np.exp(-d * d) * (0.82 + 0.18 * np.cos(twists * turn) ** 2)
    return on, push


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


LAID_BY = (__file__, hairhang.__file__)   # the code that lays what hangs, which its key reads (madeof.py)


def envelope(figure):
    """`figure`'s body wearing every outfit's attire at once, built apart and hidden: what hair hung over an outfit
    clears (its `worn`), placed as `figure` is. One a figure, built with it."""
    if getattr(figure, 'envelope', None) is None:
        import mannequin
        import meridian
        import patrol
        E = mannequin.Figure(figure.body)
        E.shaped()
        E.worn = patrol.attire(E) + meridian.attire(E)
        for ob in set(E.worn) | {sk.ob for sk in E.skins} | {ob for ob, _ in E.parts}:
            ob.hide_render = True
        figure.envelope = E
    return figure.envelope


def make(name, style, suited, twin):
    """Layer `name`'s maker: the cap of `style` (its `twin` shaved on the other side) cut on the figure as built, and
    what of it hangs, laid each frame clear of the bare body or of every outfit (`suited`)."""
    def made(figure):
        on, push = cap_of(figure.skin.rest, style, twin)
        mat = hair_material()
        cap = figure.wear(name, mat, on, push)
        s = STYLE[style]
        hangs = ([hairhang.Fall(f'{name}_fall', mat, s['fall'], s['cap'][0])] if 'fall' in s else []) + (
            [hairhang.Tail(f'{name}_tail', mat, s['tails'])] if 'tails' in s else [])
        over = envelope(figure) if suited else None
        for h in hangs:
            h.suited = suited
            figure.remade[h.ob] = (LAID_BY, over)
        if hangs:
            figure.on_place(lambda f, pose, gear: lay(f, pose, gear, hangs, over))
        return [cap.ob] + [h.ob for h in hangs]
    return made


def lay(figure, pose, gear, hangs, over):
    """Lay `hangs` on `figure` as frame `pose`, `gear` places it (moves.py gives the frame's move, frame and view as
    `key`), clear of the figure's bare body or of `over`, the attire's envelope: laid off the shaped head the first
    time, carried through the move's keys once a move and view. Nothing hangs while its layer is not drawn, nor on a
    figure placed without its skins (madeof.py keys it so)."""
    import anatomy
    import shape
    key = gear.get('key')
    if key is None or not figure.skins or all(h.ob.hide_render for h in hangs):
        return
    move, frame, view, yaw = key
    if over is not None:
        over.place(pose, gear)
    for h in hangs:
        if not hasattr(h, 'c'):
            b = figure.skin
            skull = b.rest[np.argmax(b.alpha, axis=1) == anatomy.PIECES.index('skull')]   # shaped
            h.ready(shape.transform('skull', np.array([CRANIUM]))[0], skull)
        if getattr(h, 'carried', None) != (move, view):
            import moves
            h.carry([moves.pose(move, k, view, yaw)[0].world() for k in range(moves.MOVES[move].frames)], move)
            h.carried = (move, view)
        h.frame = frame
        h.update(figure.W, over or figure)


def brows(figure):
    """The brows, cut from `figure`'s shaped face: its shell, its pattern read off the shaped head."""
    import anatomy
    b = figure.skin
    skull = np.argmax(b.alpha, axis=1) == anatomy.PIECES.index('skull')
    shell = b.shell('brows', brows_material(nose_tip(b.rest, skull)), brows_of(b.rest, skull), BROWS['push'])
    attrs = shell.me.attributes   # the shell's own rest (the shaped head) in place of the body's as built
    if 'rest.001' in attrs:
        attrs.remove(attrs['rest'])
        attrs['rest.001'].name = 'rest'
    figure.skins.append(shell)
    return shell
