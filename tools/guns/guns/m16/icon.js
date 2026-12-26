// The M16's inventory picture, on the side reference's proportions. The bore runs along row 19.
GUNS.m16.icon = (e, fit) => {
  const { part, muzzle, optics, under } = e;
  part('barrel', ({ box, rows }) => {
    box(100, 18, 17, 3, 'S', { round: 1 });
    box(106, 17, 2, 5, 'S', { round: 1 });
    if (fit.barrel) return;
    box(116, 17, 8, 5, 'S', { round: 1 });
    rows(116, 17, 'S', ['9', '8', '6', '4', '2']);
    rows(118, 19, 'S', ['11111']);
    rows(118, 18, 'S', ['77777']);
  });
  muzzle(fit.barrel);
  // Front sight: a slanted brace and an upright, daylight between, two ears round the post, its foot clamped to the
  // barrel.
  if (fit.sight === 0)
    part('front sight', ({ box, poly, rows }) => {
      poly(
        [
          [95, 17],
          [100, 8],
          [102, 8],
          [98, 17],
        ],
        'S',
        { base: 5.4 },
      );
      box(103, 8, 2, 9, 'S', { base: 5 });
      box(100, 5, 5, 4, 'S', { base: 5.6 });
      rows(101, 5, 'S', ['0', '0']);
      rows(102, 5, 'B', ['9']);
    });
  part('front block', ({ box, bolt }) => {
    box(95, 16, 10, 6, 'S', { round: 1 });
    box(101, 22, 4, 2, 'S', { base: 3.6 });
    bolt(97, 18);
  });
  // Stock: solid polymer, a seam along its underside, two ribs where it meets the receiver, a ridged butt plate,
  // violet let into the cheek.
  part('stock', ({ box, poly, seam, inlay }) => {
    poly(
      [
        [6, 17],
        [34, 17],
        [34, 24],
        [10, 36],
        [6, 36],
      ],
      'G',
      { base: 5.2 },
    );
    seam(11, 32, 31, 22);
    inlay(11, 20, 12, 2);
    box(8, 32, 4, 2, 'S', { base: 5 });
  });
  part('butt plate', ({ box, tint }) => {
    box(4, 17, 3, 20, 'G', { base: 5 });
    for (let y = 20; y < 36; y += 3) for (let x = 4; x < 7; x++) tint(x, y, -3.6);
  });
  part('neck', ({ box }) => {
    box(33, 17, 2, 7, 'G', { round: 1 });
    box(35, 16, 2, 9, 'G', { round: 1, base: 5.6 });
    box(37, 17, 2, 7, 'S', { round: 1 });
  });
  // Grip: raked back, broad grooves across it, a shelf for the finger, a capped foot.
  part('grip', ({ poly, tint }) => {
    poly(
      [
        [39, 26],
        [46, 26],
        [46, 29],
        [47, 30],
        [46, 32],
        [42, 41],
        [33, 41],
        [33, 39],
      ],
      'G',
      { base: 5.8 },
    );
    for (let i = 0; i < 4; i++) {
      const y = 30 + i * 3,
        x = Math.round(38.6 - (y - 26) * 0.46);
      for (let k = 1; k < 7; k++) {
        tint(x + k, y, -3.4);
        tint(x + k, y + 1, 1);
      }
    }
  });
  part('trigger', ({ rows }) =>
    rows(45, 27, 'S', ['....84', '....74', '...74.', '...7..', '.....5', '8666667', '4322222']),
  );
  // Magazine: curved polymer, a stack of grips down either side, a window with the rounds showing between, Dorset's
  // violet foot. Extended, it runs on with a second window; light, it is an open frame with a pull at its foot.
  const X = (i) => 54 + Math.round(i * 0.2 + i * i * 0.011);
  if (fit.mag !== 2)
    part('magazine', ({ at, box }) => {
      const L = fit.mag === 1 ? 23 : 17;
      for (let i = 0; i < L; i++)
        for (let k = 0; k < 11; k++) {
          const c = i % 4,
            gap = i > 3 && c === 3,
            win = i > 3 && i < L - 1 && (L < 20 || i !== 15),
            s = [8.4, 6.6, 5.6, 0.6, 0, 0, 0, 0.6, 4.4, 3.4, 1.8][k];
          at(
            X(i) + k,
            28 + i,
            win && k > 3 && k < 7 ? 'V' : 'G',
            i < 4
              ? [7, 5, 4.4, 4, 4, 4, 3.6, 3.4, 3, 2.4, 1.4][k]
              : win && k > 3 && k < 7
                ? i % 2
                  ? [9, 7.4, 6][k - 4]
                  : [4, 3, 2.2][k - 4]
                : k > 2 && k < 8
                  ? k === 3 || k === 7
                    ? 0.6
                    : 3.6
                  : gap
                    ? 1
                    : s + (c === 0 ? 1.4 : 0),
          );
        }
      const x = X(L - 1) - 1;
      box(x, 28 + L, 13, 2, 'V', { base: 5.4 });
      box(x, 30 + L, 13, 1, 'S', { base: 3 });
    });
  else
    part('light magazine', ({ at, box }) => {
      for (let i = 0; i < 17; i++)
        for (let k = 0; k < 11; k++) {
          const rung = i < 4 || i === 8 || i === 13;
          if (k > 1 && k < 9 && !rung) continue;
          at(
            X(i) + k,
            28 + i,
            'G',
            i < 4
              ? [7, 5, 4.4, 4, 4, 4, 3.6, 3.4, 3, 2.4, 1.4][k]
              : k > 1 && k < 9
                ? 6.8 - k * 0.35
                : [9, 5.4, 0, 0, 0, 0, 0, 0, 0, 6, 2.6][k],
          );
        }
      const x = X(16) - 1;
      box(x, 45, 13, 2, 'V', { base: 5.4 });
      box(x + 3, 47, 2, 3, 'S');
      box(x + 8, 47, 2, 3, 'S');
      box(x + 3, 49, 7, 1, 'S', { base: 2 });
    });
  // Lower receiver: the body, then the magazine well, standing proud, with its flared lip. Selector, release, two pins.
  part('lower', ({ bolt, rows, poly }) => {
    poly(
      [
        [38, 23],
        [54, 23],
        [54, 28],
        [45, 28],
        [41, 27],
        [38, 26],
      ],
      'P',
      { base: 4.6 },
    );
    rows(42, 24, 'S', ['.975.', '9742.', '.2166']);
    bolt(50, 24);
    bolt(39, 24);
  });
  part('well', ({ box, panel }) => {
    box(53, 23, 12, 8, 'P', { base: 5 });
    panel(56, 25, 7, 4);
    box(52, 30, 14, 2, 'P', { round: 1, base: 5.6 });
  });
  // Upper receiver: a round body, the forward assist, the deflector, the port with its bolt.
  part('upper', ({ box, rows }) => {
    box(38, 16, 27, 7, 'P', { round: 1 });
    rows(40, 17, 'S', ['.98.', '9753', '8542', '.21.']);
    box(49, 17, 2, 4, 'P', { base: 6.6 });
    rows(52, 17, 'P', ['1111111111', 'S0V97S877650', 'S0V53S655540', 'S0222222220', 'P8888877777']);
  });
  // Carry handle: a pillar that carries the sight, a bar, a front leg, open beneath, clamped to the rail by two nuts.
  if (fit.sight === 0) {
    part('handle', ({ cast, bolt }) => {
      const inside = (x, y) =>
        y > 7 &&
        y < 16 &&
        x > 41 &&
        x < 64 + (y - 7) * 0.16 &&
        !(y > 10 && y < 14 && x > 48 + (y - 10) * 0.5 && x < 60);
      cast(inside, [41, 7, 66, 16], 'P', { base: 5 });
      bolt(48, 14);
      bolt(58, 14);
    });
    part('rear sight', ({ box, rows }) => {
      box(40, 5, 8, 6, 'P', { base: 5.6, cut: 1 });
      rows(42, 6, 'S', ['.98.', '9142', '7031', '.21.']);
    });
  }
  // The ring, in violet, then the railed handguard: two ribbed covers, a bare collar in front, a second rail below.
  part('ring', ({ box }) => {
    box(65, 15, 2, 9, 'V', { round: 1 });
    box(67, 14, 2, 11, 'S', { round: 1 });
  });
  part('guard', ({ box, rail, at, bolt }) => {
    rail(69, 95, 12);
    box(69, 14, 27, 10, 'P', { round: 1 });
    for (const x0 of [70, 80])
      for (let x = x0; x < x0 + 9; x++)
        for (let y = 15; y < 23; y++) {
          const c = (x - x0) % 3;
          at(x, y, 'G', c === 2 ? 0.6 : [9, 8, 7, 6, 5, 4, 3, 2][y - 15] + (c ? -1.4 : 0.6));
        }
    bolt(92, 18);
    rail(78, 94, 24, 1);
  });
  // The attachment rail in place of the handle, the front sight folded down along its block, and the sight on the rail.
  if (fit.sight) {
    part('rail', ({ rail, box }) => {
      rail(42, 64, 13);
      box(41, 15, 24, 1, 'P', { base: 1.6 });
    });
    part('front sight, folded', ({ poly }) => {
      poly(
        [
          [96, 16],
          [97, 13],
          [103, 13],
          [105, 16],
        ],
        'S',
      );
    });
  }
  optics(fit.sight);
  under(fit.grip);
  return e;
};
