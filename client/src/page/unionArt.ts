import type { Item, Sigil, Prop } from '../../../shared/union/types.ts';
import { sigilColors, sigilGrid, sigilKey } from '../platform/unionSigil.ts';
import type { HullPortrait } from '../platform/union.ts';
import { tints } from '../../../shared/union/catalog.ts';

// Cache the finished paths by the complete design, including all dyes. A name
// keystroke need not rebuild dozens of identical miniature stencils.
const badges = new Map<string, string>();
export function badge(sigil: Sigil, blank = false) {
  const design = sigilKey(sigil) + (blank ? '*' : '');
  const saved = badges.get(design);
  if (saved) return saved;
  const inks = sigilColors(sigil);
  const ink = inks.map(() => '');
  for (const [y, row] of sigilGrid(sigil, blank).entries())
    for (let x = 0; x < row.length;) {
      let end = x + 1;
      while (row[end] === row[x]) end++;
      const key = Number(row[x]);
      if (key) ink[key] += 'M' + x + ' ' + y + 'h' + (end - x) + 'v1H' + x + 'z';
      x = end;
    }
  const svg = `<svg class="uhBadge" aria-hidden="true" shape-rendering="crispEdges" viewBox="0 0 19 19">${ink.map((path, index) => (path ? `<path fill="${inks[index]}" d="${path}"/>` : '')).join('')}</svg>`;
  if (badges.size >= 112) badges.delete(badges.keys().next().value!);
  badges.set(design, svg);
  return svg;
}

// Small, two-tone silhouettes for the market and the deck plan. The heavier
// near edge shows the orientation of a fitting even at the smallest grid size.
const icons: Record<Prop, [string, string]> = {
  bench: ['M4 10h24v9h1v5H3v-5h1zM5 24v4h3v-4M24 24v4h3v-4', 'M6 12h20v4H6zM4 20h24v2H4z'],
  table: ['M3 16 9 9h14l6 7v5H3zM6 21v7h3v-7M23 21v7h3v-7', 'M5 16 10 11h12l5 5zM4 18h24v1H4z'],
  lamp: ['M10 4h12l5 11v2H5v-2zM15 17h2v8h5v3H10v-3h5z', 'M12 6h8l3 8H9zM13 17h6v3h-6z'],
  plant: [
    'M9 18h14l-2 10H11zM15 3l4 7-2 9h-2l-2-9zM5 7l7 3 3 8-8-5zM26 7l-2 7-7 4 3-8z',
    'M10 19h12v2H10zM12 22h3v4h-3z',
  ],
  banner: ['M5 3h22v3H5zM8 6h16v22l-8-4-8 4z', 'M16 7l2 5 5 2-5 2-2 5-2-5-5-2 5-2z'],
  trophy: ['M8 4h16v9l-6 6v4h6v5H8v-5h6v-4l-6-6zM8 6H3v7l8 4M24 6h5v7l-8 4', 'M11 6h10v6l-5 5-5-5zM10 24h12v2H10z'],
  partition: ['M3 8l9-3 8 3 9-3v22l-9 2-8-3-9 3z', 'M6 10l4-2v15l-4 2zM15 9l3 2v14l-3-2zM23 10l4-2v15l-4 2z'],
  rug: ['M7 7h18l5 18H2zM4 26h3v2H4zM25 26h3v2h-3z', 'M9 10h14l3 12H6zM16 12l6 4-6 4-6-4z'],
  shelf: ['M6 3h20v25H6z', 'M9 6h14v5H9zM9 13h14v5H9zM9 20h14v5H9z'],
  sofa: ['M5 8h22v7h3v11H2V15h3z', 'M8 10h7v7H8zM17 10h7v7h-7zM7 19h18v4H7z'],
};
export function art(item: Item, sigil?: Sigil) {
  if (item === 'outfit') return '<canvas data-coat width="48" height="64" aria-label="Commander fitting"></canvas>';
  if (item === 'starfarer')
    return '<canvas data-recruit="sample" width="52" height="67" aria-label="Crew fitting"></canvas>';
  if (item === 'veil' || item === 'shatter' || item === 'surge')
    return `<i class="mkGun" data-reforge="${item}" aria-hidden="true"></i>`;
  if (item === 'insignia')
    return sigil
      ? badge(sigil)
      : '<svg class="uhArt" aria-hidden="true" viewBox="0 0 32 32"><path d="M5 7L16 3 27 7V17L16 29 5 17Z" fill="#182838" stroke="#a7bdce" stroke-width="2" stroke-dasharray="3 2"/></svg>';
  const [body, details] = icons[item];
  const ink =
    item === 'plant'
      ? '#63b486'
      : item === 'lamp' || item === 'trophy'
        ? '#ffb553'
        : sigil
          ? tints[sigil.tint]
          : '#8b9eb1';
  return `<svg class="uhArt" aria-hidden="true" viewBox="0 0 32 32">
 <path fill="#040d18" transform="translate(0 1)" stroke="#040d18" stroke-width="1.7" d="${body}"/>
 <path fill="${ink}" stroke="#c1d3d9" stroke-width=".45" d="${body}"/>
 <path fill-rule="evenodd" fill="#fff0c6" d="${details}"/>
 ${item === 'banner' && sigil ? badge(sigil).replace('<svg ', '<svg width="14" height="14" x="9" y="8" ') : ''}</svg>`;
}
const prints = new WeakMap<HullPortrait, Map<number, HTMLCanvasElement>>();
export function printHull(canvas: HTMLCanvasElement, model: HullPortrait, paint: number) {
  const cache = prints.get(model) ?? new Map<number, HTMLCanvasElement>();
  prints.set(model, cache);
  const context = canvas.getContext('2d');
  if (!context) return;
  const last = cache.get(paint);
  if (last) {
    context.drawImage(last, 0, 0);
    return;
  }
  const { paths, colors } = model;
  for (let i = 0; i < paths.length; i += 7) {
    context.fillStyle = context.strokeStyle = colors[paths[i]!]![paint]!;
    context.beginPath();
    context.moveTo(paths[i + 1]!, paths[i + 2]!);
    context.lineTo(paths[i + 3]!, paths[i + 4]!);
    context.lineTo(paths[i + 5]!, paths[i + 6]!);
    context.closePath();
    context.stroke();
    context.fill();
  }
  cache.set(paint, canvas);
}
