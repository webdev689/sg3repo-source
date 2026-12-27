// The Lobber's reload. The gun is swung round to show its open side; the hand hooks over the drum's rim and draws it
// out from behind the frame, its front swinging away as the wrist turns, and carries it down. The full one comes up in
// the same grip, is offered to the frame and pushed across until it locks, which shoves the gun to the right. `turn`
// has the drum on its way round by one chamber, as after a shot.
const heavy = require('../../kit/heavy.js');
module.exports = heavy({
  middle: [-0.002, -0.04, 0.219],
  home: 1920,
  gun: [
    [0, [1, -1.5, 3], [0.004, 0.01, 0.01]],
    [2, [-2, 1.5, -5], [0.008, 0.026, 0.012]],
    [5, [-11, 8, -26], [0.034, 0.066, 0.03]],
    [6, [-11.5, 8.5, -27], [0.034, 0.068, 0.031]],
    [8, [-13, 6.5, -24], [0.027, 0.062, 0.033]],
    [9, [-9, 9.5, -33], [0.043, 0.07, 0.032]],
    [11, [-9, 8, -35], [0.046, 0.068, 0.034]],
    [15, [-10, 7, -27], [0.043, 0.062, 0.035]],
    [19, [-11, 11, -33], [0.04, 0.078, 0.034]],
    [22, [-12, 11, -33], [0.038, 0.08, 0.034]],
    [25, [-12, 9, -29], [0.034, 0.072, 0.034]],
    [27, [-13, 8, -26], [0.03, 0.068, 0.034]],
    [28, [-6.5, 10, -34], [0.047, 0.074, 0.031]],
    [29, [-11.5, 8, -28], [0.036, 0.068, 0.033]],
    [31, [-10, 7.5, -25], [0.032, 0.064, 0.031]],
    [35, [1.5, -1, 3], [0.007, 0.016, 0.012]],
    [37, [-0.5, 0.8, -1.5], [0.0015, 0.018, 0.007]],
    [39, ...heavy.REST],
  ],
  load: [
    [8, 'in'],
    [9, { on: [-0.018, 0, 0], turn: [0, 0, 0] }],
    [10, { on: [-0.048, -0.002, -0.004], turn: [0, 2, -4] }],
    [11, { on: [-0.086, -0.016, -0.012], turn: [4, 4, -12] }],
    [12, { at: [56, 86, 0.42], turn: [12, 8, -18] }],
    [14, { at: [32, 134, 0.38], turn: [26, 14, -22] }],
    [15, null],
    [17, null],
    [18, { at: [28, 128, 0.37], turn: [22, 12, -20] }],
    [20, { at: [48, 92, 0.39], turn: [12, 8, -16] }],
    [22, { on: [-0.098, -0.014, -0.012], turn: [4, 4, -10] }],
    [24, { on: [-0.056, -0.004, -0.004], turn: [0, 2, -4] }],
    [26, { on: [-0.026, 0, 0], turn: [0, 0, 0] }],
    [27, { on: [-0.02, 0, 0], turn: [0, 0, 0] }],
    [28, 'in'],
  ],
  hand: [
    [1, 'own'],
    [5, 'mag'],
    [30, 'mag'],
    [35, 'own'],
  ],
  poses: heavy.turning('turn', 6),
  ink: require('./ink.js'),
});
