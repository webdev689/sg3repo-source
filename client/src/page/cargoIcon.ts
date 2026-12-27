// Small grid silhouettes use whole pixels so the same parts stay readable on the vendor's rack.
import type { CargoItem } from '../../../shared/cargo.ts';
import { type ItemKey, type Part, isGoods, isPart, isSkin } from '../../../shared/crew/cargo.ts';
import { isThrowable, type Throwable } from '../../../shared/crew/supplies.ts';
import { gradeInk, lootColor } from '../platform/loot.ts';

/** Whether a thing has a grade, which is written beside its name. */
export const isGraded = (kind: CargoItem['kind']): kind is 'weapon' | 'medkit' | Throwable | Part =>
  kind === 'weapon' || kind === 'medkit' || isThrowable(kind) || isPart(kind);
/** A thing's colour in a hold or a pack: its grade's, or its kind's where it has no grade. */
export function cargoInk(kind: CargoItem['kind'], tier: number): string {
  if (isGraded(kind)) return gradeInk[tier] ?? gradeInk[0];
  if (kind === 'anomalous' || isSkin(kind)) return gradeInk[4];
  if (kind === 'highGrade') return gradeInk[3];
  if (kind === 'material') return 'var(--ice)';
  return isGoods(kind) || kind === 'repairTool' ? '#9baab9' : lootColor({ kind, tier });
}

const paint = { dusk: '#bb93ff', glacier: '#78e5ff', solar: '#f8b657' };
export function cargoIcon(item: ItemKey, tier: number, variant = 0) {
  const shade = '#121c26',
    iron = '#546474',
    rim = '#a1b2bd',
    white = '#e4f1f6',
    bronze = '#d18b55';
  const ink = isSkin(item) ? paint[item] : (gradeInk[tier] ?? white);
  let art = '';
  function box(x: number, y: number, w: number, h: number, color: string) {
    art += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`;
  }
  function plate(x: number, y: number, w: number, h: number, color = iron) {
    box(x, y, w, h, shade);
    box(x + 1, y + 1, w - 2, h - 3, color);
    box(x + 1, y + 1, w - 2, 1, rim);
    box(x + 1, y + 1, 1, h - 3, white);
  }
  function ribs(x: number, y: number, n: number, h: number, color = shade) {
    for (let i = 0; i < n; i++) box(x + i * 2, y, 1, h, color);
  }
  switch (item) {
    case 'grip':
      plate(8, 3, 16, 6);
      plate(12, 8, 9, 14);
      box(13, 10, 7, 2, ink);
      for (let y = 13; y < 20; y += 2) box(13, y, 6, 1, shade);
      plate(11, 20, 11, 4);
      break;
    case 'laser':
      plate(8, 5, 17, 6);
      plate(5, 9, 23, 10);
      plate(2, 10, 6, 8);
      box(2, 12, 2, 3, '#ff5d57');
      ribs(19, 11, 4, 5);
      box(10, 12, 6, 2, ink);
      break;
    case 'dot':
      plate(7, 16, 19, 6);
      plate(9, 5, 8, 14);
      plate(12, 12, 12, 7);
      box(7, 6, 3, 10, '#83d5ed');
      box(19, 13, 3, 3, '#ff635d');
      box(10, 17, 5, 1, ink);
      break;
    case 'optic':
    case 'scope': {
      const long = item === 'scope';
      plate(9, 15, 15, 6);
      plate(long ? 1 : 4, 8, long ? 30 : 24, 9);
      plate(long ? 1 : 4, 6, long ? 9 : 7, 13);
      plate(long ? 24 : 21, 7, 6, 11);
      plate(13, 4, 7, 6);
      ribs(14, 6, 3, 3);
      box(long ? 2 : 5, 9, 2, 6, '#80daec');
      box(12, 11, 9, 2, ink);
      box(16, 14, 3, 1, rim);
      break;
    }
    case 'extended':
    case 'light': {
      const h = item === 'light' ? 13 : 19;
      plate(10, 2, 12, h, item === 'light' ? rim : iron);
      ribs(13, 6, 4, h - 7);
      plate(9, h, 15, 5);
      box(10, h + 1, 13, 2, ink);
      box(12, 3, 5, 2, bronze);
      if (variant >= 4) box(20, 5, 2, 6, shade);
      break;
    }
    case 'material':
    case 'highGrade':
      for (const [x, y] of [
        [3, 13],
        [15, 13],
        [9, 6],
      ] as const) {
        plate(x, y, 14, 8, item === 'material' ? iron : bronze);
        box(x + 3, y + 3, 6, 1, item === 'material' ? rim : '#ffdd8d');
        box(x + 10, y + 1, 2, 5, shade);
      }
      break;
    case 'anomalous':
    case 'prism':
    case 'relic':
    case 'core': {
      const tone = { anomalous: '#db91ff', prism: '#57c8dc', relic: '#f3bb63', core: '#fa7448' }[item];
      if (item === 'core' || item === 'relic') plate(5, 5, 22, 16);
      for (let i = 0; i < 10; i++) {
        const n = Math.min(7, i + 1);
        for (const y of [3 + i, 21 - i]) {
          box(16 - n, y, n * 2, 1, tone);
          box(16 - n, y, 2, 1, white);
          box(16 + n - 2, y, 2, 1, iron);
        }
      }
      if (item !== 'prism') {
        plate(8, 2, 16, 5);
        plate(8, 18, 16, 5);
      }
      if (item === 'relic') ribs(9, 7, 8, 11);
      break;
    }
    case 'wire':
    case 'coil':
      plate(4, 6, 24, 14);
      plate(5, 4, 5, 18);
      plate(22, 4, 5, 18);
      box(10, 7, 12, 11, item === 'wire' ? bronze : '#faad57');
      ribs(11, 8, 6, 9, item === 'wire' ? '#6f3a34' : '#984925');
      box(10, 9, 12, 2, '#ffd992');
      if (item === 'wire') box(17, 17, 12, 2, bronze);
      break;
    case 'lens':
      plate(5, 6, 22, 14);
      plate(8, 4, 16, 18);
      box(10, 7, 12, 11, '#2e6275');
      box(11, 7, 5, 2, '#72d3e8');
      box(11, 9, 2, 3, white);
      box(18, 15, 3, 2, '#57a8ba');
      break;
    case 'regulator':
      plate(2, 9, 28, 9);
      plate(10, 5, 12, 17);
      plate(7, 3, 18, 6);
      ribs(9, 5, 8, 3);
      box(14, 12, 4, 4, bronze);
      break;
    case 'archive':
      plate(7, 3, 18, 20);
      box(11, 5, 10, 6, shade);
      ribs(10, 16, 7, 4, bronze);
      box(13, 7, 4, 2, '#64d2ba');
      break;
    case 'dusk':
    case 'glacier':
    case 'solar':
      plate(7, 4, 18, 18);
      box(10, 7, 12, 11, ink);
      box(9, 18, 14, 2, shade);
      for (let i = 0; i < 7; i++) box(10 + i, 14 - i, 4, 1, white);
      box(18, 5, 4, 3, shade);
      box(11, 20, 7, 1, ink);
  }
  return `<svg aria-hidden="true" viewBox="0 0 32 26" shape-rendering="crispEdges" style="width:100%;height:100%;display:block">${art}</svg>`;
}
