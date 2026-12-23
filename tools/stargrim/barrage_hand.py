"""The hand that loads Barrage, the belt it draws and the bolt it racks: solids with real joints, lit from the upper
left like the rest of the art and brought down to its pixels, so the fingers close on the round they hold. One solid
gives the bionic hand and the skin over it, so their outlines always agree. `bake_barrage.py` moves them."""
import numpy as np

W, H, SS = 192, 116, 4  # a cel, and the samples across one of its pixels
FINGERS = ("index", "middle", "ring", "pinky")


def unit(v):
    v = np.asarray(v, float)
    return v / np.sqrt((v * v).sum(-1, keepdims=True))


LIGHT = unit((-.50, -.62, .60))
GLINT = unit(LIGHT + (0, 0, 1))


def ramp(text):
    return np.array([[int(text[i + k:i + k + 2], 16) for k in (0, 2, 4)] for i in range(0, len(text), 6)], np.uint8)


SKINS = [ramp(tone) for tone in (
    "37241e4a2f275d3930704439824e4294594aa66453b97663cd8772e09982e9a68ef2b49afbc1a7fdd0b5fedfc4ffeed3",
    "291c13392518492e1d583722704529885331a06138b17043c3804dd48f58de9c62e9a86df3b579f7c489fbd49affe4ac",
    "2b1c113c25154d2e185e371c714123834b2a955531a46038b26b3fc17647cd8250da8f5ae69b64efac74f7bd85ffce97",
    "2519103320144026184d2d1c5e36216f402780492c8f54349e603cad6b44b6754abf7f51c78959d49a69e1ac7aedbe8b",
    "1b110a26150c31190f3b1e114a2514592c1868331b753b20834425904c2a98542fa05b35a7633bb47449c18558cd9668",
    "170e0a20120d28150f301912381c153f201847241b502b215a322763392d6b4235734c3d7b55468c6a599d7f6dad9481",
)]
STEEL = ramp("1010101717171e1e1e2525252f2f2f3838384242424f4f4f5d5d5d6a6a6a7c7c7c8d8d8d9f9f9fb2b2b2c6c6c6d9d9d9")
BRASS = ramp("271818482b1e74452a956436b08449cfa563e7c083f5da93fff2c9")
LINK = ramp("0e0c1a1e1e2e34364c565a7080869eb0b6ccdee0f4")
IRON = ramp("05050e0f0d191b1c2a2a2c3e3e42565a60767e859caab0c6d6daec")

# ---- the hand --------------------------------------------------------------------------------------------------------
# Bones down each finger and the radius at each joint; where its knuckle stands: along the palm, toward the thumb, back.
BONES = {
    "index": ((11.55, 7.48, 5.72), (3.135, 2.85, 2.565, 1.995)),
    "middle": ((12.54, 8.14, 5.94), (3.192, 2.907, 2.622, 2.052)),
    "ring": ((11.66, 7.59, 5.72), (3.021, 2.736, 2.508, 1.938)),
    "pinky": ((9.24, 5.72, 4.84), (2.622, 2.394, 2.223, 1.71)),
    "thumb": ((10.45, 9.24, 7.26), (4.2, 3.25, 3.05, 2.2)),
}
KNUCKLE = {"index": (22.55, 7.26, .66), "middle": (23.54, 2.42, 1.21), "ring": (22., -2.42, .88),
           "pinky": (19.58, -6.82, 0.)}


class Hand:
    """A left hand and forearm; x runs right, y down and z toward the eye, in the art's pixels."""

    def __init__(self, wrist, along, thumbward, elbow, bends):
        self.wrist, self.elbow, self.along = np.array(wrist, float), np.array(elbow, float), unit(along)
        side = np.array(thumbward, float)
        self.side = unit(side - self.along * (side @ self.along))
        self.back = np.cross(self.along, self.side)
        self.joints = {}
        for finger, bend in zip(FINGERS, bends):
            at, turn, chain = self.at(*KNUCKLE[finger]), 0., []
            chain.append(at)
            for bone, more in zip(BONES[finger][0], bend):
                turn += np.radians(more)
                at = at + bone * (self.along * np.cos(turn) - self.back * np.sin(turn))
                chain.append(at)
            self.joints[finger] = np.array(chain)

    def at(self, along, side, back):
        return self.wrist + self.along * along + self.side * side + self.back * back

    def reach(self, target):
        """Lay the thumb with its tip at `target`: the first bone swings that way, the last two fold to meet it."""
        first, *rest = BONES["thumb"][0]
        root = self.at(6., 7., -3.)
        knee = root + first * unit(.62 * unit(target - root) + .55 * self.side + .25 * self.along)
        gap = target - knee
        span = np.clip(np.sqrt(gap @ gap), abs(rest[0] - rest[1]) + .3, sum(rest) - .05)
        line, out = unit(gap), self.side + .6 * self.back
        lean = (rest[0] ** 2 + span ** 2 - rest[1] ** 2) / (2 * rest[0] * span)
        bow = unit(out - line * (out @ line)) * np.sqrt(max(0, 1 - lean * lean))
        self.joints["thumb"] = np.array([root, knee, knee + rest[0] * (line * lean + bow), knee + line * span])
        self.tip = (self.joints["index"][3] + self.joints["thumb"][3]) / 2

    def solids(self):
        """Every piece as (part, from, to, radius there, radius here)."""
        wrist, elbow, at, thumb = self.wrist, self.elbow, self.at, self.joints["thumb"]
        arm = unit(elbow - wrist)
        up = unit(np.cross(arm, (0, 0, 1.)))
        up = up if up[1] < 0 else -up
        middle = wrist + (elbow - wrist) * .34
        out = [("arm", elbow, middle, 9.6, 8.), ("arm", middle, wrist - self.along * 2, 8., 5.3)]
        out += [("arm", middle + self.side * 2 * k, wrist + self.side * 2.7 * k, 6.6, 4.7) for k in (-1, 1)]
        out += [  # the muscle on top, the cord of the thumb's side and the bone that stands up at the wrist
            ("arm", wrist + arm * 16 + up * 2.2 + (0, 0, 1.), wrist + arm * 70 + up * 3. + (0, 0, 1.), 4.6, 9.6),
            ("arm", wrist + arm * 2 - up * 1.2 + (0, 0, 4.), wrist + arm * 40 - up * 1.8 + (0, 0, 5.4), 1.9, 4.4),
            ("arm", wrist + arm * 6.5 + up * 3.7 + (0, 0, 1.2), wrist + arm * 8.5 + up * 3.7 + (0, 0, 1.), 2.7, 2.4),
        ]
        for finger, (a, b, c) in KNUCKLE.items():
            thin = 3.4 if finger == "pinky" else 3.9
            out.append(("palm", at(1.5, b * .6, -.4), at(a - 1.2, b * .98, c - .7), 5.2, thin))
        out += [
            ("palm", at(3, 4.8, -3.), thumb[1] * .62 + thumb[0] * .38, 5.2, 4.1),
            ("palm", at(3, -4.6, -2.6), at(16, -6.2, -2.6), 4.8, 3.8),
            ("palm", at(14, 3.6, -2.4), at(20, 5.8, -1.9), 3.9, 3.2),
        ]
        for part, (_, radius) in BONES.items():
            joint = self.joints[part]
            out += [(part, joint[i], joint[i + 1], radius[i], radius[i + 1]) for i in range(3)]
        return out


def melt(a, b, width):
    """The nearer of two surfaces, run together where they meet."""
    h = np.clip(.5 + .5 * (b - a) / width, 0, 1)
    return b + (a - b) * h - width * h * (1 - h)


def flesh(points, solids, pieces=False):
    """How far each point is from the hand and, with `pieces`, which solid is nearest."""
    parts, each = {}, []
    for part, a, b, ra, rb in solids:
        line, off = b - a, points - a
        t = np.clip((off * line).sum(-1) / ((line * line).sum() + 1e-9), 0, 1)
        off = off - t[..., None] * line
        d = np.sqrt((off * off).sum(-1)) - (ra + t * (rb - ra))
        parts[part] = melt(parts[part], d, {"arm": 3., "palm": 2.6}.get(part, .7)) if part in parts else d
        each.append(d)
    base = melt(parts["arm"], parts["palm"], 3.5)
    out = base
    for part in BONES:
        out = np.minimum(out, melt(parts[part], base, 3. if part == "thumb" else 2.4))
    return (out, np.argmin(each, 0)) if pieces else out


def turned(points, solids, pieces=False):
    """The same for things off a lathe, whose ends are flat: rounds, links and the bolt's handle."""
    each, places = [], []
    for _, a, b, ra, rb in solids:
        line = b - a
        length = np.sqrt((line * line).sum())
        off = points - a
        x = (off * (line / length)).sum(-1)
        radial = np.sqrt(np.maximum((off * off).sum(-1) - x * x, 0))
        r = ra + np.clip(x / length, 0, 1) * (rb - ra)
        end = np.maximum(-x, x - length)
        corner = (radial > r) & (end > 0)
        d = np.maximum(radial - r, end)
        each.append(np.where(corner, np.sqrt((radial - r) ** 2 + np.maximum(end, 0) ** 2), d))
        places.append(x)
    i = np.argmin(each, 0)
    d = np.min(each, 0)
    return (d, i, np.take_along_axis(np.array(places), i[None], 0)[0]) if pieces else d


def grid(x0, y0, x1, y1):
    y, x = np.mgrid[y0 * SS:y1 * SS, x0 * SS:x1 * SS]
    return (x + .5) / SS - .5, (y + .5) / SS - .5


def look(surface, solids, step):
    """March straight in from the eye: (window, which of its samples hit, where, the surface's facing there)."""
    ends = [(a, ra) for _, a, _, ra, _ in solids] + [(b, rb) for _, _, b, _, rb in solids]
    low, high = np.min([p - r for p, r in ends], 0) - 1, np.max([p + r for p, r in ends], 0) + 1
    x0, y0 = (max(0, int(np.floor(v))) for v in low[:2])
    x1, y1 = (min(size, int(np.ceil(v)) + 1) for v, size in zip(high[:2], (W, H)))
    if x1 <= x0 or y1 <= y0:
        return None
    x, y = grid(x0, y0, x1, y1)
    points = np.stack([x, y, np.full_like(x, high[2])], -1).reshape(-1, 3)
    live, hit = np.arange(len(points)), np.zeros(len(points), bool)
    for _ in range(64):
        d = surface(points[live], solids)
        points[live, 2] -= np.maximum(d * step, .02)
        near = d < .05
        hit[live[near]] = True
        live = live[~near & (points[live, 2] > low[2])]
        if not len(live):
            break
    points = points[hit]
    facing = np.stack([surface(points + e, solids) - surface(points - e, solids) for e in np.eye(3) * .1], -1)
    return (slice(y0 * SS, y1 * SS), slice(x0 * SS, x1 * SS)), hit.reshape(x.shape), points, unit(facing + 1e-12)


def shade_from(points, surface, solids, reach, soft, bias):
    """How much light still reaches each point past `solids`, 0 to 1."""
    lit = np.ones(len(points))
    for far in reach:
        lit = np.minimum(lit, np.clip(bias + surface(points + LIGHT * far, solids) / (far * soft), 0, 1))
    return lit


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def ridge(x, width):
    return np.exp(-(x / width) ** 2)


class Drawn:
    """A hand seen from the eye, and what its two finishes need to know of every sample on it."""

    def __init__(self, hand):
        self.hand, self.solids = hand, hand.solids()
        self.window, self.hit, p, n = look(flesh, self.solids, .92)
        self.p, self.n = p, n
        _, piece = flesh(p, self.solids, True)
        self.part = np.array([s[0] for s in self.solids])[piece]
        closed = np.zeros(len(p))
        for far, much in ((1.2, .5), (2.6, .32), (5., .18)):
            closed += much * np.clip((far - flesh(p + n * far, self.solids)) / far, 0, 1)
        self.closed = np.clip(closed, 0, 1)
        self.open = shade_from(p + n * .5, flesh, self.solids, (1.4, 2.4, 3.8, 5.6, 8.), .34, .5)
        self.facing = (n * LIGHT).sum(-1)
        self.lit = np.clip(self.facing, 0, 1)
        arm = unit(hand.elbow - hand.wrist)
        across = unit(np.cross(arm, (0, 0, 1.)))
        self.across = across if across[1] < 0 else -across
        self.up_arm = (p - hand.wrist) @ arm
        self.skin, self.steel = self.in_skin(), self.in_steel()
        y, x = np.mgrid[0:H, 0:W].astype(float)  # its shadow on the gun, which lies flat behind it
        points = np.stack([x, y, np.full_like(x, -7.)], -1).reshape(-1, 3)
        self.shadow = shade_from(points, flesh, self.solids, (2., 4., 7., 11., 16.), .3, .35).reshape(H, W)

    def nail_side(self, part):
        return self.hand.back if part != "thumb" else unit(self.hand.back * .75 + self.hand.side * .65)

    def lay(self, name):
        """Where the samples of one finger lie: past each joint, and round it from its top."""
        joint, top = self.hand.joints[name], self.nail_side(name)
        end = unit(joint[3] - joint[2])
        top = unit(top - end * (top @ end))
        past = [(self.p - joint[k]) @ unit(joint[k + 1] - joint[k - 1]) for k in (1, 2)]
        return past, (self.p - joint[3]) @ end, self.n @ top, self.n @ np.cross(end, top)

    def in_skin(self):
        p, n, hand = self.p, self.n, self.hand
        sky, back = .5 + .5 * (n @ unit((-.25, -.9, .35))), n @ hand.back
        glint = np.clip(n @ GLINT, 0, 1)
        v = 1.5 + 3.1 * sky * (.45 + .55 * self.open) + 6.3 * self.lit ** 1.15 * (.3 + .7 * self.open)
        v -= (self.part == "arm") * 1.3 * self.lit ** 2
        v += 2.5 * np.clip(n @ unit((.62, .68, .3)), 0, 1)  # light the gun sends back
        v += 2.1 * glint ** 9 * self.open
        v *= 1 - .62 * self.closed ** 1.1
        a, b, c = ((p - hand.wrist) @ way for way in (hand.along, hand.side, hand.back))
        for name, (_, radius) in BONES.items():
            on, (past, q, top, turn) = self.part == name, self.lay(name)
            outer = step(.0, .5, top)
            for k, bend in enumerate(past):  # the knuckle, the folds of skin over it and the crease inside
                v += on * outer * (1.3 * ridge(bend, .8) - 1.9 * ridge(bend - 1.4, .45) - 1.6 * ridge(bend + 1.4, .45))
                v -= on * 2.6 * step(.2, .6, -top) * ridge(bend, .55)
            v -= on * .9 * ridge(turn - .62, .16) * step(-7, -3, q)  # the plane down the finger's side
            plate = on & (q > -2.7) & (q < radius[3] * .7) & (top > .45)
            rim = on & ~plate & (q > -3.6) & (q < radius[3]) & (top > .2)
            v = np.where(plate, np.maximum(v, 8.) + 1.7 - 1.5 * ridge(q + 2.6, .5), np.where(rim, v * .66, v))
        palm, arm = self.part == "palm", self.part == "arm"
        for finger in FINGERS:  # a cord to each knuckle, and the hollow beside it
            knuckle = hand.joints[finger][0]
            root = hand.at(3, KNUCKLE[finger][1] * .4, 0)
            line = unit(knuckle - root)
            along = (p - root) @ line
            side = (p - root - along[:, None] * line) @ np.cross(line, hand.back)
            v += palm * step(2, 9, along) * step(.1, .6, back) * (1.5 * ridge(side, .8) - 1.5 * ridge(side - 2.1, .9))
            v += (back > .1) * 1.4 * np.clip(np.exp(-(((p - knuckle) ** 2).sum(-1) - 9) / 7), 0, 1)
        # The palm: the thumb's mound, the heel, the folds between them and the pads under the fingers.
        inner = palm * step(.1, .5, -back)
        v += inner * .9
        v += inner * (2.6 * ridge(b - 5.2 + .12 * a, 2.2) + 1.8 * ridge(b + 5.5, 2.) + 1.6 * ridge(a - 19.5, 2.2))
        for fold in (b - 1.6 - .012 * (a - 8) ** 2, a - 15.2 + .35 * b, a - 11.6 + .5 * b):
            v -= inner * 2.3 * ridge(fold, .6)
        folds = 1.8 * ridge(a + .4, .6) + 1.2 * ridge(a + 3, .5)
        v -= np.isin(self.part, ("palm", "arm")) * step(-.1, .4, -back) * folds
        # The forearm: its muscle and two cords, each with its shaded side, and the bone at the wrist.
        x, y = self.up_arm, (p - hand.wrist) @ self.across
        run = arm * step(1, 7, x)
        for at, lean, wide, much in ((2.6, .10, 1.1, 1.3), (-.9, .05, .8, 1.5), (-3.9, .03, .8, 1.2)):
            off = y - at - lean * x
            v += run * much * (ridge(off, wide) - 1.15 * ridge(off + 1.75 * wide, wide))
        # The skin itself, streaked along the limb and held to it, so that it never swims.
        limb, girth = np.where(arm, -x, a), np.where(arm, y, b)
        grain = np.sin(girth * 2.3 + 1.2 * np.sin(limb * .31)) * np.sin(limb * .52 + girth * .9)
        v += (arm | palm) * .7 * grain
        return np.clip(7 + (v - 6.4) * 1.28, 0, 15)

    def in_steel(self):
        p, n, hand, part = self.p, self.n, self.hand, self.part
        sky, glint = .5 + .5 * (n @ unit((-.2, -.95, .25))), np.clip(n @ GLINT, 0, 1)
        under = np.clip(n @ unit((.6, .72, .25)), 0, 1)
        v = 2.4 + 3.6 * sky ** 1.5 * (.5 + .5 * self.open) + 1.2 * self.lit * self.open
        v += 9. * glint ** np.where(self.part == "arm", 60, 22) * np.clip(self.open + .35, 0, 1) + 5. * under ** 5
        v *= 1 - .6 * self.closed
        for name in BONES:
            on, (past, q, top, turn) = part == name, self.lay(name)
            for bend in past:  # a gap at each joint, and the lit lip of the plate past it
                v = np.where(on, v * (1 - .86 * ridge(bend, .7)) + 2.6 * ridge(bend - 1.5, .5) * (self.lit > .2), v)
            v = np.where(on & (np.abs(q + 3.2) < .5), v * .45, v)
            v = np.where(on & (np.abs(np.abs(turn) - .66) < .1) & (top > .05), v * .55, v)
        palm, arm = part == "palm", part == "arm"
        a, b, c = ((p - hand.wrist) @ way for way in (hand.along, hand.side, hand.back))
        outer = palm & (n @ hand.back > .1)
        for gap in (a - 8.5 - .25 * b, a - 17 - .1 * b):
            v = np.where(outer & (np.abs(gap) < .5), v * .35, v)
        for finger in FINGERS[:3]:
            seam = (KNUCKLE[finger][1] - 1.98) * (.35 + .65 * a / 24)
            v = np.where(outer & (a > 9) & (np.abs(b - seam) < .5), v * .4, v)
        # Under the hand, ribs that let the palm close, and one smooth plate over the thumb's mound.
        inner, q, edge = palm & ~outer, (a + .45 * b) % 5.2, b - 2.4 + .1 * a
        ribs, mound = inner & (edge < -.5), inner & (edge > .5)
        v = np.where(ribs, np.where(q < 1.2, v * .4, v * 1.1 + 2.2 * (q < 2.4)), v)
        v = np.where(inner & ~ribs & ~mound, v * .35, v)
        v += mound * 6. * np.clip(n @ unit(GLINT + hand.side * .5), 0, 1) ** 14 * self.open
        x, y = self.up_arm, (p - hand.wrist) @ self.across
        for ring in (1.2, 5.):  # the wrist's two rings, then long plates and the rod that turns the hand
            v = np.where(arm & (np.abs(x - ring) < .75), v * .3, v)
        plates = arm & (x > 7.5)
        v = np.where(plates & (np.abs(y + 1.2 + .02 * x) < 2.1), 1.6, v)
        v = np.where(plates & (np.abs(y + .9 + .02 * x) < .9), 3.5 + 5.5 * (np.abs(x % 13 - 6) > 1.1) * self.open, v)
        for seam in (14., 30., 46.):
            v = np.where(plates & (y > 1) & (np.abs(x + .5 * y - seam) < .7), v * .3, v)
            v = np.where(plates & (y < -3.4) & (np.abs(x - .4 * y - seam + 5) < .7), v * .35, v)
        return np.clip(6 + (v - 5.) * 1.3, 0, 15.5)


# ---- what the hand holds ---------------------------------------------------------------------------------------------
def cartridge(centre, axis):
    q = [centre + axis * s for s in (-9.25, -3.4, -1.2, 8.05, 8.55, 9.05, .2, 2.6)]
    return [("case", q[2], q[3], 1.5, 1.68), ("neck", q[1], q[2], 1.15, 1.5), ("slug", q[0], q[1], .4, 1.1),
            ("rim", q[4], q[5], 1.85, 1.85), ("link", q[6], q[7], 1.98, 1.98)]


MOUTH, LIP = np.array((120.3, 82., -3.)), (112., 75.6, .86)  # the box's mouth: its middle, and the edge across it
HELD, LYING = unit((.90, .42, .05)), unit((.74, .67, 0))  # how a round lies in the fingers, and as it leaves the box
PITCH = 4.1


def strand(down, right, held, count, sag):
    """Up to `count` rounds, (centre, axis) each, from the box's mouth to the one held, which comes last."""
    a = MOUTH + (right, down, 0)
    middle = (a + held) / 2 + (sag, 0, 2.)
    t = np.linspace(0, 1, 200)[:, None]
    path = (1 - t) ** 2 * a + 2 * t * (1 - t) * middle + t * t * held
    run = np.concatenate([[0], np.cumsum(np.sqrt((np.diff(path, axis=0) ** 2).sum(1)))])
    out, far = [], run[-1]
    while len(out) < count and far > -PITCH * 1.2:
        f = np.clip(far / run[-1], 0, 1)
        k = min(int(f * 199), 198)
        axis, way = unit(LYING * (1 - f) + HELD * f), unit(path[k + 1] - path[k])
        out.append((np.array([np.interp(far, run, path[:, k]) for k in range(3)]) - (0, min(far, 0), 0), axis))
        # each lies a round's breadth clear of the last, however the belt slants past them
        cross = np.cross(axis, way)
        far -= PITCH / max(.62, np.sqrt(cross @ cross))
    return out[::-1]


def handle(pull, down, right):
    """The bolt's handle, `pull` pixels back along its slot."""
    a = np.array((107. + pull + right, 60.8 + pull * .36 + down, -3.5))
    b = np.array((101.5 + pull + right, 57.6 + pull * .36 + down, 2.))
    line = unit(b - a)
    return [("rod", a, b, 1.35, 1.35), ("knob", b - line * 1.2, b + line * 3.2, 2.25, 2.05),
            ("collar", a - line * .4, a + line * 1.1, 2.2, 2.2)]


class View:
    """What stands before the gun, SS samples a pixel: how near, what it is made of and its tone."""

    def __init__(self):
        self.z = np.full((H * SS, W * SS), -999.)
        self.kind, self.tone = np.full(self.z.shape, -1), np.zeros(self.z.shape)

    def add(self, window, hit, z, kind, tone):
        at = np.full(hit.shape, -999.)
        at[hit] = z
        near = at > self.z[window]
        for field, values in ((self.kind, kind), (self.tone, tone)):
            full = np.zeros(hit.shape, field.dtype)
            full[hit] = values
            field[window][near] = full[near]
        self.z[window][near] = at[near]


def belt(view, rounds, hand, spare):
    """`spare` more rounds wait in the box; every fourth from the last is a tracer, as ChatGPT paints them."""
    solids = [cartridge(*each) for each in rounds]
    for k, own in enumerate(solids):
        seen = look(turned, own, .95)
        if not seen:
            continue
        window, hit, p, n = seen
        _, i, x = turned(p, own, True)
        near = [s for j in (k - 1, k + 1) if 0 <= j < len(solids) for s in solids[j]]
        lit, closed = np.ones(len(p)), np.zeros(len(p))
        if near:
            lit = shade_from(p, turned, near, (1.2, 2.4, 4.), .4, .55)
            for far in (.9, 1.8):
                closed += .5 * np.clip((far - turned(p + n * far, near)) / far, 0, 1)
        lit = np.minimum(lit, shade_from(p, flesh, hand, (1.5, 3., 5., 8.), .35, .4))
        closed = np.maximum(closed, .8 * np.clip((1.4 - flesh(p, hand)) / 1.4, 0, 1))
        facing, glint = np.clip(n @ LIGHT, 0, 1), np.clip(n @ GLINT, 0, 1)
        some, link = (.3 + .7 * lit) * (1 - .6 * closed), i == 4
        v = .6 + 2.7 * facing * some + 10.4 * glint ** 6 * (.35 + .65 * lit) * (1 - .4 * closed)
        v *= np.where((i == 0) & (x < .35), .6, np.where(i == 3, .8, 1.))
        tracer = (i == 2) & ((k + spare) % 4 == 0)
        v = np.where(link | tracer, .5 + 2.6 * facing * some + 5 * glint ** 6 * (.3 + .7 * lit) + 1.5 * tracer, v)
        view.add(window, hit, p[:, 2], np.where(link | tracer, 1, 0), v)


def bolt(view, solids, hand):
    window, hit, p, n = look(turned, solids, .95)
    lit = .4 + .6 * shade_from(p, flesh, hand, (1.5, 3., 5.), .35, .4)
    v = 1.2 + 3.2 * np.clip(n @ LIGHT, 0, 1) * lit + 3.1 * np.clip(n @ GLINT, 0, 1) ** 9 * lit
    view.add(window, hit, p[:, 2], 2, v)


def shadowed(gun, lit):
    """The gun with the hand's shadow on it, in colours it already has."""
    on = gun[..., 3] > 0
    dark = on & (lit < .55)
    colours = np.unique(gun[on][:, :3], axis=0).astype(int)
    want = gun[dark][:, :3] * np.where(lit[dark] < .25, .62, .78)[:, None]
    out = gun.copy()
    out[dark, :3] = colours[((want[:, None] - colours[None]) ** 2).sum(2).argmin(1)]
    return out


def pixels(sample):
    return sample.reshape(H, SS, W, SS)


def flatten(view, drawn, lip):
    """(all that stands before the gun, with the steel hand; the skin's tone at each pixel or -1)."""
    z, kind, tone = view.z.copy(), view.kind.copy(), view.tone.copy()
    if lip:  # a round shows only above the box's edge
        x, y = grid(0, 0, W, H)
        kind[y > lip[1] + (x - lip[0]) * lip[2]] = -1
    depth = np.full(z.shape, -999.)
    depth[drawn.window][drawn.hit] = drawn.p[:, 2]
    kind[(depth >= z) & (depth > -900)] = 3
    z = np.maximum(z, depth)
    # A dark line where one form passes behind another, and round the hand, where the light side keeps more of its tone.
    behind, rim = np.zeros(z.shape, bool), np.ones(z.shape)
    for far in (SS, SS // 2):
        for dy, dx in ((far, 0), (-far, 0), (0, far), (0, -far)):
            other = np.roll(z, (dy, dx), (0, 1))
            behind |= (other > -900) & (z > -900) & (other - z > 1.7)
            if far == SS:
                rim[(z - other > 3) & (z > -900)] = np.where(dy + dx > 0, .74, .58)
    share = np.array([pixels(kind == k).mean((1, 3)) for k in range(4)])
    most, solid = share.argmax(0), share.sum(0) > .45
    out, skin = np.zeros((H, W, 4), np.uint8), np.full((H, W), -1)

    def tones(k, values, top):
        on = kind == k
        mean = pixels(np.where(on, values, 0)).sum((1, 3)) / np.maximum(pixels(on).sum((1, 3)), 1)
        return np.clip(np.round(mean), 0, top).astype(int)

    for k, colours in enumerate((BRASS, LINK, IRON)):
        m = solid & (most == k)
        out[m, :3], out[m, 3] = colours[tones(k, tone, len(colours) - 1)[m]], 255
    m = solid & (most == 3)
    for finish in ("steel", "skin"):
        full = np.zeros(z.shape)
        full[drawn.window][drawn.hit] = getattr(drawn, finish)
        edge = np.where(behind, .5, rim) if finish == "skin" else np.where(behind, .4, rim ** 1.7)
        index = tones(3, full * edge, 15)[m]
        if finish == "steel":
            out[m, :3], out[m, 3] = STEEL[index], 255
        else:
            skin[m] = index
    return out, skin
