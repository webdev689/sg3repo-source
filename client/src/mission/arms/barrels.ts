type Point = [number, number];

// Barrel registration in the 192 × 108 R5 cels: the hip muzzle, the aimed bore's row and any baked recoil. The
// projectile starts just inside the painted muzzle, behind the flash. Dorset bakes its translation directly into the
// body tiles, where the other foundries use frame offsets.
export const barrels: Record<string, [number, number, number, Point[]?]> = {
  Claret: [110, 68, 59],
  Sanguine: [111, 70, 59],
  Rouge: [109, 68, 60],
  Insurgent: [112, 71, 59],
  Horizon: [110, 68, 57],
  Firmament: [108, 67, 57],
  Oracle: [105, 65, 56],
  Warden: [108, 68, 57],
  Furrow: [110, 68, 59],
  Thresher: [111, 67, 59],
  Solstice: [107, 65, 59],
  Sickle: [110, 68, 59],
  Sentry: [
    110,
    68,
    58,
    [
      [0, -1],
      [2, -3],
      [2, -2],
      [1, -2],
      [1, -1],
      [0, -1],
      [0, 0],
      [0, 1],
    ],
  ],
  Barrage: [
    111,
    70,
    58,
    [
      [0, -1],
      [1, -2],
      [1, -3],
      [1, -2],
      [1, -1],
      [1, -1],
      [0, -1],
      [0, 0],
      [0, 1],
    ],
  ],
  Longwatch: [
    108,
    66,
    58,
    [
      [0, -1],
      [2, -5],
      [2, -7],
      [1, -5],
      [1, -3],
      [1, -2],
      [0, -1],
      [0, 1],
    ],
  ],
  Breacher: [
    110,
    68,
    58,
    [
      [0, -2],
      [1, -5],
      [1, -6],
      [1, -5],
      [1, -4],
      [1, -2],
      [0, -1],
      [1, 1],
    ],
  ],
};

// The row of the glass's lower edge down each gun's red dot and 2× optic, where the optic hides the barrel. A shot
// comes up from under it. The Crimson and Jovian optics show the barrel's tip instead.
const saturnian = [69, 71] as const,
  dorset = [64, 71] as const;
export const sills: Record<string, readonly [number, number]> = {
  Furrow: saturnian,
  Thresher: saturnian,
  Solstice: saturnian,
  Sickle: saturnian,
  Sentry: dorset,
  Barrage: dorset,
  Longwatch: dorset,
  Breacher: dorset,
};

// Half the width and height of each sniper scope's glass and its corners' radius, in pixels of its cel, whose middle
// it is on. The edge lies under the scope's frame through every cel of its kick.
export const scopes: Record<string, readonly [number, number, number]> = {
  Rouge: [47, 47, 47],
  Longwatch3: [50, 50, 50],
  Oracle3: [29, 20, 5],
  Solstice3: [32, 21, 6],
};
