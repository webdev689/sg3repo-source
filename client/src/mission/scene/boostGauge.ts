// The pack uses its own movement clock. Calling down a second payload never resets it.
import { TICK_HZ } from '../../../../generated/messages/ts/rules.ts';
import { fieldLayout, fieldRail, gearRow, staminaIcon } from '../arms/hud.ts';
import { C, type Painter } from '../arms/painter.ts';
import { aboveWeapons, fieldBuffs } from '../arms/weaponBuffs.ts';
import type { Run } from '../run.ts';
import { boostIcon, boostTint } from '../../platform/ordnance.ts';
import type { Edges } from './screen.ts';

type Pack = Pick<Run, 'p' | 'action'>;

// Ground takeoff spends 10 before what a boost needs to fire. A fall skips that cost.
// Only the airborne state changes the jump binding's prompt to BOOST.
export function boostState({ p, action }: Pack) {
  const m = p.motion;
  if (!m) return;
  if (m.charge < 1) return 'charging';
  if (
    action === 'throw' ||
    action === 'frag' ||
    m.kind === 'boost' ||
    m.kind === 'climb' ||
    m.kind === 'mantle' ||
    m.ledge > 0
  )
    return 'wait';
  const air = m.kind === 'jump' || m.kind === 'fall';
  const takes = m.takes ?? 14;
  if (p.tired || p.stam < (air ? takes : takes + 10)) return 'low';
  return air ? 'armed' : 'ready';
}

// The room publishes 1 - remaining / all of them. Recover the whole tick before rounding
// up to a tenth, so the very last tick still shows 0.1S.
export function boostTime(charge: number, all = 180) {
  const ticks = Math.round((1 - charge) * all);
  return (Math.ceil((ticks * 10) / TICK_HZ) / 10).toFixed(1) + 'S';
}

export function drawBoostGauge(
  pen: Painter,
  run: Pack & Pick<Run, 'dead' | 'weaponEffects' | 'gun'>,
  edge: Edges,
  touch: boolean,
  secondary: boolean,
) {
  const m = run.p.motion;
  if (!m || run.dead || run.p.hp <= 0) return;
  const { box, bevel, text } = pen;
  const state = boostState(run);
  const armed = state === 'armed';
  const low = state === 'low';
  const charging = state === 'charging';
  const light = low ? C.gold : state === 'wait' ? C.blue : boostTint;
  const label = charging ? boostTime(m.charge, m.recharge) : low ? 'LOW' : state === 'wait' ? 'WAIT' : 'READY';

  // Keep the status plate inside the weapon column. With touch and an active
  // effect, tuck the rail below the label so the stick stays clear on the left.
  const layout = fieldLayout(edge);
  const buffs = fieldBuffs(run, touch);
  const compact = touch && !!buffs;
  const bottom = aboveWeapons(edge, secondary, !!buffs);
  const height = compact ? 27 : 21;
  const width = compact ? 106 : layout.hub;
  const x = compact ? layout.end + gearRow.gap + gearRow.width - width : layout.x;
  const y = bottom - height;
  const right = x + width;
  const ty = y + (compact ? 5 : 7);

  bevel(x, y, width, height, 5, C.ink, C.glass, true);
  box(x + 6, y + 1, 15, 1, light);
  bevel(x + 3, y + 3, 21, height - 6, 3, C.steel, '#142435');
  const iconY = y + (compact ? 6 : 3);
  boostIcon(pen, x + 6, iconY, charging && m.kind !== 'boost' ? C.lip : light);
  if (m.kind === 'boost') {
    for (const nozzle of [x + 7, x + 18]) {
      box(nozzle, iconY + 9, 3, 4, boostTint);
      box(nozzle + 1, iconY + 9, 1, 5, C.ice);
    }
  }
  text('BOOST', x + 28, ty, C.ice);
  const left = x + (compact ? 28 : 62);
  const length = compact ? 70 : 58;
  const fill = charging ? Math.min(m.charge, 1 - 1 / length) : 1;
  fieldRail(
    pen,
    left,
    y + (compact ? 16 : 6),
    length,
    compact ? 6 : 9,
    fill,
    charging ? '#508ab1' : light,
    charging ? boostTint : C.ice,
    low ? C.amber : '#34618d',
  );

  // Once the second jump is available the badge lights up with the input hint.
  bevel(right - 40, ty - 3, 36, 13, 3, armed ? C.ice : C.steel, armed ? boostTint : low ? '#392c20' : '#101e2e');
  if (low) pen.mask(right - 36, ty - 1, staminaIcon, C.gold);
  text(label, right - (low ? 17 : 22), ty, armed ? C.ink : charging ? C.ice : light, 1, 0.5);
}
