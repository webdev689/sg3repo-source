// Reflect the lamps painted into the ship's own sheet once, when the deck is
// assembled. The shader continues to use the same 20-byte vertex, with the
// commander's light choice applied on top of the local colour.
import { VERTEX_BYTES, type Group } from './frame.ts';
import { rgb } from './ink.ts';
import type { Index } from './pixels.ts';

interface Lamp {
  x: number;
  y: number;
  z: number;
  colour: number[];
}

const reach = 1.48;
const cell = (x: number, y: number, z: number) => Math.floor(x) + Math.floor(y) * 1024 + Math.floor(z) * 1048576;

export function deckLight(
  { buffer, groups, atlas }: { buffer: ArrayBuffer; groups: readonly Group[]; atlas: Index },
  colours: Readonly<Record<string, string>>,
) {
  const lamps = Object.entries(atlas.tiles).flatMap(([key, slot]) =>
    key.startsWith('lit') && colours[key] ? [{ ...slot, colour: rgb(colours[key]) }] : [],
  );
  if (!lamps.length) return;
  const bytes = new Uint8Array(buffer);
  const pos = new Float32Array(buffer);
  const uv = new Uint16Array(buffer);
  const [w, h] = atlas.size;
  // Only permanent sections illuminate each other. An upgraded crane lights
  // its own links, with no ghost left on the deck if it is unequipped.
  const sections = new Map<string | Group, Group[]>();
  for (const g of groups) {
    const key = g.slot === 'fixed' ? g.zone : g;
    const section = sections.get(key);
    if (section) section.push(g);
    else sections.set(key, [g]);
  }
  for (const parts of sections.values()) {
    const bulbs = new Map<number, Lamp>();
    for (const { first, count } of parts) {
      const end = (first + count) * VERTEX_BYTES;
      for (let b = first * VERTEX_BYTES; b < end; b += 3 * VERTEX_BYTES) {
        if (!bytes[b + 19]) continue;
        const u = (uv[b / 2 + 6]! * w) / 65535;
        const v = (uv[b / 2 + 7]! * h) / 65535;
        const tile = lamps.find(
          (s) => u >= s.x - 0.1 && u <= s.x + s.w + 0.1 && v >= s.y - 0.1 && v <= s.y + s.h + 0.1,
        );
        if (!tile) continue;
        // Sample a strip along its length. Shared corners count only once.
        for (let corner = 0; corner < 3; corner++) {
          const i = (b + corner * VERTEX_BYTES) / 4;
          const x = pos[i]!,
            y = pos[i + 1]!,
            z = pos[i + 2]!;
          bulbs.set(cell(x * 2, y * 2, z * 2), { x, y, z, colour: tile.colour });
        }
      }
    }
    if (!bulbs.size) continue;
    // Each point queries only one bin. This index is discarded before play.
    const bins = new Map<number, Lamp[]>();
    for (const source of bulbs.values()) {
      const { x, y, z } = source;
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          for (let k = -1; k <= 1; k++) {
            const id = cell(x / reach + i, y / reach + j, z / reach + k);
            const near = bins.get(id);
            if (near) near.push(source);
            else bins.set(id, [source]);
          }
    }
    for (const { first, count } of parts) {
      const end = (first + count) * VERTEX_BYTES;
      for (let b = first * VERTEX_BYTES; b < end; b += VERTEX_BYTES) {
        if (bytes[b + 19]) continue;
        const i = b / 4;
        const x = pos[i]!,
          y = pos[i + 1]!,
          z = pos[i + 2]!;
        const near = bins.get(cell(x / reach, y / reach, z / reach));
        if (!near) continue;
        let power = 0,
          paint: number[] | undefined;
        for (const lamp of near) {
          const dx = x - lamp.x,
            dy = y - lamp.y,
            dz = z - lamp.z;
          const gain = 1 - (dx * dx + dy * dy + dz * dz) / (reach * reach);
          if (gain <= power) continue;
          power = gain;
          paint = lamp.colour;
        }
        if (!paint) continue;
        // Keep the original contact shade. The extra light is proportional
        // to the sky already reaching the surface, including under a lid.
        for (let ch = 0; ch < 3; ch++) {
          const source = paint[ch]! / 255;
          const value = bytes[b + 16 + ch]!;
          bytes[b + 16 + ch] = Math.min(255, Math.round(value * (1 + 0.38 * source * source * power * power)));
        }
      }
    }
  }
}

// Mark polished tiles during assembly, after the contact bake. 1 and 2 in
// the otherwise zero emission byte are material codes decoded by place().
// All three corners receive the same code, including at an atlas seam.
export function polishedDeck({ buffer, atlas }: { buffer: ArrayBuffer; atlas: Index }) {
  const metals = new Set(['brushed', 'steel', 'copper', 'brass', 'trim', 'plateEdge', 'chrome']);
  const slots = Object.entries(atlas.tiles).flatMap(([name, box]) => {
    const code = name === 'glass' || name === 'darkGlass' ? 2 : metals.has(name) ? 1 : 0;
    return code ? [{ ...box, code }] : [];
  });
  const stride = VERTEX_BYTES;
  const bytes = new Uint8Array(buffer);
  const uv = new Uint16Array(buffer);
  const [w, h] = atlas.size;
  for (let b = 0; b + 3 * stride <= buffer.byteLength; b += 3 * stride) {
    if (bytes[b + 19] || bytes[b + stride + 19] || bytes[b + 2 * stride + 19]) continue;
    const i = b / 2 + 6;
    const x = ((uv[i]! + uv[i + stride / 2]! + uv[i + stride]!) * w) / (3 * 65535);
    const y = ((uv[i + 1]! + uv[i + 1 + stride / 2]! + uv[i + 1 + stride]!) * h) / (3 * 65535);
    for (const slot of slots) {
      if (x < slot.x || x > slot.x + slot.w || y < slot.y || y > slot.y + slot.h) continue;
      for (let k = 0; k < 3; k++) bytes[b + k * stride + 19] = slot.code;
      break;
    }
  }
}
