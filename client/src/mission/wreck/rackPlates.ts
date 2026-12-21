// Enamel inserts and inset light boxes. These are whole texel surfaces like the
// hull skins. Only the authored receiver itself is a separate, raised cutout.
import { weaponClass } from '../../platform/armory.ts';
import type { RackState } from '../../rules/mission.ts';
import { bone, brass } from './insignia.ts';
import { black, cold, dark, edge, iron, seed, steel, warm } from './kit.ts';
import { tiles } from './skins.ts';

type Paint = OffscreenCanvasRenderingContext2D;
export type Bay = RackState['slots'][number];
const trim: Record<Bay['foundry'], string> = {
  Crimson: '#f77769',
  Jovian: '#7ad2ff',
  Saturnian: '#92edc8',
  Dorset: '#d8aeff',
  Gatling: warm,
};

function enamel(key: string, w: number, h: number, draw: (b: Paint) => void) {
  const id = 'locker/' + key;
  const old = tiles.get(id);
  if (old) return old;
  const surface = new OffscreenCanvas(w, h);
  const b = surface.getContext('2d')!;
  b.fillStyle = dark;
  b.fillRect(0, 0, w, h);
  draw(b);
  const wear = seed(712 + w);
  for (let i = 0; i < w * h * 0.017; i++) {
    b.fillStyle = i % 5 ? '#02061549' : '#efcca527';
    b.fillRect(Math.floor(w * wear()), Math.floor(h * wear()), 1 + Math.floor(3 * wear()), 1);
  }
  tiles.set(id, surface);
  return surface;
}

export function stencil(word: string, hue: string) {
  return enamel(word + hue, 256, 48, (b) => {
    b.textAlign = 'center';
    b.fillStyle = hue;
    b.font = '45px Barlow, sans-serif';
    b.fillText(word, 128, 39, 218);
    for (const x of [3, 246]) {
      if (word === 'FRAG') {
        for (let i = 0; i < 3; i++) b.fillRect(x, 8 + i * 12, 7, 7);
      } else b.fillRect(x, 6, 7, 36);
    }
  });
}

export function inventory(bay: Bay, index: number, issued: boolean) {
  const { foundry, weapon, variant } = bay;
  const type = weaponClass(variant);
  return enamel([index, weapon, type, issued].join('-'), 256, 64, (b) => {
    const color = issued ? edge : trim[foundry];
    b.fillStyle = color;
    b.fillRect(0, 0, 48, 64);
    b.fillRect(54, 55, 196, 2);
    b.font = '38px Barlow, sans-serif';
    b.fillStyle = black;
    b.fillText(String(index + 1).padStart(2, '0'), 6, 44, 36);
    b.fillStyle = issued ? steel : '#fff5dd';
    b.fillText(issued ? 'ISSUED' : weapon.toUpperCase(), 57, 43, 117);
    b.fillStyle = color;
    b.font = '14px DM, monospace';
    b.textAlign = 'right';
    b.fillText(type.toUpperCase(), 249, 26, 69);
    b.fillStyle = bone;
    b.font = '12px DM, monospace';
    b.fillText(foundry.toUpperCase(), 249, 42, 69);
  });
}

// The recessed plate has a brushed top light, perforations and two indexed
// rails. Each bay takes a separate deep shadow from the receiver above it.
export function cradle() {
  return enamel('cradle', 192, 112, (b) => {
    const shade = b.createLinearGradient(0, 0, 0, 112);
    shade.addColorStop(0, '#729297');
    shade.addColorStop(0.14, '#a9c0bd');
    shade.addColorStop(0.77, '#637e82');
    shade.addColorStop(1, '#314653');
    b.fillStyle = shade;
    b.fillRect(0, 0, 192, 112);
    for (let y = 7; y < 112; y += 8)
      for (let x = 4; x < 192; x += 8) {
        b.fillStyle = '#dbe8d733';
        b.fillRect(x, y + 1, 2, 2);
        b.fillStyle = '#15243685';
        b.fillRect(x, y, 2, 2);
      }
    for (const x of [35, 142]) {
      b.fillStyle = iron;
      b.fillRect(x, 0, 10, 112);
      b.fillStyle = cold;
      b.fillRect(x + 1, 0, 1, 112);
      for (let y = 0; y < 112; y += 6) {
        b.fillStyle = black;
        b.fillRect(x + 4, y, 3, 4);
      }
    }
    b.fillStyle = brass;
    for (let i = 0; i < 8; i++) b.fillRect(74 + 6 * i, 106, 4, 3);
  });
}
