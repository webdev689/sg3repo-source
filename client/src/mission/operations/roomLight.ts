// Reflected colour is part of the existing floor batch. A rebuild after damage
// starts from the surviving ceiling pieces, never the former roof outline.
import type { Colour } from '../render/g.ts';
import { tone } from './ecology.ts';
import type { Floor } from './storeys.ts';

type Source = { x: number; z: number; halfX: number; halfZ: number; y: number; rgb: number; strength: number };

export function roomLight({ room, windows }: Floor) {
  const sources: Source[] = [];
  const { w, d, z, height } = room;
  function strip(x: number, y: number, z: number, width: number, depth: number, rgb: number) {
    sources.push({ x, y, z, halfX: width / 2, halfZ: depth / 2, rgb, strength: 1 });
  }
  // A broken pane admits the same sky as the opening. Light reaches the sill
  // and the first few metres of the room, even with the power out.
  for (const { x, z, width, sill, head } of windows)
    sources.push({ x, y: (sill + head) / 2, z, halfX: width / 2, halfZ: 0, rgb: 0xb9d7ec, strength: 0.76 });

  function paint(x: number, y: number, v: number, colour: Colour): Colour {
    const base = typeof colour === 'number' ? colour : parseInt(colour.slice(1), 16);
    if (base >>> 24) return colour; // Preserve glass, signals and their material tags.
    const edge = Math.max(0, Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(v - z)) - 0.32);
    const cove = Math.max(0, 1 - edge / 1.05);
    const foot = Math.max(0, 1 - y / 0.72);
    const joint = Math.max(foot, 1 - (height - y) / 0.52);
    const shade = 1 - 0.09 * foot - cove * (0.05 + 0.21 * joint);
    // Select the nearest bright strip instead of stacking light where the
    // stair cut divides a ceiling. A strip is a line, including at its ends.
    let strength = 0,
      tint = 0;
    for (const s of sources) {
      const dx = Math.max(0, Math.abs(x - s.x) - s.halfX);
      const dz = Math.max(0, Math.abs(v - s.z) - s.halfZ);
      const dy = (s.y - y) * 0.65;
      const gain = 1 - (dx * dx + dy * dy + dz * dz) / 16;
      if (gain <= 0) continue;
      const value = gain * gain * s.strength;
      if (value > strength) {
        strength = value;
        tint = s.rgb;
      }
    }
    // Keep the shared geometry colour cache bounded across generated plans.
    const amount = Math.round(strength * 12) / 12;
    return tone(base, tint, 0.117 * amount, Math.round(shade * 16) / 16);
  }
  return { strip, paint };
}
