// A flash lifts the barrel, sleeve and gripping hand for two frames. The source
// sheet is untouched, including all uncovered pixels in and around the sight.
import { ports } from './pose.ts';

export function flashGrade(elapsed: number) {
  // Subtracting a bore's event time can put a frame boundary just below its integer tick.
  const tick = Math.floor(elapsed * 60 + 1e-7);
  return elapsed >= 0 && tick < 2 ? 2 - tick : 0;
}
export function lightCel(pixels: Uint8ClampedArray, gun: string, grade: number, port?: readonly number[]) {
  const rim = parseInt(ports[gun]!.colors[2]!.slice(1), 16);
  const tint = [rim >> 16, (rim >> 8) & 255, rim & 255];
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) continue;
    const red = pixels[i]!,
      green = pixels[i + 1]!,
      blue = pixels[i + 2]!;
    const brightest = Math.max(red, green, blue);
    if (brightest < 24) continue;
    const glint = brightest > 150 && brightest - Math.min(red, green, blue) > 89;
    const x = (i / 4) % 192,
      y = Math.floor(i / 768);
    // Quantized falloff keeps the highlight on the barrel instead of whitening the sleeve and the entire stock.
    const dist = port ? (x - port[0]!) ** 2 + (y - port[1]!) ** 2 : 0;
    if (dist >= 48 ** 2) continue;
    const strength = dist < 16 ** 2 ? 1 : dist < 32 ** 2 ? 0.6 : 0.3;
    const colored = dist < 32 ** 2 && grade === 2 && ((x + 2 * y) & 3) === 0;
    const lift = grade * strength * (glint ? 21 : 11);
    for (let c = 0; c < 3; c++) {
      const value = pixels[i + c]!;
      pixels[i + c] = colored ? value * 0.78 + tint[c]! * 0.22 + lift : value + lift;
    }
  }
}

/** The Sentry already ejects brass on its painted frames. Only the rotary
 * weapon needs a case in addition to the bright point on each moving barrel. */
export function eject(c: OffscreenCanvasRenderingContext2D, age: number, q: number, aim: boolean) {
  const u = (age - 0.018) / 0.102;
  if (u < 0 || u > 1) return;
  const x = Math.round((aim ? 160 : 152) + (49 + q * 1.9) * u);
  const y = Math.round(83 - (59 + q * 4) * u + 53 * u * u);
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
