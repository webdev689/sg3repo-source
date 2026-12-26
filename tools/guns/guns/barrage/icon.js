// Barrage's inventory picture, on its own solid: deeper, heavier and longer in the receiver than the M16. The bore
// runs along row 19.
GUNS.barrage.icon = (e, fit) => {
  const { part, muzzle, optics, under } = e;
  // Barrel, a heavy one with a step in it, its hider ringed three times; the gas tube under it and its regulator.
  part('barrel', ({ box, tint }) => {
    box(100, 17, 15, 4, 'S', { round: 1 });
    box(108, 16, 2, 6, 'S', { round: 1 });
    if (fit.barrel) return;
    box(115, 16, 8, 6, 'S', { round: 1, base: 5.4 });
    for (const x of [117, 119, 121]) for (let y = 17; y < 21; y++) tint(x, y, -4.4);
  });
  muzzle(fit.barrel);
  part('gas tube', ({ box, tint }) => {
    box(98, 22, 9, 3, 'S', { round: 1 });
    box(106, 21, 5, 5, 'P', { round: 1, cut: 1 });
    for (let y = 21; y < 26; y++) tint(108, y, -3);
  });
  // The front sight: a stalk that tapers up to the ring round its post, seen on edge. Folded down under a sight.
  if (fit.sight === 0) {
    part('front sight', ({ poly }) =>
      poly(
        [
          [100, 16],
          [101, 10],
          [104, 10],
          [105, 16],
        ],
        'S',
        { base: 5 },
      ),
    );
    part('front ring', ({ box }) => {
      box(101, 3, 3, 7, 'S', { base: 5.6, cut: 0 });
    });
  } else
    part('front sight, folded', ({ poly }) =>
      poly(
        [
          [97, 15],
          [98, 12],
          [104, 12],
          [106, 15],
        ],
        'S',
      ),
    );
  part('front block', ({ box, bolt }) => {
    box(100, 15, 6, 11, 'S', { base: 4.6 });
    bolt(102, 22);
  });
  // Stock: a round comb over a deep butt, a panel sunk in the butt, a ridged plate, violet let into the comb.
  part('butt', ({ poly, panel, bolt }) => {
    poly(
      [
        [6, 22],
        [32, 22],
        [32, 27],
        [27, 33],
        [6, 33],
      ],
      'G',
      { base: 5.4 },
    );
    panel(10, 25, 16, 5);
    bolt(28, 25);
  });
  part('comb', ({ box, inlay }) => {
    box(6, 16, 31, 7, 'G', { round: 1 });
    inlay(11, 18, 13, 2);
  });
  part('butt plate', ({ box, tint }) => {
    box(4, 16, 3, 18, 'G', { base: 5 });
    for (let y = 19; y < 33; y += 3) for (let x = 4; x < 7; x++) tint(x, y, -3.6);
  });
  part('grip', ({ poly, tint }) => {
    poly(
      [
        [38, 30],
        [45, 30],
        [45, 33],
        [46, 34],
        [45, 36],
        [41, 45],
        [32, 45],
        [32, 43],
      ],
      'G',
      { base: 5.8 },
    );
    for (let i = 0; i < 4; i++) {
      const y = 34 + i * 3,
        x = Math.round(37.6 - (y - 30) * 0.46);
      for (let k = 1; k < 7; k++) {
        tint(x + k, y, -3.4);
        tint(x + k, y + 1, 1);
      }
    }
  });
  part('trigger', ({ rows }) =>
    rows(44, 30, 'S', ['....84.', '....74.', '...74..', '...7...', '.....5.', '8666667', '4322222']),
  );
  // The magazine, in the middle of its belly. The drum, on edge: two thick rims, a groove inside each, a boss either
  // side, its window between. The long one a deep box with grips down both edges; the light one a slim box with one
  // long window.
  if (fit.mag === 0) {
    part('drum boss', ({ box }) => box(47, 41, 20, 5, 'S', { round: 1, base: 5.6 }));
    part('drum', ({ box, tint, at, inlay }) => {
      box(50, 33, 14, 19, 'P', { round: 1, cut: 2, base: 5.5 });
      for (const x of [53, 60]) for (let y = 33; y < 52; y++) tint(x, y, -4);
      for (let y = 33; y < 52; y++) for (let x = 54; x < 60; x++) tint(x, y, -0.8);
      inlay(55, 38, 4, 9);
      for (let y = 40; y < 47; y += 3) for (let x = 55; x < 59; x++) at(x, y, 'V', 1);
    });
  } else if (fit.mag === 1)
    part('box', ({ box, at, inlay, tint }) => {
      box(50, 31, 14, 20, 'P', { base: 4.8 });
      for (let y = 37; y < 50; y += 3)
        for (const x0 of [50, 61])
          for (let x = x0; x < x0 + 3; x++) {
            tint(x, y, 2);
            tint(x, y + 2, -3.4);
          }
      for (let x = 50; x < 64; x++) tint(x, 35, -2.6);
      inlay(55, 37, 4, 12);
      for (let y = 39; y < 49; y += 3) for (let x = 55; x < 59; x++) at(x, y, 'V', 1);
      box(49, 51, 16, 2, 'S', { base: 5 });
    });
  else
    part('slim box', ({ box, at, inlay }) => {
      box(52, 31, 10, 16, 'G', { base: 5.6 });
      inlay(55, 34, 4, 10);
      for (let y = 36; y < 44; y += 3) for (let x = 55; x < 59; x++) at(x, y, 'V', 1);
      box(51, 47, 12, 2, 'S', { base: 5 });
    });
  // Receiver: a deep flat body, the well under it with its flared lip, a thicker plate proud of its back half, a
  // panel sunk ahead of that.
  part('receiver', ({ box, panel }) => {
    box(36, 18, 33, 12, 'P', { base: 4.6 });
    panel(57, 23, 10, 5);
    box(58, 25, 8, 1, 'P', { base: 3.4 });
  });
  part('well', ({ box }) => box(49, 30, 16, 3, 'P', { round: 1, base: 5.4 }));
  part('back plate', ({ box, seam, rows, bolt }) => {
    box(35, 22, 20, 8, 'P', { base: 5 });
    seam(36, 27, 53, 27);
    rows(39, 23, 'S', ['.975', '9742', '.21.']);
    bolt(48, 24);
  });
  // The feed cover: a flat top, a slanted shoulder, the latch block that slopes to the stock; the port under it with
  // its bolt.
  part('latch', ({ poly }) =>
    poly(
      [
        [33, 20],
        [34, 17],
        [37, 15],
        [39, 15],
        [39, 21],
        [33, 21],
      ],
      'P',
      { base: 5.4 },
    ),
  );
  part('cover', ({ box, rows, bolt, at }) => {
    box(38, 14, 30, 6, 'P', { round: 1, base: 5.4 });
    rows(55, 17, 'P', ['11111111111', 'S0V97S887650', 'S0V53S655540', 'P88888777775']);
    bolt(41, 16);
    for (let x = 43; x < 54; x++) at(x, 16, 'V', x < 46 ? 7 : 5.6);
  });
  part('hinge', ({ box }) => box(67, 15, 3, 5, 'S', { round: 1 }));
  // The handguard: a heat shield with three broad vents over a flat body with one long groove.
  part('guard', ({ box, seam }) => {
    box(70, 18, 29, 8, 'P', { base: 4.8 });
    seam(73, 22, 95, 22);
  });
  part('shield', ({ box, slot }) => {
    box(70, 14, 29, 6, 'P', { round: 1, base: 5.6 });
    for (const x of [73, 82, 91]) slot(x, 15, 5, 3);
  });
  if (fit.sight === 0) {
    part('rail', ({ rail }) => rail(44, 64, 12));
    // The ladder sight, on edge: a foot with sloped guards, the slim upright, the slide on it.
    part('ladder', ({ box, poly, tint }) => {
      poly(
        [
          [34, 14],
          [37, 10],
          [42, 10],
          [45, 14],
        ],
        'S',
        { base: 4.8 },
      );
      box(39, 3, 2, 8, 'S', { base: 5.4 });
      box(38, 6, 4, 2, 'S', { base: 5.6 });
      for (let x = 38; x < 42; x++) tint(x, 9, -2);
    });
    // The carry handle, up: a bent rod from the barrel, a ribbed grip with a steel cap.
    part('rod', ({ rows }) => rows(65, 8, 'S', ['875...', '.875..', '..875.', '...86.', '...86.', '...75.', '...75.']));
    part('handle', ({ poly, tint }) => {
      poly(
        [
          [55, 5],
          [67, 7],
          [67, 11],
          [55, 9],
        ],
        'G',
        { base: 5 },
      );
      for (const x of [58, 61, 64]) for (let y = 4; y < 12; y++) tint(x, y, -3);
    });
    part('handle cap', ({ box }) => box(53, 4, 3, 6, 'S', { round: 1 }));
  } else
    part('rail', ({ rail }) => {
      rail(39, 67, 12);
    });
  optics(fit.sight, [-1, -1]);
  under(fit.grip, [0, 2]);
  return e;
};
