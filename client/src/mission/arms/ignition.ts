// What a shot of the Gatling lights and throws out.

/** How brightly its flash lights the gun and the hands, for two frames. */
export function flashGrade(elapsed: number) {
  return elapsed >= 0 && elapsed < 1 / 30 ? (elapsed < 1 / 60 ? 2 : 1) : 0;
}

/** The case it throws out of the right side of its receiver, `q` telling one shot's from the next. */
export function eject(c: OffscreenCanvasRenderingContext2D, age: number, q: number, aim: boolean) {
  const u = (age - 0.018) / 0.102;
  if (u < 0 || u > 1) return;
  const x = Math.round((aim ? 150 : 145) + (49 + q * 1.9) * u);
  const y = Math.round(88 - (59 + q * 4) * u + 53 * u * u);
  const angle = q + u * 7;
  const dx = Math.cos(angle),
    dy = Math.sin(angle);
  c.save();
  for (const pass of [0, 1]) {
    for (let i = -4; i <= 3; i++) {
      const tx = x + Math.round(i * dx),
        ty = y + Math.round(i * dy);
      c.fillStyle =
        pass === 0 ? '#341f19' : i === -4 ? '#fff6d6' : i === -3 ? '#8d512e' : i === 3 ? '#754525' : '#e2a254';
      if (!pass) c.fillRect(tx - 2, ty - 2, 5, 5);
      else {
        c.fillRect(tx - 1, ty - 1, 3, 3);
        c.fillStyle = '#ffe8ae';
        if (i >= -2 && i < 3) c.fillRect(tx, ty - 1, 1, 1);
      }
    }
  }
  c.restore();
}
