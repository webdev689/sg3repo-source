// The hand through a move, and every picture of it. The hand goes from its owner's own hold to the magazine and back;
// while it has the magazine it is part of it, and moves as it does.
const MAGHOLD = { along: 0, round: -28, twist: 0, off: -2, arm: 0, fingers: 1 };
// Between two holds: the palm by a straight way bowed out from the gun, its turn by the frame it makes, each joint by
// itself.
function between(a, b, t, ajar = 0, bow = 0) {
  const m = (p, q) => p + (q - p) * t,
    A = frame(a.pose.turn),
    B = frame(b.pose.turn),
    turn = angles(V.mix(A.along, B.along, t), V.mix(A.side, B.side, t)),
    k = 1 - ajar,
    s = Math.sin(Math.PI * t) * bow;
  const flat = [13, 16, -8]; // where the thumb rests when the hand is open
  const lay = a.pose.lay.map((q, i) =>
    V.mix(V.mix(q, b.pose.lay[i], t), V.add(q, V.mul(V.unit(flat), 3 * i)), ajar * 0.5),
  );
  return {
    at: V.add(V.mix(a.at, b.at, t), [-s, -s * 0.8, 0]),
    pose: { ...a.pose, turn, bend: a.pose.bend.map((q, i) => q.map((v, j) => m(v, b.pose.bend[i][j]) * k)), lay },
  };
}
// A hold as the eye sees it: its grasp, its axes, the way its arm goes and its thumb as it lies, turned as what it
// holds is. `keep`, `sag` and `low` hang its arm (grip.js).
function eyed({ at, pose }, s, { size = 1, keep = 0.6, sag = 0, low = 0 } = {}) {
  const r = flipped(s.R),
    on = (v) => r.map((q) => V.dot(q, v)),
    h = skeleton({ ...pose, wrist: [0, 0, 0] }),
    d = V.unit(h.elbow),
    w = V.unit(V.mix(on(d), d, keep));
  return {
    at: V.add(
      s.R.map((q) => V.dot(q, at)),
      s.T,
    ),
    size,
    sag,
    low,
    pose: {
      wrist: [0, 0, 0],
      shade: pose.shade,
      thumb: pose.thumb,
      tip: pose.tip ?? 0,
      fan: pose.fan ?? 0,
      bend: pose.bend,
      turn: angles(on(h.along), on(h.side)),
      elbow: [Math.atan2(w[1], w[0]), Math.asin(w[2])],
      lay: h.joints.thumb.slice(1).map((q) => [h.along, h.side, h.back].map((v) => V.dot(q, v))),
    },
  };
}
// A hand on its way from one hold to another, both as the eye sees them: its fingers open as it goes, and close again.
function passing(a, b, t, bow) {
  const m = (p, q) => p + (q - p) * t,
    ends = (k) => [a, b].map((h) => h.pose[k]),
    sides = ends('turn').map(frame),
    way = ([e, l]) => [Math.cos(e) * Math.cos(l), Math.sin(e) * Math.cos(l), Math.sin(l)],
    w = V.unit(V.mix(...ends('elbow').map(way), t)),
    lift = Math.sin(Math.PI * t),
    ajar = 1 - (bow ? 0.6 : 0.35) * lift,
    at = V.mix(a.at, b.at, t);
  return {
    // Clear the sides early and stay outside until the fingers can reach around the next hold.
    at: bow ? V.add(at, V.mul(bow, lift ** 0.25)) : at,
    size: m(a.size, b.size),
    sag: m(a.sag, b.sag),
    low: bow ? 1 : 0,
    pose: {
      ...a.pose,
      tip: m(...ends('tip')),
      fan: m(...ends('fan')),
      bend: a.pose.bend.map((q, i) => q.map((v, j) => m(v, b.pose.bend[i][j]) * ajar)),
      turn: angles(V.mix(sides[0].along, sides[1].along, t), V.mix(sides[0].side, sides[1].side, t)),
      elbow: [Math.atan2(w[1], w[0]), Math.asin(w[2])],
      lay: a.pose.lay.map((q, i) => V.mix(q, b.pose.lay[i], t)),
    },
  };
}
const shifted = (h, [x, y, z], ajar = 0) => ({
  at: V.add(h.at, [x, y, z]),
  pose: { ...h.pose, bend: h.pose.bend.map((q) => q.map((v) => v * (1 - ajar))) },
});
// The right hand's hold on the grip: its web behind it, three fingers round it, the first laid along the gun.
const GRASP = { along: -6, round: 16, twist: 2, off: -4, arm: 0, fingers: 1 };
// The left hand open, for the slap that sends the bolt home: held up before the eye, `at` a place on the screen and
// so far off, or flat on the gun's left side, its fingers `lean` degrees forward of straight up it and `lift` degrees
// off it.
const RAD = Math.PI / 180,
  EYE = {
    R: [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    T: [0, 0, 0],
  };
const spread = (turn, elbow, bend, thumb) => ({
  wrist: [0, 0, 0],
  shade: [-99, 0],
  tip: 0,
  fan: 4,
  turn,
  elbow: elbow.map((v) => v * RAD),
  bend,
  thumb,
});
const upheld = ([x, y, z], turn, bend) => ({
  eye: 1,
  at: [((x - 96) * z) / 134, ((54 - y) * z) / 134, z],
  pose: spread(
    turn.map((v) => v * RAD),
    [115, 20],
    bend,
    [21, 22, -3],
  ),
});
function pressed(at, lean, lift) {
  const t = lean * RAD,
    l = lift * RAD,
    out = [-Math.cos(l), -Math.sin(l) * Math.cos(t), -Math.sin(l) * Math.sin(t)],
    along = [-Math.sin(l), Math.cos(t) * Math.cos(l), Math.sin(t) * Math.cos(l)],
    A = flip(along);
  return {
    at,
    pose: spread(
      angles(A, V.cross(flip(out), A)),
      [152, 2],
      [
        [2, 4],
        [1, 4],
        [2, 5],
        [4, 6],
      ],
      [21, 21, -3],
    ),
  };
}
const WIND = upheld(
    [76, 88, 0.38],
    [-92, 8, 12],
    [
      [6, 8],
      [4, 8],
      [6, 10],
      [10, 12],
    ],
  ),
  HIT = pressed([-0.032, -0.024, 0.09], 60, 14);
// Closed on the handle of a bolt on the gun's left side, `at` the handle.
function hooked(at) {
  const along = V.unit([0.3, 0.62, 0.7]),
    A = flip(along);
  return {
    at: V.add(at, [-0.024, -0.025, -0.018]),
    pose: spread(
      angles(A, V.cross(flip([-0.92, 0.3, 0.1]), A)),
      [152, 2],
      [
        [52, 62],
        [54, 64],
        [56, 66],
        [58, 68],
      ],
      [24, 10, -14],
    ),
  };
}
// The same as a fist, for a handle that it hauls back.
function hauling(at, upright) {
  const along = V.unit(upright ? [0, 0.8, 0.6] : [0.35, 0.45, 0.82]),
    A = flip(along);
  return {
    at: V.add(at, upright ? [-0.024, -0.03, -0.012] : [-0.024, -0.02, -0.024]),
    pose: spread(
      angles(A, V.cross(flip([-0.9, 0.4, 0.1]), A)),
      upright ? [152, 27] : [152, 2],
      [
        [60, 80],
        [70, 92],
        [80, 98],
        [86, 100],
      ],
      [24, 10, -14],
    ),
  };
}
// Where the left hand is in each picture, in the gun's axes, from its own hold and the one on the magazine; or before
// the eye.
const PLACES = {
  away: (o, m) => between(o, m, 0.75, 0.6, 0.09),
  mag: (o, m) => m,
  push: (o, m) => shifted(m, [-0.024, -0.016, 0], 0.6),
  wind: () => WIND,
  hit: () => HIT,
  bolt: (o, m, g) => hooked(g.mounts.bolt),
  // Keep the wrist under the handle on Firmament's short draw.
  haul: (o, m, g, pull = 0) => hauling(V.sub(g.mounts.bolt, [0, 0, pull]), g.name === 'Firmament'),
  back: (o) => shifted(o, [-0.045, -0.035, -0.09], 0.3),
};
// The packed pictures of a gun's moves, opened when they are first needed.
async function opened(gun) {
  if (gun.opened) return gun.opened;
  const bytes = Uint8Array.from(atob(gun.moves), (c) => c.charCodeAt(0)),
    text = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(),
    { stands, parts } = JSON.parse(text);
  const cache = new Map();
  return (gun.opened = {
    stands,
    part: (id, name) => {
      const k = id + '/' + name,
        p = parts[id]?.[name];
      if (!p) return null;
      if (!cache.has(k)) {
        const g = open(p, bought(id));
        cache.set(k, gun.scope && id === 'iron' ? builtIn(g, open(parts.rail[name])) : g);
      }
      return cache.get(k);
    },
  });
}
if (typeof module !== 'undefined') module.exports = { between, shifted, eyed, passing, PLACES, MAGHOLD, GRASP, opened };
