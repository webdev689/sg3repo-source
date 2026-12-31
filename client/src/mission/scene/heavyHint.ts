// What a first tank, drum or pack can do, said once each on a mission, as the weapon gets to it.
import { fieldKeys, type FieldControls } from '../../platform/keyBindings.ts';
import { guns } from '../arms/guns.ts';
import { isHeavy } from '../../rules/ordnance.ts';
import type { Run } from '../run.ts';
import { canRefill } from './touch.ts';
import { commands } from './squadHud.ts';

export type Hands = 'keys' | 'pad' | 'touch';
/** A tip leaves after this many seconds, whatever the player does. */
const LASTS = 4;
/** When each was first said, by the run's own clock. */
const told = new Map<string, number>();
let clock = 0;

const tips = {
  burn: { keys: 'Hold left mouse   Burn', pad: 'Hold RT   Burn', touch: 'Hold FIRE   Burn' },
  tank: { keys: 'Change the tank early', pad: 'X   Change the tank early', touch: 'R   Change the tank early' },
  lob: { keys: 'Left mouse   Lob a grenade', pad: 'RT   Lob a grenade', touch: 'FIRE   Lob a grenade' },
  sight: { keys: 'Hold right mouse   Ladder sight', pad: 'Hold LT   Ladder sight', touch: 'AIM   Ladder sight' },
  fuse: {
    keys: 'Grenades bounce first',
    pad: 'D-pad →   Grenades bounce first',
    touch: 'FUSE   Grenades bounce first',
  },
  refill: {
    keys: 'Refill from the pack',
    pad: 'D-pad ↓   Refill from the pack',
    touch: 'FILL   Refill from the pack',
  },
} as const satisfies Record<string, Record<Hands, string>>;

function due(run: Run): keyof typeof tips | undefined {
  const { gun, ammo, heavy, action, blade, aim = 0 } = run;
  if (!isHeavy(gun) || !heavy || blade?.drawn || aim > 0.5 || (action !== 'idle' && action !== 'fire')) return;
  const left = ammo[gun] ?? 0;
  const share = left / guns[gun]!.mag;
  if (canRefill(run)) return action === 'idle' || gun === 'Flamethrower' ? 'refill' : undefined;
  if (heavy.spares !== (heavy.belt ?? 2)) return;
  if (gun === 'Flamethrower') return share > 0.97 ? 'burn' : share < 0.5 && left > 0 ? 'tank' : undefined;
  if (gun === 'Lobber')
    return left === 6 ? 'lob' : left === 4 ? 'sight' : left === 2 && !heavy.bounce ? 'fuse' : undefined;
  return;
}

export function heavyHint(run: Run, hands: Hands, prefs?: FieldControls): string | undefined {
  if (run.t < clock) told.clear();
  clock = run.t;
  const tip = due(run);
  if (!tip) return;
  const since = told.get(tip) ?? run.t;
  told.set(tip, since);
  if (run.t - since >= LASTS) return;
  // The same chord opens squad orders. A brief physical tap refills on release.
  const tap = tip === 'refill' && hands !== 'touch' && commands(run);
  const prefix = tap ? 'Tap ' : '';
  if (hands === 'keys' && (tip === 'fuse' || tip === 'tank' || tip === 'refill')) {
    const key = fieldKeys(prefs)[tip === 'tank' ? 'reload' : tip === 'refill' ? 'orders' : 'fuse'];
    return prefix + key + '   ' + tips[tip].keys;
  }
  return prefix + tips[tip][hands];
}
