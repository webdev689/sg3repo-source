// Registration points are in pixels of the 128 x 56 side profile. Each pair identifies a
// socket on the gun, never a point on the surrounding UI. R5 and kit projections differ.
import type { ArmoryChoice, Foundry } from '../../../shared/armory.ts';
import type { Part } from '../../../shared/crew/cargo.ts';

type Sockets = [number, number, number, number, number?, number?]; // feed, underbarrel, missing glass
const original: Record<string, Sockets> = {
  Claret: [58, 40, 88, 34],
  Sanguine: [67, 44, 95, 34],
  Rouge: [50, 30, 86, 27, 55, 20],
  Insurgent: [62, 36, 94, 36],
  Carmine: [55, 39, 86, 30, 61, 16],
  Horizon: [58, 42, 92, 28],
  Firmament: [65, 39, 102, 36],
  Oracle: [53, 33, 84, 30],
  Warden: [56, 36, 86, 37],
  Undertow: [55, 39, 83, 28, 59, 17],
  Furrow: [55, 33, 77, 35],
  Thresher: [66, 43, 93, 29],
  Solstice: [56, 32, 83, 29],
  Sickle: [62, 32, 88, 35],
  Equinox: [55, 39, 81, 27, 54, 17],
  Sentry: [61, 45, 85, 28],
  Barrage: [60, 47, 88, 29],
  Longwatch: [51, 40, 79, 27],
  Breacher: [66, 43, 91, 32],
  Marshal: [52, 40, 86, 34, 56, 16],
};
const kit: Record<string, Sockets> = {
  Claret: [43, 45, 85, 34],
  Sanguine: [51, 46, 87, 33],
  Rouge: [43, 40, 72, 30],
  Insurgent: [52, 36, 98, 33],
  Carmine: [62, 46, 87, 36, 65, 14],
  Undertow: [50, 51, 90, 23, 47, 8],
  Equinox: [43, 26, 88, 25, 45, 9],
  Marshal: [51, 27, 86, 24, 54, 10],
};
const ink: Record<Foundry, string> = { Crimson: '#ff5545', Jovian: '#657bff', Saturnian: '#4ee3ac', Dorset: '#b493cf' };
const edge = '#0a1019',
  alloy = '#465463',
  rim = '#93a3af',
  light = '#e1ebef',
  shade = '#202b39';
function box(x: number, y: number, w: number, h: number, fill: string) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
}

// Crimson changes the bank of cooling vanes on the cell. Its weapons don't use a box magazine.
function feed(x: number, y: number, deep: boolean, foundry: Foundry) {
  const color = ink[foundry],
    cell = foundry === 'Crimson',
    w = deep ? 16 : 12,
    h = deep ? 11 : 7;
  x -= w / 2;
  y = Math.min(y - 3, 56 - h);
  let art =
    box(x, y, w, 3, edge) +
    box(x + 1, y + 1, w - 2, 1, rim) +
    box(x + 1, y + 3, w - 2, h - 3, edge) +
    box(x + 2, y + 3, w - 4, h - 4, alloy);
  art += box(x + 3, y + 3, w - 6, h - 5, shade) + box(x + 2, y + 3, 1, h - 5, rim);
  if (cell) {
    for (let i = 4; i < w - 3; i += 3)
      art +=
        box(x + i, y + 3, 2, h - 5, '#9e2934') +
        box(x + i, y + 3, 1, h - 6, color) +
        box(x + i, y + 3, 1, 1, '#ffcc92');
  } else {
    art += box(x + 4, y + 3, w - 8, 1, color);
    if (deep) for (let i = 4; i < 12; i += 3) art += box(x + i, y + 5, 2, 3, edge);
  }
  if (deep) art += box(x, y + h - 2, w, 2, edge) + box(x + 2, y + h - 2, w - 4, 1, alloy);
  return art;
}

export function bankIcon(extended: boolean) {
  return `<svg viewBox="0 0 20 14" width="100%" height="100%" aria-hidden="true" shape-rendering="crispEdges">${feed(10, extended ? 4 : 6, extended, 'Crimson')}</svg>`;
}

function mount(x: number, y: number, part: Part, png: string, color: string) {
  const glass = part === 'dot' || part === 'optic',
    grip = part === 'grip',
    laser = part === 'laser';
  const height = glass ? Math.min(y + 1, part === 'dot' ? 9 : 10) : grip ? 15 : 6;
  const top = glass ? y - height + 1 : y - 1;
  const seat = box(x - 5, y - 1, 10, 2, edge) + box(x - 4, y, 8, 1, alloy);
  // Each kit part was baked in isolation, centered on the same canvas as its parent.
  if (png) {
    const width = laser ? 19 : Math.round((height * 128) / 56);
    return (
      seat +
      `<image x="${x - Math.floor(width / 2)}" y="${top}" width="${width}" height="${height}" preserveAspectRatio="none" image-rendering="pixelated" href="data:image/png;base64,${png}"/>`
    );
  }
  if (grip) {
    let art = box(x - 3, y, 6, 14, edge) + box(x - 2, y + 1, 4, 11, alloy) + box(x - 2, y + 1, 1, 11, rim);
    for (let i = 3; i < 12; i += 2) art += box(x - 2, y + i, 4, 1, shade);
    return seat + art + box(x - 2, y + 12, 4, 1, color);
  }
  if (laser)
    return (
      seat +
      box(x - 9, y, 18, 6, edge) +
      box(x - 8, y + 1, 14, 4, shade) +
      box(x - 7, y + 1, 11, 1, rim) +
      box(x - 5, y + 3, 5, 1, color) +
      box(x + 6, y + 2, 3, 2, '#fc4440') +
      box(x + 7, y + 2, 1, 1, light)
    );
  const wide = part === 'optic';
  return (
    seat +
    box(x - 4, y - 3, 8, 3, shade) +
    (wide
      ? box(x - 10, top + 1, 20, 7, edge) +
        box(x - 9, top + 2, 18, 4, alloy) +
        box(x - 8, top + 2, 16, 1, rim) +
        box(x - 8, top + 4, 3, 2, color) +
        box(x + 6, top + 2, 2, 5, color)
      : box(x - 5, top + 3, 11, 4, edge) +
        box(x - 2, top, 5, 6, edge) +
        box(x - 1, top + 1, 3, 4, alloy) +
        box(x - 1, top + 1, 1, 4, light) +
        box(x + 1, top + 1, 1, 4, color))
  );
}

export function layered(
  base: string,
  name: string,
  arm: ArmoryChoice,
  modern: boolean,
  missing: Part[],
  partImage: (part: Part) => string,
) {
  const pins = modern ? kit[name] : original[name];
  if (!pins || base === 'none' || !missing.length) return base;
  const { foundry, sight, under } = arm;
  const [cell, bottom, rail, front, eye, top] = pins;
  // The model exporter refits the frame around the glass and grip. Follow the base of
  // the canister when the projection moves, especially Claret's round power cell.
  let x = cell,
    y = bottom;
  if (modern && foundry === 'Crimson') {
    const grip = under === 'grip';
    if (name === 'Claret') {
      x = grip ? (sight === 2 ? 47 : 45) : 43;
      y = grip ? 41 : 46 + sight;
    }
    if (name === 'Sanguine') y = (grip ? 45 : 46) + sight;
    if (name === 'Rouge') y = 40 + sight - (grip ? 1 : 0);
    if (name === 'Insurgent') y = (grip ? 34 : 36) + sight;
  }
  let art = '';
  for (const part of missing) {
    if (part === 'extended' || part === 'light') art += feed(x, y, part === 'extended', foundry);
    else if (part === 'grip' || part === 'laser') art += mount(rail, front, part, partImage(part), ink[foundry]);
    else if (eye !== undefined && top !== undefined) art += mount(eye, top, part, partImage(part), ink[foundry]);
  }
  if (!art) return base;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="56" shape-rendering="crispEdges">${art}</svg>`;
  return `url(data:image/svg+xml,${encodeURIComponent(svg)}),${base}`;
}
