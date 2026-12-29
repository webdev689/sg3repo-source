// Edges of the field report. The mission's JobTrack already excludes reconnects,
// pauses, rewinds and catch-up. Every world sound opens its existing spatial ear.
import type { ConquestState } from '../rules/operation.ts';

export type Says = (
  voice: string,
  place?: { readonly x: number; readonly z: number },
  gain?: number,
  rate?: number,
) => void;
const tuning = { Crimson: 0.93, Jovian: 1.1, Saturnian: 1.03, Dorset: 0.86 } as const;
const rifle = {
  Crimson: 'crimsonShot',
  Jovian: 'jovianShot',
  Saturnian: 'saturnianShot',
  Dorset: 'dorsetShot',
} as const;
export function battleSounds(now: ConquestState, last: ConquestState, says: Says) {
  const field = now.theater,
    was = last.theater;
  if (now.won !== null || now.outcome) return;
  if (field && was) {
    const { event, serial, phase } = field;
    const counter = field.counter && !was.counter;
    if (event && serial !== was.serial) {
      // Tune the radio to the local army. The message itself lives on the HUD.
      says('comm', undefined, 0.78, tuning[now.ours]);
      if (event === 1 || event === 3) says('exit.siren', field, 0.53);
      if (event === 4) says('tankWake', field, 0.75);
      if (event === 5) says('machine.stop', undefined, 0.48, 0.77);
      if (event === 6) says('foe.huskCall', field, 0.84);
      if (event === 7) says('dropCall', field, 0.7);
    } else if (was.event === 5 && !event) {
      says('machine.start', undefined, 0.53);
    } else if (event !== 5 && (counter || phase > was.phase || field.damaged !== was.damaged)) {
      says('comm', undefined, 0.56, tuning[now.ours]);
    }
    // A distant exchange is audible once per side and tick, even where several
    // sections open fire in concert. Prefer the section's own issue rifle.
    for (const side of ['ours', 'theirs'] as const) {
      const shot = field.groups.find((group) => group.side === side && group.fired > last.t && group.fired <= now.t);
      if (shot) says(rifle[now[side]], shot, 0.52);
    }
  }
  for (const asset of now.combined?.assets ?? []) {
    if (asset.action !== 4) continue;
    const prior = last.combined?.assets.find(
      (one) => one.id === asset.id && one.kind === asset.kind && one.side === asset.side,
    );
    if (prior?.action === 4) continue;
    if (asset.kind === 'repair') says('repair', asset, 0.66);
    if (asset.kind === 'convoy' || asset.kind === 'transport') says('hatch', asset, 0.69);
  }
}
