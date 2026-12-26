// Longwatch's inventory picture, on its own solid: longer than any other gun, so its length is drawn smaller than its
// height. The bore runs along row 22.
GUNS.longwatch.icon = (e, fit) => {
  const { part, muzzle, optics, under } = e;
  // Barrel, fluted, a collar at its root; its brake a square box, two ports through it that lean back.
  part('barrel', ({ box, tint }) => {
    box(86, 20, fit.barrel ? 25 : 28, 4, 'S', { round: 1 });
    for (let x = 91; x < 108; x++) tint(x, 21, -1.8);
    box(86, 19, 3, 6, 'S', { round: 1, base: 5.6 });
  });
  if (fit.barrel) muzzle(fit.barrel, [0, 3]);
  else {
    part('brake', ({ poly, at, tint }) => {
      poly(
        [
          [110, 17],
          [123, 17],
          [126, 20],
          [126, 24],
          [123, 27],
          [110, 27],
        ],
        'P',
        { base: 5.2 },
      );
      for (const x0 of [112, 118])
        for (let y = 19; y < 25; y++) {
          const x = x0 + ((24 - y) >> 1);
          for (let k = 0; k < 3; k++) at(x + k, y, 'P', k ? 0 : 1);
          tint(x + 3, y, 2.4);
        }
    });
    part('brake collar', ({ box }) => box(108, 19, 3, 6, 'S', { round: 1, base: 5.6 }));
  }
  // The butt: a pad, and an open frame under the tube.
  part('frame', ({ box }) => {
    box(8, 26, 3, 11, 'P', { base: 4.8 });
    box(8, 35, 13, 3, 'P', { base: 5 });
    box(18, 26, 3, 11, 'P', { base: 4.8 });
  });
  part('pad', ({ box, tint }) => {
    box(4, 18, 5, 20, 'G', { round: 1, base: 5, cut: 1 });
    for (let y = 21; y < 36; y += 3) for (let x = 4; x < 7; x++) tint(x, y, -3.4);
  });
  part('grip', ({ poly, tint }) => {
    poly(
      [
        [27, 28],
        [34, 28],
        [34, 31],
        [35, 32],
        [34, 34],
        [30, 43],
        [21, 43],
        [21, 41],
      ],
      'G',
      { base: 5.8 },
    );
    for (let i = 0; i < 4; i++) {
      const y = 32 + i * 3,
        x = Math.round(26.6 - (y - 28) * 0.46);
      for (let k = 1; k < 7; k++) {
        tint(x + k, y, -3.4);
        tint(x + k, y + 1, 1);
      }
    }
  });
  part('trigger', ({ rows }) =>
    rows(33, 28, 'S', ['....84.', '....74.', '...74..', '...7...', '.....5.', '8666667', '4322222']),
  );
  // The magazine: the deep box, a rib down each side of its window and a violet foot; the long one deeper, in a steel
  // sleeve; the light one cut back at its front.
  const rounds = (at, x, y, n, w, d = 4) => {
    for (let i = 0; i < n; i++)
      for (let k = 0; k < w; k++) {
        at(x + k, y + i * d, 'V', k ? 8 : 9);
        at(x + k, y + i * d + 1, 'V', 5);
        for (let j = 2; j < d; j++) at(x + k, y + i * d + j, 'V', 1);
      }
  };
  if (fit.mag === 2)
    part('light box', ({ poly, box, at }) => {
      poly(
        [
          [41, 28],
          [52, 28],
          [52, 36],
          [50, 41],
          [41, 41],
        ],
        'G',
        { base: 5.6 },
      );
      rounds(at, 43, 32, 3, 6, 3);
      box(40, 40, 11, 2, 'S', { base: 5 });
    });
  else
    part('box', ({ box, at, tint }) => {
      const long = fit.mag === 1,
        h = long ? 20 : 14;
      box(40, 28, 13, h, 'P', { base: 5 });
      for (let y = 31; y < 28 + h - 1; y++) {
        tint(41, y, 1.4);
        tint(51, y, -1.4);
      }
      rounds(at, 43, 32, long ? 4 : 3, 7, long ? 4 : 3);
      if (long) box(39, 46, 15, 4, 'S', { base: 5 });
      box(39, long ? 50 : 41, 15, 2, 'V', { base: 7 });
    });
  // The lower: the trigger's housing and the wedge that deepens to the well.
  part('housing', ({ box }) => {
    box(27, 25, 14, 4, 'P', { base: 4.6 });
  });
  part('wedge', ({ poly, bolt }) => {
    poly(
      [
        [38, 25],
        [58, 25],
        [58, 27],
        [52, 32],
        [38, 32],
      ],
      'P',
      { base: 5 },
    );
    bolt(40, 28);
  });
  // The handguard, a slot through its shoulder and one through its flank, four times over.
  part('guard', ({ box, slot }) => {
    box(56, 18, 31, 9, 'P', { round: 1, base: 5 });
    for (const x of [60, 67, 74, 81]) {
      slot(x, 20, 4, 1);
      slot(x, 24, 4, 1);
    }
  });
  // The upper: one long tube, a panel sunk in each half, the steel band between them with its violet, and the collar
  // where the handguard begins.
  part('upper', ({ box, panel, bolt }) => {
    box(9, 18, 48, 9, 'P', { round: 1, base: 5 });
    panel(12, 21, 17, 4);
    panel(35, 21, 18, 4);
    bolt(26, 22);
    bolt(37, 22);
  });
  part('band', ({ box, at }) => {
    box(30, 17, 3, 11, 'S', { round: 1, base: 5.2 });
    at(31, 20, 'V', 8);
    at(31, 21, 'V', 5);
  });
  part('collar', ({ box, tint }) => {
    box(54, 17, 4, 11, 'V', { round: 1 });
    for (let y = 17; y < 28; y++) tint(56, y, -2.6);
  });
  part('rail', ({ rail }) => rail(25, fit.sight ? 56 : 53, 16));
  if (fit.sight === 0) {
    part('spare sight', ({ box }) => box(25, 15, 6, 2, 'S', { base: 5.6 }));
    part('riser', ({ box, slot }) => {
      box(38, 12, 17, 5, 'P', { base: 5 });
      for (const x of [40, 45, 50]) slot(x, 14, 3, 1);
    });
    // The scope: the tube, its front bell with a steel lip, the ribbed eyepiece, two rings, and the turret on its
    // saddle.
    part('scope tube', ({ box }) => box(37, 7, 23, 5, 'P', { round: 1 }));
    part('bell', ({ poly }) =>
      poly(
        [
          [57, 7],
          [61, 5],
          [67, 5],
          [67, 14],
          [61, 14],
          [57, 12],
        ],
        'P',
        { round: 1 },
      ),
    );
    part('bell lip', ({ box }) => box(66, 5, 3, 9, 'S', { round: 1, base: 5.6 }));
    part('eyepiece', ({ box, tint }) => {
      box(31, 5, 7, 9, 'G', { round: 1 });
      for (const x of [33, 35]) for (let y = 5; y < 14; y++) tint(x, y, -2.8);
    });
    part('eyepiece ring', ({ box }) => box(29, 5, 2, 9, 'V', { round: 1 }));
    part('rings', ({ box }) => {
      box(41, 6, 2, 7, 'S', { round: 1, base: 5.6 });
      box(53, 6, 2, 7, 'S', { round: 1, base: 5.6 });
    });
    part('saddle', ({ box }) => box(45, 6, 6, 7, 'P', { round: 1, base: 5.4 }));
    part('turret', ({ box, tint }) => {
      box(46, 2, 4, 4, 'S', { base: 5.6 });
      for (let x = 46; x < 50; x++) tint(x, 4, -1.6);
    });
  }
  // The carry handle, folded down the near side: its hinge on the collar, a bent rod, a ribbed grip.
  part('rod', ({ box }) => {
    box(55, 16, 4, 3, 'S', { base: 5.6 });
    box(57, 19, 2, 13, 'S', { base: 5.4 });
  });
  part('handle', ({ box, tint }) => {
    box(53, 31, 8, 4, 'G', { round: 1, base: 5.4 });
    for (const x of [55, 58]) for (let y = 31; y < 35; y++) tint(x, y, -3);
  });
  optics(fit.sight, [-8, 4]);
  under(fit.grip, [-9, 3]);
  return e;
};
