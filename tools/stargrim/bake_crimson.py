"""Draw the muzzle flashes of the four Crimson long guns into the Armory's atlas at the size of the guns' own pixels, in
the manner of Carmine's: a pale core, jagged rays, a red halo, and shards that fly off and burn out.

Three of the flashes painted in ChatGPT's cels had pixels twice that size. They come out, and the new ones burn behind
the gun at the hip and behind the glass and the post down the sights.
derive_armory runs this in the pinned environment: bake_crimson.py atlas.json out.json"""
import json
from math import atan2, cos, hypot, pi, sin
from pathlib import Path
from random import Random
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bake_barrage import H, W, Atlas, Sheet  # noqa: E402

FLAME = [(0xcd, 0x13, 0x2a), (0xff, 0x28, 0x2c), (0xff, 0x57, 0x40), (0xff, 0xa1, 0x83), (0xff, 0xdf, 0xbd),
         (0xff, 0xfb, 0xed)]
STEPS = (.24, .46, .66, .8, .93)  # the heat at which each colour gives way to the next
GLOW = (0xff, 0x2d, 0x1f)
AHEAD = -2.42  # the way the hip barrel points on the screen
# Each gun's views; the muzzle at the hip and the bore's row down the sights, as `barrels.ts` has them; how far the
# optics raise the eye; the core's size; and its rays: how many, how long, and how far round from the barrel they fan.
GUNS = {
    "Claret": (("Claret0", "Claret1", "Claret2"), (110, 68, 59), (0, 4, 4), 4.4, (11, 8, 15, 2.5)),
    "Sanguine": (("Sanguine", "Sanguine1", "Sanguine2"), (111, 70, 59), (0, 4, 4), 5.4, (14, 9, 18, 2.5)),
    "Rouge": (("Rouge0", "Rouge1", "Rouge"), (109, 68, 60), (0, 4, None), 5.6, (10, 9, 15, 2.5)),
    "Insurgent": (("Insurgent", "Insurgent1", "Insurgent2"), (112, 71, 59), (0, 4, 4), 6.2, (15, 13, 25, 1.35)),
}
LANCES = {"Rouge": ((0, 30), (pi / 2, 20), (-pi / 2, 20))}  # the sniper's cross: round from the barrel, how long
# In each cel of the flash's life: the core's size, where its rays end, and where their torn-off ends have flown to.
LIFE = ((1, .8, None), (1.05, 1, None), (.8, .72, .82), (.55, .5, 1.08), (.3, .3, 1.3), (0, 0, 1.48), (0, 0, 1.62))


def rays(name, aimed):
    _, _, _, size, (count, least, most, fan) = GUNS[name]
    roll = Random(name)
    out = []
    for i in range(count):
        turn = AHEAD + fan * (2 * (i + .5 + roll.uniform(-.32, .32)) / count - 1)
        out.append((turn, roll.uniform(least, most) if i % 2 else least * roll.uniform(.8, 1.1), roll.uniform(-.5, .5)))
    out += [(AHEAD + turn, long, 0) for turn, long in LANCES.get(name, ())]
    if aimed:  # end on, the barrel points away from the eye, so its rays stand all the way round
        out = [(-pi / 2 + (i + .5) * 2 * pi / len(out), .85 * min(long, 17), bend) for i, (_, long, bend) in enumerate(out)]
    return size * (.85 if aimed else 1), out


def flash(name, tick, x, y, aimed=False):
    """The flash `tick` cels after the shot, its core at x, y."""
    size, spokes = rays(name, aimed)
    core, end, flown = LIFE[tick]
    heat = np.zeros((H, W))

    def burn(u, v, warmth, thick=0.):
        for j in range(int(v - thick), int(v + thick) + 1):
            for i in range(int(u - thick), int(u + thick) + 1):
                if 0 <= i < W and 0 <= j < H:
                    heat[j, i] = max(heat[j, i], warmth)

    for turn, long, bend in spokes:
        tip = max(long * end, 0)
        for s in np.arange(0, tip, .5):
            a = turn + bend * (.35 if s > .55 * long else 0)
            thick = .9 if s < size * .9 else .5 if s < .45 * long else 0
            burn(x + .5 + s * cos(a), y + .5 + s * sin(a), max(.1, .98 - .95 * s / max(tip, 1)), thick)
        if flown and long > 9.5:
            a, left = turn + bend * .35, 1 - tick / 7
            for s in np.arange(0, 1 + 4 * left if tick < 5 else .5, .5):
                far = long * flown + s
                burn(x + .5 + far * cos(a), y + .5 + far * sin(a) + .06 * (tick - 2) ** 2, 1.1 * left - .12 + .05 * s)
    for j in range(H):
        for i in range(W):
            turn = atan2(j - y, i - x)
            jagged = 1 + .2 * sin(5 * turn + size) + .16 * sin(9 * turn + 2 * size + tick)
            near = hypot(i - x, j - y) / max(size * core * jagged, .01)
            if near < 1.25:
                heat[j, i] = max(heat[j, i], 1.1 - .75 * near ** 1.7)
    out = np.zeros((H, W, 4), np.uint8)
    v, u = np.mgrid[:H, :W]
    halo = np.clip(1 - np.hypot(u - x, v - y) / (size * 3.4), 0, 1) ** 1.6 * (1 - tick / 6)
    out[..., :3], out[..., 3] = GLOW, np.round(halo * 8) * 17
    hot = heat > 0
    out[hot, :3] = np.array(FLAME, np.uint8)[np.digitize(heat[hot], STEPS)]
    out[hot, 3] = 255
    return out


def bare(a, held):
    """A firing cel without its flash, which lies wholly outside the gun's own outline."""
    return np.where(held[..., 3:] > 0, a, 0)


def over(front, back):
    """`front` laid on `back`, each as see-through as its alpha."""
    f, b = front[..., 3:] / 255, back[..., 3:] / 255
    whole = f + b * (1 - f)
    colour = (front[..., :3] * f + back[..., :3] * b * (1 - f)) / np.maximum(whole, 1e-6)
    return np.round(np.concatenate([colour, whole * 255], -1)).astype(np.uint8)


def cleared(a, rest):
    """An aimed firing cel without its flash: the glass that lay over it is the glass of the same sight at rest."""
    out = a.copy()
    glass = np.unique(rest[rest[..., 3] < 180], axis=0)
    lit = np.zeros((H, W), bool)
    for pane in glass:
        for flame in FLAME:
            through = over(pane[None, None], np.array([[[*flame, 255]]], np.uint8))[0, 0]
            mine = (np.abs(a.astype(int) - through).max(-1) <= 1) & ~lit
            out[mine], lit = pane, lit | mine
    # Insurgent's glow is a thin red over the glass and over the open air.
    thin = (a[..., 3] > 0) & (a[..., 3] < 255) & ~(a[..., None, :] == glass).all(-1).any(-1)
    red, blue = a[..., 0].astype(int), a[..., 2].astype(int)
    warm = (red > 150) & (red > blue + 60) | (red > 215) & (red > blue + 8)
    lit = (thin | warm) & (rest[..., 3] < 180)
    out[lit] = rest[lit]
    return out


def draw(data):
    atlas = Atlas(data)
    for name, (views, (x, y, bore), raised, _, _) in GUNS.items():
        sheet = Sheet(len(data["at"]))
        for view, up in zip((data["views"][view] for view in views), raised):
            held, rest = atlas.cel(view["held"]), atlas.cel(view["rest"]["cells"][0])
            for tick in range(len(LIFE)):
                frame = view["fire"]["frames"][tick]
                if frame[4]:
                    frame[4] = sheet.tile(bare(atlas.cel(frame[4]), held))
                frame[2] = sheet.tile(flash(name, tick, x - 1, y - 1))
            for tick, tile in enumerate(view["aim"]["cells"]):
                if up is None or not tile:  # the sniper's own scope shows no muzzle
                    continue
                sight = cleared(atlas.cel(tile), rest)
                if tick < len(LIFE):
                    burst = flash(name, tick, 96, bore + up, aimed=True)
                    sight = np.where(sight[..., 3:] < 180, over(sight, burst), sight)
                view["aim"]["cells"][tick] = sheet.tile(sight)
        places, png = sheet.page(len(data["atlases"]))
        data["at"] += places
        data["atlases"].append(png)
    return data


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf8") as file:
        atlas_ = json.load(file)
    with open(sys.argv[2], "w", encoding="utf8") as file:
        json.dump(draw(atlas_), file, separators=(",", ":"))
