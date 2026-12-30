// New cargo has no cell on the two published sheets. These small stencils share their
// 48-pixel scale, grade pips and the district enamel. All loadouts use the same drawing.
import { isReward, type Reward } from '../../../shared/crew/cargo.ts';
import { districts } from '../../../shared/crew/districts.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { protectionSlot, type Protection } from '../../../shared/crew/protection.ts';

const fill = (ink: string, path: string) => `<path fill="${ink}" d="${path}"/>`;
const edge = '#080f19',
  dark = '#253441',
  iron = '#4c6574',
  light = '#98acb5',
  rim = '#d4dfda';

function shell(kind: Protection, stripe: string) {
  const heavy = kind.startsWith('siege');
  const scout = kind.startsWith('scout');
  const metal = scout ? '#506961' : heavy ? '#69574c' : iron;
  if (protectionSlot(kind) === 'headgear')
    return [
      fill(edge, 'M7 28V15h4v-5h6V7h15v3h5v4h4v9h3v4h-6v6h-3v8H22v-3h-6v-3h-6v-7Z'),
      fill(metal, 'M9 26V16h4v-5h6V9h11v2h6v5h3v6h3v3H25v9H14v-3H9Z'),
      fill(light, 'M10 23v-7h4v-4h5v-2h11v2H20v3h-5v8Z'),
      fill(rim, 'M19 11h8v1h-8Z'),
      fill(dark, 'M17 19h5v-4h3v8h13v2H23v10h-6Z'),
      fill(stripe, 'M27 13h5v2h2v5h-4v-4h-3ZM12 25h4v4h-4Z'),
      fill(edge, 'M15 23h10v11H15Z'),
      fill(iron, 'M17 24h6v8h-6Z'),
      fill(light, 'M18 25h4v2h-4Z'),
      fill('#245469', 'M26 26h11v3h-3v3h-8Z'),
      fill('#96eced', 'M27 26h9v1h-9Zm1 1h3v2h-3Z'),
      fill(dark, 'M18 34h6v3h8v-4h2v6H22v-2h-4Z'),
      heavy
        ? fill(metal, 'M23 32h8v-2h5v8h-3v2h-9Z') + fill(light, 'M24 32h7v2h-7Z') + fill(edge, 'M30 35h5v2h-5Z')
        : scout
          ? fill(edge, 'M8 11h2v18H8Z') + fill(stripe, 'M7 8h4v4H7Z')
          : fill(dark, 'M21 8h8v3h-8Z'),
    ].join('');
  return [
    fill(edge, 'M6 43V22h3v-5h2V6h8v3h10V6h8v11h2v5h3v21h-8v2H14v-2Z'),
    fill(metal, 'M8 41V24h3v-5h2V8h5v4h12V8h5v11h2v5h3v17Z'),
    fill(light, 'M13 8h5v3h-5ZM30 8h5v3h-5ZM11 20h3v5h-3Z'),
    fill(dark, 'M14 14h20v4h3v19h-4v5H15v-5h-4V18h3Z'),
    fill(metal, 'M15 16h18v4h2v11H13V20h2Z'),
    fill(light, 'M15 16h18v2H15Zm-2 4h2v8h-2Z'),
    fill(rim, 'M16 16h8v1h-8Z'),
    fill(stripe, 'M18 20h12v3H18ZM8 30h3v5H8Zm29 0h3v5h-3Z'),
    fill(edge, 'M17 25h14v2H17Zm0 4h14v2H17Z'),
    heavy
      ? fill(edge, 'M4 12h8v11H4Zm32 0h8v11h-8Z') +
        fill(metal, 'M5 14h6v7H5Zm32 0h6v7h-6Z') +
        fill(light, 'M5 14h6v2H5Zm32 0h6v2h-6Z')
      : '',
    ...[13, 21, 29].map(
      (x) =>
        fill(edge, `M${x} 31h7v11h-7Z`) +
        fill(scout ? dark : metal, `M${x + 1} 32h5v8h-5Z`) +
        fill(light, `M${x + 1} 32h5v2h-5Z`),
    ),
  ].join('');
}

function reward(kind: Reward) {
  if (kind === 'badge')
    return (
      fill(edge, 'M10 4h28v11l-8 8 8 7-4 10-10 6-10-6-4-10 8-7-8-8Z') +
      fill('#ab3a33', 'M12 6h24v8L24 25 12 14Z') +
      fill('#f5d28a', 'M17 6h4v14l-4-4Zm10 0h4v10l-4 4Z') +
      fill('#c88635', 'M24 18l13 10-4 11-9 5-10-6-3-10Z') +
      fill('#fff0b1', 'M24 18l13 10-4 2-9-7-10 7-3-2Z') +
      fill('#593720', 'M24 23l9 7-3 7-6 4-7-4-2-7Z') +
      fill('#ffda78', 'M24 25l2 5h5l-4 3 1 5-4-3-4 3 1-5-4-3h5Z')
    );
  const ward = districts[factions.findIndex((faction) => kind === 'crate' + faction)]!;
  return (
    fill(edge, 'M3 14h4v-4h34v4h4v25H3Z') +
    fill(iron, 'M5 16h4v-4h30v4h4v20H5Z') +
    fill(light, 'M6 16h36v2H6Zm4-4h28v2H10Z') +
    fill(dark, 'M5 21h38v15H5Z') +
    fill(ward.trim, 'M7 24h34v8H7Z') +
    fill(edge, 'M10 12h5v26h-5Zm23 0h5v26h-5Z') +
    fill(light, 'M11 14h3v9h-3Zm23 0h3v9h-3Z') +
    fill(iron, 'M11 25h3v10h-3Zm23 0h3v10h-3Z') +
    fill(ward.light, 'M24 20l7 7-7 7-7-7Z') +
    fill(edge, 'M24 24l3 3-3 3-3-3Z')
  );
}

export function issueIcon(kind: Protection | Reward, ink: string, tier: number) {
  const pips = Array.from({ length: Math.min(5, tier + 1) }, (_none, i) => fill(ink, `M${3 + i * 5} 1h4v3h-4Z`)).join(
    '',
  );
  return `<svg viewBox="0 0 48 48" shape-rendering="crispEdges" aria-hidden="true">${isReward(kind) ? reward(kind) : shell(kind, ink) + pips}</svg>`;
}
