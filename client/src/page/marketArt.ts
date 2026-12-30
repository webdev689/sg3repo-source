import type { MarketId } from '../platform/market.ts';
import { finish, marks } from '../platform/marketSigns.ts';

function paint(id: MarketId) {
  const [, trim, , light] = finish[id];
  return { trim, light };
}
export const shopColors = {
  atelier: paint('atelier'),
  Crimson: paint('Crimson'),
  Jovian: paint('Jovian'),
  Saturnian: paint('Saturnian'),
  Dorset: paint('Dorset'),
  black: paint('black'),
  convenience: paint('convenience'),
  tailor: paint('tailor'),
};

// Read the eleven-pixel stencil on the stall. Retain the enamel bevel at menu scale.
export function marketMark(id: MarketId) {
  const [base, mid, edge, accent] = finish[id];
  const plate = 'M7 1h12v2h3v2h2v3h1v10h-1v3h-2v2h-3v2H7v-2H4v-2H2v-3H1V8h1V5h2V3h3z';
  let pixels = '';
  for (const [y, row] of marks[id].entries()) {
    for (let x = 0; x < 11; x++) if (row & (1 << x)) pixels += 'M' + x + ' ' + y + 'h1v1h-1z';
  }
  return `<svg aria-hidden="true" shape-rendering="crispEdges" viewBox="0 0 26 27">
 <path fill="#060c13" d="${plate}" transform="translate(0 1)"/>
 <path fill="${base}" stroke="${edge}" d="${plate}"/>
 <path fill="${mid}" d="M7 4h12v2h2v2h1v10h-1v2h-2v2H7v-2H5v-2H4V8h1V6h2z"/>
 <path fill="#fff" opacity=".57" d="M7 1h12v1H7zM4 3h3v1H4zM2 5h2v2H2zM1 8h1v6H1z"/>
 <path fill="#050c14" d="${pixels}" transform="translate(6.4 7.5) scale(1.2)"/>
 <path fill="${id === 'convenience' ? '#ffebc2' : accent}" d="${pixels}" transform="translate(6.4 6.4) scale(1.2)"/>
 </svg>`;
}
