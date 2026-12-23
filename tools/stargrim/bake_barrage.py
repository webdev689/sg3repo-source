"""Draw Barrage's reload into the Armory's atlas: the gun dips for a new box, the hand draws the belt up out of it round
by round, lays it in the feed and racks the bolt, all low on the screen, and the gun comes back up.

The gun, the box and the grip are ChatGPT's own cels; `barrage_hand.py` draws the reaching hand, its belt and the bolt.
derive_armory runs this in the pinned environment: bake_barrage.py atlas.json out.json"""
import base64
from functools import cache
import io
import json
from multiprocessing import Pool
from pathlib import Path
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from barrage_hand import (  # noqa: E402
    H, HELD, IRON, LIP, SKINS, W, Drawn, Hand, View, belt, bolt, flatten, handle, shadowed, strand,
)

SIGHTS = ("Barrage", "Barrage1", "Barrage2")
# As many cels as before, in the same 2068 ms: quick while only the gun shows, slower while the rounds come up.
PACE = {**{c: 26 for c in (9, 10, 11)}, **{c: 28 for c in range(19, 25)}, **{c: 44 for c in range(28, 40)},
        **{c: 38 for c in (40, 41, 42)}, **{c: 36 for c in range(52, 56)}}
CELS, MS = 56, [PACE.get(c, 37) for c in range(56)]

# ---- the motion ------------------------------------------------------------------------------------------------------
CLOSED = ((46, 50, 24), (52, 56, 28), (60, 62, 32), (68, 68, 36))
OPEN = ((30, 36, 16), (36, 40, 20), (43, 46, 24), (50, 52, 28))
LOOSE = ((18, 26, 14), (24, 32, 18), (30, 38, 20), (34, 40, 22))
HOOKED = ((48, 84, 40), (56, 88, 44), (64, 90, 46), (72, 90, 46))
FIST = ((62, 88, 46), (70, 92, 48), (76, 94, 48), (80, 94, 48))
# The thumb's tip, from the point the hand is set by.
PINCH, APART, ROUND_ROD = (-.4, 2.6, 3.2), (-1.6, 8.6, 6.5), (2.5, 4, 5)
# cel: what the hand is set by, where that is, along the hand, toward its thumb, bends, thumb[, elbow from the wrist]
POSES = {
    21: ("wrist", (56, 134, 2), (.72, -.68, -.1), (-.30, -.34, .90), LOOSE, (20, -6, 9)),
    24: ("tip", (103, 80, 5), (.78, -.60, -.12), (-.36, -.42, .83), OPEN, APART),
    26: ("tip", (111, 74.5, 4), (.80, -.58, -.12), (-.40, -.45, .80), OPEN, APART),
    28: ("tip", (112.5, 73.5, 3), (.80, -.58, -.12), (-.42, -.46, .78), CLOSED, PINCH),
    30: ("tip", (110.5, 67, 5), (.80, -.58, -.12), (-.42, -.46, .78), CLOSED, PINCH),
    33: ("tip", (105, 57, 8), (.78, -.60, -.10), (-.44, -.44, .78), CLOSED, PINCH),
    35: ("tip", (101.5, 52, 9), (.80, -.58, -.08), (-.46, -.42, .78), CLOSED, PINCH),
    37: ("tip", (109.5, 52.5, 7), (.84, -.54, -.09), (-.45, -.46, .77), CLOSED, PINCH),
    38: ("tip", (115, 55.5, 5), (.86, -.50, -.10), (-.44, -.50, .75), CLOSED, PINCH),
    39: ("tip", (117, 59.5, 3), (.87, -.48, -.12), (-.44, -.52, .74), CLOSED, PINCH),
    41: ("tip", (109, 58, 6), (.84, -.52, -.14), (-.38, -.56, .74), OPEN, APART),
    43: ("hook", (99.5, 57.6, 2), (.80, -.44, -.40), (-.36, -.50, .78), HOOKED, (4, 5, 5)),
    44: ("hook", (101, 58, 1.6), (.80, -.42, -.42), (-.36, -.52, .77), FIST, ROUND_ROD),
    47: ("hook", (114, 64, 2.6), (.82, -.36, -.44), (-.34, -.56, .75), FIST, ROUND_ROD),
    49: ("hook", (106, 72, 8), (.78, -.54, -.30), (-.36, -.44, .82), OPEN, (3, 7, 5)),
    50: ("wrist", (74, 102, 5), (.62, -.77, -.12), (-.16, -.24, .96), LOOSE, (17, -13, 8), (-38, 50, 8)),
}


def settle(by, at, along, side, bends, thumb, elbow=(-29, 67, 9)):
    """A pose as numbers that can be run together with another's."""
    trial = Hand((0, 0, 0), along, side, (0, 0, 0), bends)
    index = trial.joints["index"]
    offset = {"wrist": np.zeros(3), "tip": index[3] + (0, -1.4, -1.2),
              "hook": (index[1] + index[2]) / 2 - trial.back * 3}[by]
    wrist = np.array(at, float) - offset
    tip = np.array(thumb, float) + (0 if by == "wrist" else offset)
    return [wrist, trial.along, trial.side, wrist + elbow, np.array(bends, float),
            np.array([tip @ trial.along, tip @ trial.side, tip @ trial.back])]


def hand_at(cel, poses):
    """The hand at `cel`, on a curve through the set poses that never swings past one."""
    keys = sorted(poses)
    i = min(max(k for k, key in enumerate(keys) if key <= cel), len(keys) - 2)
    a, b = keys[i], keys[i + 1]
    f, mixed = (cel - a) / (b - a), []

    def slope(j, field, rise):
        if not 0 < j < len(keys) - 1:
            return 0 * rise
        v = (poses[keys[j + 1]][field] - poses[keys[j - 1]][field]) / (keys[j + 1] - keys[j - 1])
        return np.where(np.sign(v) == np.sign(rise), np.sign(v) * np.minimum(np.abs(v), 3 * np.abs(rise) / (b - a)), 0)

    for field, (p, q) in enumerate(zip(poses[a], poses[b])):
        m, n = (slope(j, field, q - p) * (b - a) for j in (i, i + 1))
        mixed.append((2 * f**3 - 3 * f**2 + 1) * p + (f**3 - 2 * f**2 + f) * m
                     + (3 * f**2 - 2 * f**3) * q + (f**3 - f**2) * n)
    wrist, along, side, elbow, bends, thumb = mixed
    hand = Hand(wrist, along, side, elbow, bends)
    hand.reach(hand.at(*thumb))
    return hand


# ---- ChatGPT's cels --------------------------------------------------------------------------------------------------
# A turned gun without its arm: what one cel hides, others show, each moved by so much to lie on it.
CLEAN = {
    30: ((29, -1, 1), (31, 1, -2), (28, -1, 4)),
    31: ((30, -1, 2), (32, 1, -3), (29, -4, 1), (33, 1, -7), (28, -3, 3)),
    32: ((31, -1, 3), (33, 1, -3), (30, -2, 5), (34, 1, -6), (29, -4, 6), (35, 1, -7)),
    35: ((34, 0, 1), (36, 0, 0), (33, 0, 4), (37, 0, 0), (32, -1, 7), (38, 0, 0), (31, -4, 7), (30, -5, -3),
         (29, -7, -3)),
    36: ((35, 0, 0), (37, 0, 0), (34, 0, 1), (38, 0, 0), (33, 0, 4), (32, -1, 7), (31, -4, 7), (30, -5, -3),
         (29, -7, -3)),
    37: ((36, 0, 0), (38, 0, 0), (35, 0, 0), (34, 0, 1), (33, 0, 4), (32, -1, 7), (31, -4, 7), (30, -5, -3),
         (29, -7, -4)),
    49: ((48, 1, -2), (50, -1, 1), (47, 3, -4), (51, -7, 1), (46, 4, -7), (45, -6, -7)),
}
# Cel, down, right.
OWN = {**{i: (i, 0, 0) for i in (*range(6), *range(51, CELS))}, 6: (6, 2, 0), 7: (7, 6, 0), 8: (8, 10, 0)}
LOW = {9: 15, 10: 20, 11: 25, 12: 29, 13: 32, 14: 34, 15: 35, 16: 35, 17: 35, 18: 34, 19: 33, 20: 39}  # the gun's dip
BOX = {12: (17, 14, -6), 13: (18, 8, -3), 14: (19, 3, 0), 15: (19, 0, 2), 16: (20, 0, 6), 17: (20, 5, 13),
       18: (20, 14, 20), 19: (20, 25, 26)}
BESIDE = {8: (0, 1), 17: (1, -3), 18: (1, -3), 19: (0, -3), 20: (0, -3)}  # how far the bare gun of 12 moved in each
RISE = {21: (30, 34, 2), 22: (30, 25, 2), 23: (31, 17, 1), 24: (32, 9, 0), 25: (35, 3, 0), 26: (36, -1, 0),
        27: (37, -1, 0), 28: (37, 1, 0), 29: (37, 1, 0)}
PULL = {43: 0, 44: 0, 45: 4, 46: 9, 47: 13}  # how far back the hand has the bolt
JOLT = {40: (1, 1), 45: (0, 1), 46: (1, 2), 47: (2, 3), 48: (-2, -3), 49: (-1, -2)}  # and what that does to the gun
FED = np.array((123.4, 62.6, -3.))  # where the last round lies once the belt is in the feed
# The gun stays low while the hand works, so the forearm is off the screen: rows down, for the gun and hand together.
SINK = {21: 2, 22: 8, 23: 14, 24: 20, 25: 24, 26: 27, 27: 27, **{c: 26 for c in range(28, 48)},
        33: 27, 34: 28, 35: 29, 36: 29, 37: 28, 38: 27, 48: 22, 49: 15, 50: 7}
FULL = 6  # the belt pictures: none to five rounds, then a full belt with its tracer at each of four places


def moved(a, down, right, carry=False):
    """`a` moved; `carry` runs the gun's own edges on where it leaves the frame's right and foot."""
    out = np.zeros_like(a)
    out[max(0, down):H + min(0, down), max(0, right):W + min(0, right)] = \
        a[max(0, -down):H - max(0, down), max(0, -right):W - max(0, right)]
    if carry and right < 0:
        out[:, right:] = out[:, right - 1:right]
    if carry and down < 0:
        out[down:] = out[down - 1:down]
    return out


def over(a, b):
    return np.where(b[..., 3:] > 0, b, a)


def specks(a, least):
    """`a` without anything smaller than `least` pixels that stands alone."""
    left, out = set(zip(*(k.tolist() for k in np.nonzero(a[..., 3])))), a.copy()
    while left:
        group = [left.pop()]
        for y, x in group:
            for near in [(y + j, x + i) for j in (-1, 0, 1) for i in (-1, 0, 1)]:
                if near in left:
                    left.remove(near)
                    group.append(near)
        if len(group) < least:
            out[tuple(np.array(group).T)] = 0
    return out


class Atlas:
    def __init__(self, data):
        self.at, self.pages = data["at"], {}
        self.encoded = data["atlases"]

    def tile(self, i):
        page, u, v, w, h = self.at[i]
        if page not in self.pages:
            self.pages[page] = np.array(Image.open(io.BytesIO(base64.b64decode(self.encoded[page]))).convert("RGBA"))
        return self.pages[page][v:v + h, u:u + w]

    def cel(self, tile, key=FULL):
        """A tile on a whole cel, its belt as belt picture `key` has it."""
        big = np.zeros((H + 80, W + 80, 4), np.uint8)
        if tile:
            i, x, y, *belt_ = tile
            art = self.tile(i)
            big[y + 40:y + 40 + len(art), x + 40:x + 40 + art.shape[1]] = art
            if belt_ and belt_[0][2][key] is not None:
                left, top, options = belt_[0]
                art = self.tile(options[key])
                big[top + y + 40:top + y + 40 + len(art), left + x + 40:left + x + 40 + art.shape[1]] = art
        return big[40:40 + H, 40:40 + W]


class Gun:
    """One sight's gun at one belt picture, whole and with the arm taken off."""

    def __init__(self, atlas, view, key):
        self.cels = [atlas.cel(tile, key) for tile in view["reload"]["cells"]]
        self.arms = [atlas.cel(tile)[..., 3] > 0 for tile in view["hands"][0]["reload"]]
        self.bare = self.cels[12]

    def arm(self, i):
        a = self.cels[i].astype(int)
        grey = (np.ptp(a[..., :3], axis=2) == 0) & (a[..., 0] >= 16) & (a[..., 0] <= 217) & (a[..., 3] > 0)
        beside = np.any([np.roll(self.arms[i], (y, x), (0, 1)) for y in range(-2, 3) for x in range(-2, 3)], 0)
        return self.arms[i] | grey & beside

    @cache
    def clean(self, i):
        out, hidden = self.cels[i].copy(), self.arm(i)
        out[hidden] = 0
        for j, down, right in CLEAN[i]:
            arm = self.arm(j)
            other = self.cels[j].copy()
            other[arm] = 0
            shown = hidden & ~moved(arm, down, right)
            out[shown] = moved(other, down, right)[shown]
            hidden &= ~shown
        out = specks(out, 60)
        if i < 37:  # crumbs of the arm's edge beside the box, whose own left edge only slants inward going down
            edge = 0
            for y in range(66, H):
                there = np.nonzero(out[y, :151, 3])[0]
                gaps = np.nonzero(np.diff(there) > 1)[0]
                left = there[gaps[-1] + 1] if len(gaps) else there[0] if len(there) else 0
                edge = max(edge, left if y > 80 else 0)
                out[y, :max(left, edge)] = 0
        return out

    def carried(self, i):
        """The box of cel `i` and the fingers round it, off the gun."""
        own = self.cels[i]
        other = np.abs(moved(self.bare, *BESIDE[i]).astype(int) - own.astype(int)).sum(2) > 30
        out = np.where(((own[..., 3] > 0) & (other | self.arms[i]))[..., None], own, 0).astype(np.uint8)
        out[:, 126:] = 0
        return specks(out, 40)


def unbolted(gun, pull):
    """The gun without its painted handle, and the slot the handle has run back along."""
    y, x = np.mgrid[0:H, 0:W]
    out = gun.copy()
    out[(x <= 104) & (y >= 54) & (y <= 61)] = 0
    for k in range(pull + 1):
        x, y = 107 + k, int(round(60.6 + k * .36))
        out[y - 1:y + 2, x] = [(*IRON[6 if k % 3 else 5], 255), (*IRON[0], 255), (*IRON[1], 255)]
    return out


def low(c, gun):
    """A cel of the gun held low, with the box that falls from it or comes to it."""
    out = moved(gun.clean(30) if c == 20 else gun.bare, LOW[c], 2)
    if c == 9:
        out = over(out, moved(gun.carried(8), 26, -1))
    if c in BOX:
        out = over(out, moved(gun.carried(BOX[c][0]), *BOX[c][1:]))
    return out


def before(c, drawn, key):
    """(what stands before the gun in cel `c`, its skin, whether the last round has left the box)."""
    view, lip, last = View(), None, False
    if 28 <= c < 50:
        down, right = placed(c)[1:]
        held = drawn.hand.tip + HELD * 5.4 if c < 40 else FED + (right, down, 0)
        count = key if key < FULL else 16
        rounds = strand(down, right, held, count, 1.5 - .35 * drawn.pull if c < 40 else 1.)
        last = len(rounds) == count
        belt(view, rounds, drawn.solids, key - len(rounds) + 40)
        lip = (LIP[0] + right, LIP[1] + down, LIP[2])
    if c in PULL:
        bolt(view, handle(PULL[c], *placed(c)[1:]), drawn.solids)
    return *flatten(view, drawn, lip), last


def placed(c):
    """(the cel whose gun cel `c` shows, how far it is moved down and right)."""
    if c < 40:
        return RISE.get(c, (37, 0, 0))
    down, right = JOLT.get(c, (0, 0))
    return 37, down + 1, right


def behind(c, gun):
    """The gun in cel `c`, up from its dip."""
    if c == 50:
        return gun.clean(49)
    plate, down, right = placed(c)
    out = gun.clean(plate)
    return moved(unbolted(out, PULL[c]) if c in PULL else out, down, right, True)


# ---- into the atlas --------------------------------------------------------------------------------------------------
class Sheet:
    """New tiles on one new page, each picture kept once."""

    def __init__(self, first):
        self.first, self.tiles, self.known = first, [], {}

    def add(self, art):
        name = (art.shape, art.tobytes())
        if name not in self.known:
            self.known[name] = self.first + len(self.tiles)
            self.tiles.append(art)
        return self.known[name]

    def tile(self, a):
        if not a.any():
            return None
        y, x, foot, right = around(a[..., 3] > 0)
        return [self.add(a[y:foot, x:right]), x, y]

    def page(self, number):
        width = 1024
        x = y = tall = 0
        places = [None] * len(self.tiles)
        for i in sorted(range(len(self.tiles)), key=lambda i: (-self.tiles[i].shape[0], i)):
            h, w = self.tiles[i].shape[:2]
            if x + w > width:
                x, y, tall = 0, y + tall, 0
            places[i], x, tall = [number, x, y, w, h], x + w, max(tall, h)
        out = np.zeros((y + tall, width, 4), np.uint8)
        for (_, x, y, w, h), art in zip(places, self.tiles):
            out[y:y + h, x:x + w] = art
        # A palette keeps the page a third of the size: the art has fewer colours than one holds.
        colours, index = np.unique(out.reshape(-1, 4), axis=0, return_inverse=True)
        page = Image.fromarray(index.reshape(out.shape[:2]).astype(np.uint8))
        if len(colours) > 256:
            raise ValueError("more colours than a palette holds")
        page.putpalette(colours[:, :3].tobytes())
        png = io.BytesIO()
        page.save(png, "PNG", optimize=True, transparency=colours[:, 3].tobytes())
        return places, base64.b64encode(png.getvalue()).decode()


def around(mask):
    ys, xs = np.nonzero(mask)
    return int(ys.min()), int(xs.min()), int(ys.max()) + 1, int(xs.max()) + 1


def with_belts(sheet, pictures):
    """One tile for a cel, and a patch in its stead for each belt picture that differs from the full one."""
    full = pictures[FULL]
    y, x, foot, right = around(np.any([p[..., 3] > 0 for p in pictures.values()], 0))
    out = [sheet.add(full[y:foot, x:right]), x, y]
    differs = np.any([(p != full).any(2) for p in pictures.values()], 0)
    if differs.any():
        top, left, end, side = around(differs)
        out.append([left - x, top - y, [
            None if (p == full).all() else sheet.add(p[top:end, left:side]) for p in pictures.values()]])
    return out


def reach(c):
    """(cel `c`, (the hand's shadow on the gun, what `before` gives for each belt picture that changes it))."""
    poses = {k: settle(*pose) for k, pose in POSES.items()}
    drawn = Drawn(hand_at(c, poses))
    if c > min(poses):  # the belt trails the hand that swings it
        drawn.pull = float(drawn.hand.tip[0] - hand_at(c - 1, poses).tip[0])
    return c, (drawn.shadow, {key: before(c, drawn, key) for key in (range(10) if 28 <= c < 50 else (FULL,))})


def draw(data):
    atlas, sheet = Atlas(data), Sheet(len(data["at"]))
    with Pool() as pool:
        reached = dict(pool.map(reach, range(min(POSES), max(POSES) + 1)))
    for name in SIGHTS:
        view = data["views"][name]
        guns = [Gun(atlas, view, key) for key in range(10)]
        old, cells = view["reload"]["cells"], []
        for c in range(CELS):
            if c in OWN:
                i, down, right = OWN[c]
                tile = old[i]
                cells.append([tile[0], tile[1] + right, tile[2] + down, *tile[3:]])
            elif c in LOW:
                cells.append(sheet.tile(low(c, guns[FULL])))
            else:
                pictures = {}
                for key, gun in enumerate(guns):
                    shadow, fronts = reached[c]
                    front, _, last = fronts.get(key) or fronts[FULL]
                    whole = over(shadowed(behind(c, guns[0] if last else gun), shadow), front)
                    pictures[key] = moved(whole, SINK[c], 0)
                cells.append(with_belts(sheet, pictures))
        view["reload"] = {**view["reload"], "ms": MS, "cells": cells}
    for tone, colours in enumerate(SKINS):
        own = data["views"]["Barrage"]["hands"][tone]["reload"]
        tiles = []
        for c in range(CELS):
            if c in reached:
                index = reached[c][1][FULL][1]
                art = np.zeros((H, W, 4), np.uint8)
                art[index >= 0, :3], art[index >= 0, 3] = colours[index[index >= 0]], 255
                tiles.append(sheet.tile(moved(art, SINK[c], 0)))
                continue
            i, down, right = OWN.get(c) or BOX.get(c) or (12, 0, 0)
            tile = own[i]
            tiles.append(tile and [tile[0], tile[1] + right, tile[2] + down])
        for name in SIGHTS:
            data["views"][name]["hands"][tone]["reload"] = tiles
    places, png = sheet.page(len(data["atlases"]))
    data["at"] += places
    data["atlases"].append(png)
    return data


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf8") as file:
        atlas_ = json.load(file)
    with open(sys.argv[2], "w", encoding="utf8") as file:
        json.dump(draw(atlas_), file, separators=(",", ":"))
