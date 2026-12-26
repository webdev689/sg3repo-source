// What a gun with a reload of its own writes it with: `part`, so much of its lean and then so much more; `seen`, a
// magazine's place from where its middle is on the picture in one of the gun's stands, how far off, and its own tilt,
// optional roll and yaw.
// `to`, a hand on its way between two places.
const { carried } = require('./poses.js'),
  { stand, turned, F, CX, CY } = require('./view.js'),
  FLAT = {
    R: [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    T: [0, 0, 0],
  };
module.exports = (lean, about, middle) => ({
  part: (f, turn = [0, 0, 0], shift = [0, 0, 0]) => ({
    turn: lean.turn.map((v, i) => v * f + turn[i]),
    shift: lean.shift.map((v, i) => v * f + shift[i]),
    about,
  }),
  seen(pose, x, y, z, tilt, ...turn) {
    const g = stand(pose),
      e = [((x - CX) * z) / F, ((CY - y) * z) / F, z].map((v, i) => v - g.T[i]),
      at = [0, 1, 2].map((j) => g.R[0][j] * e[0] + g.R[1][j] * e[1] + g.R[2][j] * e[2]),
      own = carried(FLAT, [0, 0, 0, tilt, ...turn]);
    const [l, u, b] = at.map(
      (v, i) => v - (own.R[i][0] * middle[0] + own.R[i][1] * middle[1] + own.R[i][2] * middle[2] + own.T[i]),
    );
    return [-u, l, b + u * 0.18, tilt, ...turn].map((v) => +v.toFixed(4));
  },
  // A magazine hung by its front lip, `lip` in the gun's axes: swung `tilt` degrees about it, its foot forward, and
  // so far down.
  rock: (lip, tilt, drop = 0) => {
    const q = [0, 0.09, -0.11].map((v, i) => v + lip[i]),
      [l, u, b] = turned([0, tilt, 0]).map((r, i) => q[i] - r[0] * q[0] - r[1] * q[1] - r[2] * q[2]);
    return [drop - u, l, b - (drop - u) * 0.18, tilt, 0].map((v) => +v.toFixed(4));
  },
  to: (pose, mag, from, next, t) => [[pose, mag, from], [pose, mag, next], t],
});
