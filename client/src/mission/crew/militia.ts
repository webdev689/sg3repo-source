// Local garment coordinates keep each patch, fold and stain on its panel as the eight views turn.
// The canvas, faded webbing and repaired liner carry no insignia, rank marks or polished trim.
export const palette = (row: string) =>
  row.split(' ').map((ink) => {
    const value = parseInt(ink, 16);
    return (0xff000000 | ((value & 255) << 16) | (value & 65280) | (value >> 16)) >>> 0;
  });
export const colour = (ramp: readonly number[], tone: number) =>
  ramp[Math.max(0, Math.min(ramp.length - 1, Math.round(tone)))]!;
const web = palette('121616 25251f 3f392c 67563f 8d7351 b09870 cfba92 e6cfa3');
const shell = palette('0a0f12 171c1e 252d2d 394140 505c57 6a7164 949585');
const canvas = palette('121615 232820 34392e 464c39 5c6047 727354 898568 a09b7b c3b596');
const lining = palette('181313 30201a 482b20 664330 84593c ab7d55 b68e6d');
const ash = palette('0f1215 171c20 23292b 303635 3d413f 555449 6b6554 827761');
const cable = palette('070b0d 10171c 1e252a 29353b 46545a 76807a 9ca59b');
const chalk = palette('1f1919 433935 584a40 766452 958369 b5a789 cfc3ab e9d4b4');
const { abs, round } = Math;

/** Short field jacket over dark thermals. Webbing carries a single rescued shoulder bag. */
function jacket(x: number, y: number, front: boolean, tone: number, fold: number) {
  const edge = abs(x);
  const strap = front ? 6 - round((y - 26) * 0.84) : 6 - round((y - 26) * 0.73);
  const dust = (x * 29 + y * 37 + x * y * 13 + 4337) % 41;
  const wash = tone - 0.25 + (dust < 2 ? 0.92 : dust === 4 ? -1.15 : 0);
  if (y < 29 && edge <= (y === 28 ? 3 : 5)) {
    // Frayed scarf tucked inside the collar.
    if (y === 28 && edge <= 1) return colour(lining, wash - 2.1);
    return colour(lining, wash + (y === 26 ? 0.55 : y === 25 ? -1.44 : -0.7));
  }
  if (y >= 38 && y <= 41) {
    if (y === 41) return colour(shell, wash - 3.2);
    if (front && edge <= 1) return colour(cable, wash + (x === -1 || y === 38 ? 0.73 : -2));
    if (edge >= 3 && edge <= 5) return colour(web, wash - (y === 38 ? 0.2 : y === 39 ? 2.4 : 0.85));
    return colour(shell, wash - (y === 38 ? 1.35 : 2.2));
  }
  if (y > 41) {
    const torn = edge + (front ? 0 : 1);
    if (x <= -3 && x >= -6 && y < 45) return colour(web, wash - (y === 42 || edge === 6 ? 1 : 2.5));
    if (y === 46 && (torn === 4 || torn === 1)) return colour(ash, wash - 1.3);
    if (y === 45 && x > 3) return colour(chalk, wash - 1.15);
    if (y === 43 && x === -2) return colour(canvas, wash + 0.9);
    return colour(canvas, wash + fold - 0.3);
  }
  const onStrap = x - strap;
  if (y >= 26 && abs(onStrap) <= 1) {
    if (front && y === 31) return colour(cable, wash + (onStrap === 0 ? -1.85 : 0.63));
    if (y === 36 || y === 37) return colour(web, wash - 1.46);
    return colour(web, wash - (onStrap === 1 ? 2.73 : onStrap === -1 ? 0.13 : 1.14));
  }
  if (!front) {
    // Quilted back yoke and a rough hand repair on the shoulder seam.
    if (y === 30 || (y === 29 && edge > 4)) return colour(canvas, wash - 2.13);
    if (y >= 31 && edge === 0) return colour(canvas, wash - 1.36);
    if (x >= -7 && x <= -3 && y >= 32 && y <= 35) {
      if (y === 32 || x === -7) return colour(ash, wash - 2.1);
      return colour(ash, wash + (y === 35 && x % 2 === 0 ? 1.87 : 0.43));
    }
  } else {
    if (x === 0 && y > 28) return colour(shell, wash - 1.3);
    if (x === 1 && y > 28) return colour(canvas, wash + 0.39);
    if (x <= -2 && x >= -6 && y >= 29 && y <= 33) {
      if (y === 30 || x === -6 || y === 33) return colour(shell, wash - 2.04);
      if (y === 29 && abs(x) < 6) return colour(canvas, wash + 0.66);
      return colour(canvas, wash - 0.62);
    }
    if (y >= 33 && x >= 3 && x <= 6) {
      if (y === 33 || y === 37) return colour(web, wash - 1.76);
      if (y === 34) return colour(web, wash + 0.03);
      return colour(web, wash - (x === 5 ? 0.85 : 1.55));
    }
    if ((x === -6 && y === 35) || (x === -5 && y === 36) || (x === -4 && y === 35)) return colour(chalk, wash + 0.4);
  }
  return colour(canvas, wash + fold);
}

function trousers(side: number, j: number, u: number, out: number, front: number, low: boolean, tone: number) {
  if (low) {
    if (j >= 1 && j <= 4 && front > 0.45 && abs(u) < 0.84) {
      const knee = j === 1 ? 0.43 : j === 4 ? -2.42 : -1.26;
      if (side === -1 && u < -0.2 && j === 2) return colour(chalk, tone - 0.59);
      return colour(shell, tone + knee);
    }
    if (side === 1 && (j === 5 || j === 6)) return colour(web, tone - (j === 6 ? 1.44 : 0.62));
    if (j > 5) return colour(shell, tone - 1.27);
  } else {
    if (j > 2 && j < 9 && out > 0.39) {
      return colour(canvas, tone - (j === 3 ? 0.25 : j === 4 || j === 8 || out < 0.6 ? 2.4 : 1.47));
    }
    if (j === 7 && front > 0.88 && side === 1) return colour(ash, tone - 2);
    if (j === 8 && front > 0.85 && side === 1) return colour(chalk, tone - 1.08);
    if (side === -1 && j === 6) return colour(web, tone - 1.98);
  }
  return colour(ash, tone - 0.3);
}

function sleeve(side: number, j: number, u: number, tone: number) {
  if (j === 0 || j === 1) return colour(canvas, tone - (j === 1 ? 1.43 : 0.88));
  if (side === -1 && j >= 3 && j <= 5 && abs(u) < 0.74) {
    if (j === 5 && u < -0.3) return colour(chalk, tone + 0.88);
    return colour(lining, tone - (j === 3 ? 2.51 : 0.55));
  }
  if (side === 1 && j === 4 && u < 0) return colour(chalk, tone - 0.47);
  return colour(canvas, tone);
}

function forearm(side: number, j: number, u: number, tone: number) {
  if (j <= 2) return colour(shell, tone - 1.28);
  if (j === 3 || j === 4) return colour(canvas, tone - (j === 4 ? 1.67 : 0.42));
  // Device for the live wrist display. The dormant screen is a nearly black inset.
  if (side === 1 && j >= 5 && j <= 9) {
    if (j === 5 || j === 9 || abs(u) > 0.65) return colour(cable, tone - 0.12);
    if (j === 6 && u < -0.09) return colour(cable, tone - 1.78);
    return cable[0]!;
  }
  if (side === -1 && j >= 6 && j <= 8) return colour(chalk, tone - (j === 7 ? 1.09 : 0));
  return colour(ash, tone - 1.27);
}

export const militia = { jacket, trousers, sleeve, forearm, canvas, ash };
