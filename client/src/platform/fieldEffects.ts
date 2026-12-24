// The buffs of the gun in the player's hands in the field, read of the rules' own state on the tick it is of
// (`crates/mission/src/armory/perks.rs`). `armoryReadout.ts` words them.
import type { ArmoryState } from '../../../shared/armory.ts';
import { weaponEffects, type EffectRules } from './armoryReadout.ts';
import type { WeaponEffectSnapshot } from './weaponEffects.ts';

/** What each perk does, as the rules have it. The words of `shared/crew/marketWeapon.ts` hold both to the same. */
export const effectRules: EffectRules = {
  wellMs: 2000,
  wellDamage: 12,
  wellTickMs: 200,
  cooldownMs: 15000,
  chainMs: 4000,
  chainKills: 3,
  coldMs: 4000,
  coldDamage: 0.04,
  momentumMs: 3000,
  momentumSpread: 0.2,
  momentumRecoil: 0.25,
  medicSpeed: 0.25,
  medicMs: 6000,
  resonanceRecovery: 0.2,
  resonanceDuration: (rpm) => Math.max(1400, 96000 / rpm),
  pressureSpread: 0.45,
  pressureRecoil: 0.35,
  pressureDuration: (rpm) => Math.max(760, 87000 / rpm),
  deadeyeSpread: 0.08,
  deadeyeMax: 4,
  withdrawalHeat: 0.75,
  withdrawalDamage: 0.15,
  desperationHp: 35,
  desperationSpeed: 0.25,
  reserveAmmo: 0.2,
  reserveDamage: 0.1,
  entrenchedRecoil: 0.35,
  executionerHp: 0.3,
  executionerDamage: 0.15,
  pierceDamage: 0.45,
  scavengerAmmo: 0.25,
};

interface Foe {
  readonly id: number;
  readonly kind: string;
  readonly hp: number;
  readonly full?: number;
  readonly x: number;
  readonly z: number;
  readonly t: number;
}

interface Field {
  readonly t: number;
  readonly dead: boolean | number;
  readonly gun: string | null;
  readonly armory?: ArmoryState;
  readonly blade?: unknown;
  readonly well?: { readonly born: number };
  readonly p: {
    readonly x: number;
    readonly z: number;
    readonly yaw: number;
    readonly hp: number;
    readonly motion?: { readonly low: boolean };
  };
  readonly host: readonly Foe[];
}

/** Half the width of a body a round could meet, metres. */
const girth = 0.55;

/** The living on the line the gun points along, nearest first. */
function sighted({ p, host }: Field) {
  const [sin, cos] = [Math.sin(p.yaw), Math.cos(p.yaw)];
  return host
    .filter((foe) => foe.hp > 0 && foe.t >= 0)
    .map((foe) => {
      const [east, south] = [foe.x - p.x, foe.z - p.z];
      return { foe, distance: east * sin - south * cos, off: Math.abs(east * cos + south * sin) };
    })
    .filter(({ foe, distance, off }) => distance > 0 && off < (foe.kind === 'bulwark' ? 2 : 1) * girth)
    .sort((a, b) => a.distance - b.distance)
    .map(({ foe, distance }) => ({
      id: foe.id,
      kind: foe.kind === 'bulwark' ? 'boss' : foe.kind,
      hp: foe.hp,
      max: foe.full ?? foe.hp,
      distance,
      death: null,
    }));
}

/** The buffs of the fitted gun while it is in hand; none for any other. */
export function fieldEffects(run: Field): WeaponEffectSnapshot | undefined {
  const { armory } = run;
  if (!armory || run.gun !== armory.foundry) return;
  const { edge, perks = [] } = armory;
  const now = run.t * 1000;
  const foes = sighted(run);
  const ago = (seconds: number) => now - seconds * 1000;
  const effects = weaponEffects(
    {
      f: armory.foundry,
      crimson: armory.foundry === 'Crimson',
      blade: !!run.blade,
      end: '',
      health: run.dead ? 0 : run.p.hp,
      time: now,
      killed: edge?.killed === undefined ? -Infinity : ago(edge.killed),
      has: (name) => perks.includes(name),
      hole: run.well ? { start: run.well.born * 1000 } : null,
      readyHole: now + (edge?.ready ?? 0) * 1000,
      chain: (edge?.chain ?? []).map(ago),
      stacks: edge?.stacks ?? 0,
      medUntil: now + (edge?.medic ?? 0) * 1000,
      top: foes[0],
      res: armory.resonance ?? 0,
      resUntil: (armory.until ?? 0) * 1000,
      resId: armory.target ?? null,
      precise: edge?.precise ?? 0,
      v: armory,
      pressure: armory.pressure,
      frac: armory.heat,
      rate: armory.rpm * (edge?.rate ?? 1),
      ammo: armory.reserve + (armory.foundry === 'Crimson' ? 0 : armory.rounds),
      crouch: !!run.p.motion?.low,
      formation: 'Line',
      foes,
    },
    effectRules,
  );
  return { weapon: armory.foundry, effects };
}
