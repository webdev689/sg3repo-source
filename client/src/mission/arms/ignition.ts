// What a shot of the Gatling lights and throws out.

/** How brightly its flash lights the gun and the hands, for two frames. */
export function flashGrade(elapsed: number) {
  // Subtracting a bore's event time can put a frame boundary just below its integer tick.
  const tick = Math.floor(elapsed * 60 + 1e-7);
  return elapsed >= 0 && tick < 2 ? 2 - tick : 0;
}

/** The first two exposures of a report. Aim the fan along the actual bore, leaving room for the reticle. */
export function rotaryFlash(pen: OffscreenCanvasRenderingContext2D, x: number, y: number, seed: number, grade: number) {
  if (!grade) return;
  const angle = Math.atan2(54 - y, 96 - x) + 0.14 * Math.sin(seed * 4);
  const room = Math.hypot(96 - x, 54 - y) - 4.5;
  for (const arm of [-1, 1, 0]) {
    const a = angle + arm * 1.01;
    const reach = (arm ? 8 : 7) + ((seed + arm + 1) % 4);
    const length = Math.min(arm ? room + 6 : room, reach) * (grade === 2 ? 1 : 0.66);
    for (let i = Math.ceil(length) - 1; i >= 0; i--) {
      const t = i / length;
      const w = Math.max(1, Math.round((grade === 2 ? (arm ? 5 : 6) : 4) * (1 - t)));
      const left = Math.round(Math.cos(a) * i - w / 2);
      const top = Math.round(Math.sin(a) * i - w / 2);
      pen.fillStyle = t < 0.77 ? '#ffb459' : '#ce5e2e';
      pen.fillRect(left, top, w, w);
      if (w > 2) {
        pen.fillStyle = '#fff5ce';
        pen.fillRect(left + 1, top + 1, w - 2, w - 2);
      }
    }
  }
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
