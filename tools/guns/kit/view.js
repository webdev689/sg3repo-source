// The one camera every weapon is seen through: where a gun's own axes stand before the eye, in metres, and the lens.
// It is the owner's, for all weapons, and no gun or part has another. A move only turns and shifts the gun in front
// of it.
const T = [0.0739, -0.108, 0.245],
  F = 134,
  CX = 96,
  CY = 54;
// [yaw to the right, pitch up, roll], in degrees, as rows that take the gun's axes to the eye's.
const mul = (a, b) => a.map((r) => [0, 1, 2].map((j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
function turned([yaw = 0, pitch = 0, roll = 0] = []) {
  const g = Math.PI / 180,
    c = Math.cos,
    s = Math.sin,
    y = yaw * g,
    p = pitch * g,
    r = roll * g;
  return mul(
    [
      [c(y), 0, s(y)],
      [0, 1, 0],
      [-s(y), 0, c(y)],
    ],
    mul(
      [
        [1, 0, 0],
        [0, c(p), s(p)],
        [0, -s(p), c(p)],
      ],
      [
        [c(r), -s(r), 0],
        [s(r), c(r), 0],
        [0, 0, 1],
      ],
    ),
  );
}
// A move is {turn,shift,about}: turned about a point of the gun, then shifted. It gives where the gun stands.
function stand({ turn, shift = [0, 0, 0], about = [0, 0, 0] } = {}) {
  const R = turned(turn),
    q = R.map((r) => r[0] * about[0] + r[1] * about[1] + r[2] * about[2]);
  return { R, T: T.map((v, i) => v + shift[i] + about[i] - q[i]) };
}
// Sampling more densely changes the projected pixel coordinates, never the lens angle or pose.
const raster = (scale = 1) => ({ F: F * scale, CX: CX * scale, CY: CY * scale, scale });
const seen = ({ R, T }, [x, y, z], scale = 1) => {
  const q = R.map((r, i) => r[0] * x + r[1] * y + r[2] * z + T[i]);
  return [(CX + (F * q[0]) / q[2]) * scale, (CY - (F * q[1]) / q[2]) * scale, q[2]];
};
if (typeof module !== 'undefined') module.exports = { T, F, CX, CY, mul, turned, stand, seen, raster };
