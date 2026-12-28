// Parallax 2.25×. Reuse the Jovian rail and the same two close sights.
const file = 'kit/parts/jovian/scope.glsl';
const eye = [0, 0.083, -0.17];

function ready({ G, K, S }, { LENS, STEEL, TRIM }) {
  // Undo the in-hand scale about the foot in scope.glsl. The reflection
  // stays fixed to the recessed pane when the shoulder rolls.
  const scale = 0.74;
  for (let i = 0; i < G.length; i++) {
    if (K[i] !== LENS) continue;
    const [x, y] = G[i];
    const u = x / scale - ((y - 0.027) / scale + 0.027 - eye[1]) * 0.65;
    K[i] = u < -0.016 || u > 0.021 ? TRIM : STEEL;
    S[i] = u < -0.024 ? 3 : u < -0.021 ? 6 : u < -0.016 ? 4 : u > 0.021 ? 3 : u < -0.011 || u > 0.012 ? 2 : 1;
  }
}

function ink({ W, H, put }, { LENS, HOT, TRIM, STEEL, POLY }) {
  // The objective and eyecup stay on the solid. The rear pane sits 99 mm
  // ahead of the eye, just inside the machined lip and pressure seal.
  const depth = 0.099;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - W / 2,
        dy = y + 0.5 - H / 2,
        r = Math.hypot(dx, dy);
      if (r > 41) continue;
      const a = Math.abs(dx),
        b = Math.abs(dy),
        light = -dx - 1.5 * dy;
      if (r > 40) put(x, y, STEEL, light < -30 ? 5 : light < 0 ? 3 : 1, 0.092);
      else if (r > 39 && Math.min(a, b) > 6) put(x, y, TRIM, light > 24 ? 6 : 4, 0.094);
      else if (r > 37.5) put(x, y, POLY, 0, 0.096);
      else put(x, y, LENS, r > 36 ? 1 : r > 31 && light > 48 ? 4 : r > 32 && light < -50 ? 3 : 2, depth);
    }
  }

  // Oracle's glass includes the foreshortened barrel. The first visible
  // edge is the same row used by the aimed shot. Clip it to the seal.
  for (let y = 76; y <= 90; y++) {
    const lip = y < 81;
    const width = (lip ? 4.5 : 3.5) * ((y - 53.5) / 22.5);
    for (let x = 89; x <= 102; x++) {
      const dx = x - 95.5;
      if (Math.abs(dx) > width || Math.hypot(dx, y - 53.5) > 37.5) continue;
      const edge = width - Math.abs(dx) < 1;
      if (edge || y === 80 || y === 81) put(x, y, POLY, 0, depth);
      else if (y === 79) put(x, y, TRIM, dx < 0 ? 5 : 3, depth);
      else {
        const shade = dx < -2 ? 3 : dx < 0 ? 5 : dx < 2 ? 2 : 1;
        put(x, y, STEEL, lip ? shade + 1 : shade, depth);
      }
    }
  }

  // Split horizontal stadia and a four-step ladder leave the target clear.
  // Each fine illuminated tick has a dark backing for bright terrain.
  for (const side of [-1, 1]) {
    const X = (n) => (side < 0 ? 95 - n : 96 + n);
    for (let i = 7; i < 37; i++) {
      put(X(i), 54, STEEL, 0, depth);
      if (i >= 24) put(X(i), 53, TRIM, 5, depth);
      if (i % 6 === 0 && i <= 30) {
        const h = i === 24 ? 4 : 2;
        for (let j = 1; j <= h; j++) put(X(i), 54 - j, STEEL, 0, depth);
        put(X(i), 54 - h, TRIM, 6, depth);
      }
    }
    for (let n = 1; n <= 4; n++) {
      const y = 55 + 7 * n;
      const start = n > 2 ? 8 : 0;
      const end = start + n * 2;
      for (let i = start; i < end; i++) put(X(i), y, STEEL, 0, depth);
      put(X(end), y, TRIM, 6, depth);
    }
    for (let i = 0; i < 5; i++) {
      put(X(4 + i), 46 - i, STEEL, 0, depth);
      put(X(4 + i), 45 - i, TRIM, 6, depth);
    }
    for (const y of [53, 54]) put(X(0), y, HOT, 6, depth);
  }
}

module.exports = Object.freeze({
  ...require('../../kit/jovian-sights.js'),
  scope: { file, seat: 'rail', ready, aim: { file, eye, ink } },
});
