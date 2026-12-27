// How an ordnance weapon is loaded: tracks over forty pictures. The rules' own times hold for all of them: the old load
// is free at 0.64 seconds, the new one home at `home`, the whole 2.72.
//   gun:  [picture, turn, shift], eased from one to the next.
//   load: [picture, { on, turn }], how far from its seat in the gun's axes; { at, turn }, its middle on the screen and
//         how far off; or null, out of sight. turn is its own tilt, roll and yaw. `fall`: the same, once let go.
//   hand: [picture, 'own' | 'mag' | null], or a number, how far it has let go of the load.
//   spin: [picture, how far something in the gun has turned], for the Gatling's barrels.
const { POSES, READY, carried } = require('./poses.js'),
  { stand, F, CX, CY } = require('./view.js'),
  film = require('./film.js');
const FREE = 640,
  ALL = 2720,
  TAKE = 9,
  LEAVE = 40,
  ABOUT = [0, -0.03, 0.11],
  FLAT = {
    R: [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    T: [0, 0, 0],
  };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t),
  ease = (t) => t * t * (3 - 2 * t);
// The two keys a picture falls between, and how far.
const between = (track, i) => {
  const k = track.findLastIndex((key) => key[0] <= i),
    [a, b] = [track[Math.max(0, k)], track[Math.min(track.length - 1, k + 1)]];
  return [a, b, a === b || i <= a[0] ? 0 : (i - a[0]) / (b[0] - a[0])];
};
const heavy = ({ middle, home, gun, load, hand, spin = [[0, 0]], fall, poses = {}, ink }) => {
  const { seen } = film({ turn: [0, 0, 0], shift: [0, 0, 0] }, ABOUT, middle),
    swap = Math.round(((home - FREE) / (ALL - FREE)) * (LEAVE - TAKE)) + TAKE;
  const all = { ...poses },
    pulled = { in: [0, 0, 0, 0] },
    round = (v) => v.map((n) => +n.toFixed(4));
  // The load's place from how far its middle is off its seat, and the other way: where that middle is on the screen.
  const off = ([across, up, along], turn) => {
      const own = carried(FLAT, [0, 0, 0, ...turn]),
        [l, u, b] = [across, up, along].map(
          (v, i) => v + middle[i] - own.R[i].reduce((s, r, j) => s + r * middle[j], own.T[i]),
        );
      return round([-u, l, b + u * 0.18, ...turn]);
    },
    spot = (pose, on) => {
      const g = stand(pose),
        [x, y, z] = g.R.map((r, i) => r.reduce((s, v, j) => s + v * (middle[j] + on[j]), g.T[i]));
      return [CX + (F * x) / z, CY - (F * y) / z, z];
    };
  // Where a track has a load in a picture, by the name it is kept under.
  const placed = (track, i, id, pose) => {
    const [p, q, u] = between(track, i);
    if (!p[1] || (!q[1] && u)) return null;
    if (p[1] === 'in' && (!u || q[1] === 'in')) return 'in';
    const at = (k) => (k === 'in' ? { on: [0, 0, 0], turn: [0, 0, 0] } : k),
      [m, n] = [at(p[1]), at(q[1] || p[1])],
      own = mix(m.turn, n.turn, u);
    pulled[id] =
      m.on && n.on
        ? off(mix(m.on, n.on, u), round(own))
        : seen(pose, ...mix(m.at || spot(pose, m.on), n.at || spot(pose, n.on), u), ...round(own));
    return id;
  };
  const steps = Array.from({ length: LEAVE }, (_, i) => {
    const name = 'g' + i,
      [a, b, t] = between(gun, i),
      turn = mix(a[1], b[1], ease(t)),
      shift = mix(a[2], b[2], ease(t)),
      [s0, s1, s] = between(spin, i),
      pull = (s0[1] + (s1[1] - s0[1]) * s) % 1,
      // Near the ready it is lit as the ready view is.
      calm = Math.max(0, 1 - Math.hypot(...turn) / 12);
    all[name] = {
      turn: round(turn),
      shift: round(shift),
      about: ABOUT,
      ...(pull && { pull: +pull.toFixed(3) }),
      ...(calm && { as: { turn: turn.map((v, j) => v + calm * POSES.b2.turn[j]), shift, about: ABOUT } }),
    };
    const mag = placed(load, i, 'p' + i, all[name]);
    const [h, k, w] = between(hand, i),
      loose = typeof h[1] === 'number' && placed(fall, i, 'h' + i, all[name]),
      place = loose
        ? [[name, loose, 'mag'], [name, loose, 'open'], h[1]]
        : !mag
          ? null
          : !w || h[1] === k[1]
            ? h[1]
            : [[name, mag || 'in', h[1]], [name, mag || 'in', k[1]], ease(w)];
    const [from, till, n] =
      i < TAKE ? [0, FREE, TAKE] : i < swap ? [FREE, home, swap - TAKE] : [home, ALL, LEAVE - swap];
    return [name, mag, place, ((till - from) / n / ALL) * 1000];
  });
  return {
    poses: all,
    pulled,
    ms: ALL,
    ...(ink && { ink: (t, pens, name) => ink(t, pens, all[name]?.pull || 0) }),
    reload: steps,
  };
};
// The ready view with something in the gun turned on: `n` even steps, named `name` 1 to n - 1.
heavy.turning = (name, n, pose = READY) =>
  Object.fromEntries(
    Array.from({ length: n - 1 }, (_, i) => [name + (i + 1), { ...pose, pull: (i + 1) / n, as: POSES.b2 }]),
  );
// Braced to fire, for a weapon with no sight: the same view, brought in and up to the shoulder.
heavy.BRACE = { turn: [0, 0, 0], shift: [-0.014, 0.012, -0.03], about: ABOUT, as: POSES.b2 };
heavy.REST = [READY.turn, READY.shift];
module.exports = heavy;
