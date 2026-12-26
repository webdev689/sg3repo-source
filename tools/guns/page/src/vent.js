// Depth-aware thermal light on the moving cell, fins and exposed heat pipes.
// Charge drains through the segmented ring before the shutter catches.
function bankExhaust(l, s, { age, heat, lift }, { heavy, rifle, shotgun, sidearm }) {
  const lmg = heavy(),
    sniper = rifle(),
    scatter = shotgun(),
    pistol = sidearm();
  const px = l.image.data,
    { k, z, own } = l.body,
    { R, T } = s;
  for (let i = 0; i < z.length; i++) {
    const d = z[i];
    if (!d || own[i] || (l.hand?.z[i] > 0 && l.hand.z[i] < d)) continue;
    const x = (((i % 192) + 0.5 - CX) * d) / F - T[0],
      y = ((CY - ((i / 192) | 0) - 0.5) * d) / F - T[1],
      v = d - T[2];
    const local = (j) => R[0][j] * x + R[1][j] * y + R[2][j] * v;
    const f = local(2),
      h = local(1);
    if (f < -0.054 || f > (pistol ? 0.365 : scatter ? 0.454 : sniper ? 0.412 : lmg ? 0.371 : 0.281)) continue;
    const ring = Math.hypot(f - 0.108, h + 0.08);
    const drum = !pistol && !scatter && !lmg && !sniper && ring < 0.052,
      fin = pistol
        ? f > 0.232 && h > 0.03 && h < 0.055 && Math.abs(local(0)) > 0.009
        : scatter
          ? f > 0.13 && h > 0.029 && h < 0.053 && Math.abs(local(0)) > 0.019
          : sniper
            ? f < 0.055 && h > 0 && h < 0.025
            : lmg
              ? h > 0.038 && f > 0.145 && Math.abs(local(0)) > 0.019
              : h > 0.027 && f < 0.149 && f > 0.037;
    const pipes = pistol
      ? f > 0.239 && f < 0.32 && h > 0.002 && h < 0.02
      : scatter
        ? f > 0.055 && f < 0.145 && h > -0.016 && h < 0.007
        : sniper
          ? (f > 0.31 && f < 0.402 && Math.abs(h) < 0.032) || (f > 0.108 && f < 0.158 && h < 0)
          : lmg
            ? (f < 0.072 && h > 0.027) || (f > 0.328 && Math.abs(h + 0.012) < 0.018)
            : f > 0.188 && f < 0.273 && Math.abs(h) < 0.018 && lift > 0.04;
    const j = i * 4;
    if (
      (k[i] === 3 || k[i] === 6 || k[i] === 9 || ((pistol || scatter || lmg || sniper) && k[i] === 2)) &&
      (fin || drum || pipes)
    ) {
      const segment = drum && ring > 0.019;
      const lit = segment ? Math.min(1, Math.max(0, heat * 6.3 - 2.5 + (2.6 * (h + 0.08)) / ring)) : heat;
      const power = drum && ring < 0.017 ? 0.65 + 0.35 * heat : lit;
      const edge = 0.53 + 0.47 * Math.min(1, px[j] / 155);
      px[j] = (44 + 211 * Math.min(1, power * 1.6)) * edge;
      px[j + 1] = (15 + 189 * power ** 3) * edge;
      px[j + 2] = (22 + 93 * power ** 4) * edge;
      continue;
    }
    const glow =
      (pistol || scatter || lmg || sniper ? 0 : Math.max(0, 1 - ring / 0.056) * 0.68) + (fin ? 0.36 : pipes ? 0.44 : 0);
    const level = heat * heat * glow * Math.min(1, px[j] / 54);
    px[j] += 138 * level;
    px[j + 1] += 36 * level;
    px[j + 2] += 9 * level;
  }
  // A short blast followed by thinner eddies. Each jet widens and loses heat as
  // it leaves the corresponding aperture. Only transparent sightlines accept mist.
  if (age) {
    const emission = new Float32Array(192 * l.rows);
    for (let n = 0; n < (pistol ? 3 : scatter ? 5 : 4); n++)
      for (const sign of [1, -1]) {
        const z0 = pistol
            ? 0.254 + 0.041 * n
            : scatter
              ? 0.165 + 0.063 * n
              : sniper
                ? 0.353 + 0.012 * n
                : lmg
                  ? 0.169 + 0.052 * n
                  : 0.052 + 0.026 * n,
          side = sign * (pistol ? 0.018 : scatter ? 0.029 : sniper ? 0.023 : lmg ? 0.027 : 0.031),
          phase = n * 1.7 + sign * 0.89;
        const [cx, cy, cd] = seen(s, [
          side,
          pistol
            ? 0.038 + 0.01 * lift
            : scatter
              ? 0.035 + 0.012 * lift
              : sniper
                ? 0.02
                : lmg
                  ? 0.042 + 0.014 * lift
                  : 0.033 + 0.03 * lift,
          z0,
        ]);
        // The outboard vanes deflect both banks to the right. Leave the centre
        // clear by directing the plume at the source, with no cutout at the reticle.
        const [tx, ty] = seen(s, [
          side +
            (pistol
              ? 0.041 + 0.009 * n
              : scatter
                ? 0.024 + 0.007 * n
                : sniper
                  ? 0.002 * n
                  : lmg
                    ? 0.003 * n
                    : 0.027 + 0.004 * n),
          pistol
            ? 0.145 + 0.012 * lift
            : scatter
              ? 0.153 + 0.018 * lift
              : sniper
                ? 0.217
                : lmg
                  ? 0.189 + 0.014 * lift
                  : 0.086 + 0.03 * lift,
          z0 + 0.007,
        ]);
        for (let a = 0; a < 34; a++) {
          const released =
              0.25 +
              a * 0.205 +
              0.13 * n +
              (pistol ? 0.38 * n : scatter ? 0.27 * n : sniper ? 0.11 * n : lmg && n >= 2 ? 1.2 : 0),
            t = age - released;
          if (t <= 0 || t > 7) continue;
          const power = Math.min(1, (7.45 - released) * 0.22),
            speed =
              (pistol ? 0.66 : scatter ? 0.67 : sniper ? 0.73 : lmg ? 0.67 : 0.49) + 0.22 * cell(n, sign) + 0.03 * n;
          const w = speed * (1 - Math.exp(-t * 0.32)) * (0.57 + 0.7 * power);
          const curl = Math.sin(phase + t * 1.13 + a * 0.21);
          const x = cx + (tx - cx) * w + t * (0.7 * curl + 1.05 + 0.22 * (n - 1.5)) + Math.sin(a * 0.81 + n) * 1.15;
          const y = cy + (ty - cy) * w - t * (1.09 + 0.42 * Math.cos(n * 3 + sign)) + 0.89 * Math.sin(phase + a * 0.73);
          const r =
              (0.88 + t * (pistol ? 0.68 : scatter ? 0.76 : sniper ? 0.86 : lmg ? 0.79 : 0.67)) * (1.01 + 0.3 * curl),
            hot = Math.max(0, 1 - t * 0.55) * power;
          for (let b = Math.max(0, Math.floor(y - r)); b <= Math.min(l.rows - 1, y + r); b++)
            for (let u = Math.max(0, Math.floor(x - r)); u <= Math.min(191, x + r); u++) {
              const i = b * 192 + u,
                j = i * 4;
              if (z[i] || (l.hand?.z[i] > 0 && l.hand.z[i] < cd)) continue;
              const fall = 1 - ((u - x) ** 2 + (b - y) ** 2) / (r * r);
              if (fall <= 0) continue;
              const noise = 0.58 + 0.42 * cell(u + n, b - a);
              const opacity = power * (1 - t / 7) ** 1.28 * fall * noise * (0.58 + 0.42 * cell(u >> 1, b >> 1)),
                weight = emission[i] + opacity;
              if (weight < 0.015) continue;
              const q = opacity / weight;
              px[j] += q * (212 + 43 * hot - px[j]);
              px[j + 1] += q * (222 - 69 * hot - px[j + 1]);
              px[j + 2] += q * (226 - 126 * hot - px[j + 2]);
              px[j + 3] = Math.min(
                sniper ? 201 : lmg ? 198 : 168,
                Math.round((sniper ? 225 : lmg ? 218 : 194) * (1 - Math.exp(-0.65 * weight))),
              );
              emission[i] = weight;
            }
        }
      }
  }
  if (l.plain) l.plain.set(px);
}
