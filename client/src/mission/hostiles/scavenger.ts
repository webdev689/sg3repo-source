// A scavenged issue uses the standing and falling soldier's original pose, contacts and muzzle.
// Wash the armour toward dusty canvas and iron. Keep the original alpha, blood and exposed skin.
export function scavenged(pixels: Uint32Array) {
  for (let i = 0; i < pixels.length; i++) {
    const pixel = pixels[i]!,
      r = pixel & 255,
      g = (pixel >>> 8) & 255,
      b = (pixel >>> 16) & 255;
    if (!(pixel >>> 24) || (r > g * 1.55 && g >= b * 0.9)) continue;
    const value = (r * 3 + g * 5 + b * 2) / 10;
    pixels[i] =
      (pixel & 0xff000000) |
      (Math.round(value * 0.66) << 16) |
      (Math.round(value * 0.82) << 8) |
      Math.round(value * 0.93);
  }
}
