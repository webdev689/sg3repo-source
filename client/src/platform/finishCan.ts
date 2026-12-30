// Same 48px paint tin as the inventory sheet. Each Atelier finish has its
// own cut-out in the label so they stay distinct with motion switched off.
import type { MovingSkin } from '../../../shared/armory.ts';

const labels = {
  nebula: [
    '38264c',
    '6b448d',
    'b67cc2',
    'fbb6c7',
    'M19 14h2v5h2v2h4v2h-4v2h-2v5h-2v-5h-2v-2h-4v-2h4v-2h2zM29 17h2v3h-2zM26 27h3v3h-3z',
  ],
  faultline: ['49212a', '912e27', 'e86835', 'ffb257', 'M24 15h6l-7 7h5L17 33l4-9h-5z'],
  undertow: [
    '12354d',
    '16647a',
    '2ba3a9',
    '77dbca',
    'M14 21h4v-2h4v-2h6v2h3v3h-4v-2h-4v2h-4v2h-5zM14 27h5v-2h5v-2h4v2h3v3h-4v-2h-2v2h-5v2h-6z',
  ],
} as const;

// Inventory markup and the Court's worker-side decal share these native 48px paths.
export function finishCanLayers(id: MovingSkin) {
  const [deep, mid, lit, edge, glyph] = labels[id];
  return [
    ['060a11', 'M19 3H34V5H36V10H38V14H40V35H38V41H34V43H13V41H10V36H9V14H12V9H14V5H19Z'],
    ['273043', 'M20 4H33V6H35V11H37V15H12V11H14V6H20ZM11 34H37V40H34V42H14V40H11Z'],
    ['79859b', 'M16 6H23V5H31V7H25V9H16ZM13 11H24V13H13ZM12 37H17V39H12Z'],
    ['c4d4db', 'M22 5H25V6H22ZM15 7H19V9H15Z'],
    [deep, 'M10 15H37V17H39V34H37V37H30V39H16V37H12V34H10Z'],
    [mid, 'M11 15H34V35H29V37H15V35H11Z'],
    [lit, 'M11 15H22V16H27V37H16V35H11ZM19 7H27V10H19Z'],
    [edge, 'M12 15H18V16H20V34H13V32H11V17H12ZM19 7H24V8H19Z'],
    ['fff2da', glyph],
    [edge, 'M28 39H30V41H28ZM32 38H34V40H32Z'],
  ] as const;
}

export function finishCan(id: MovingSkin) {
  const layers = finishCanLayers(id).map(([color, path]) => `<path fill="#${color}" d="${path}"/>`);
  return `<svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true" shape-rendering="crispEdges">
   ${layers.join('\n   ')}
  </svg>`;
}
