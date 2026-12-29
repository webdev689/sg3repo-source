// What a mission did to the Starfarers who went, as the room that ran it has the accounts keep it beside what it paid
// (`server/rooms/missionPay.ts`). The crew's debrief reads it from there, once (`debrief.ts`).
import { validMissionPay } from '../missionPay.ts';
import { returnedPacks, type ReturnedPack } from './recovery.ts';
import { type Limb, limbs } from './medical.ts';
import { difficultyLevels } from './commanderCareer.ts';
import { crewLabel as label, crewRow as row } from './starfarer.ts';

/** How they got back: on their feet, carried aboard, or not at all. */
export type Extraction = 'standing' | 'carried' | 'left';

/** One of those who went, whoever's crew they are of. */
export interface Sent {
  readonly id: string;
  readonly call: string;
  readonly name: string;
  readonly status: Extraction;
  /** The health they went down with, all they lost there, healed since or not, and how often they were down. */
  readonly maxHp: number;
  readonly damage: number;
  readonly downs: number;
  readonly kills: number;
  /** Primary rounds fired on this pad. Missing only on settlements from before round tracking. */
  readonly shots?: number;
  /** Set only by account settlement when a concurrent room already trained this serial. */
  readonly creditedShots?: number;
  /** The second serial and its own shot count travel together, never on other commanders' pads. */
  readonly secondary?: string;
  readonly secondaryShots?: number;
  readonly creditedSecondaryShots?: number;
  /** The squadmates they raised or carried out. */
  readonly rescued: readonly string[];
  /** Whether they were the last one on their feet for a time. */
  readonly lastStand: boolean;
  /** What last hit them, where, and the limb where it was one. */
  readonly cause: string;
  readonly site: string;
  readonly limb?: Limb;
  /** The weapon they went with, by its id aboard: said of this crew's own alone, and of none before it was. */
  readonly gun?: string;
}

export interface Sortie {
  readonly id: string;
  /** When it ended, in milliseconds since 1970. */
  readonly at: number;
  readonly place: string;
  readonly objective: string;
  /** Whether the primary objective was done. */
  readonly primary: boolean;
  /** The Credits it paid this commander. */
  readonly credits: number;
  /** The difficulty it was flown at. Reports from before it was said have none. */
  readonly level?: number;
  /** The difficulty it was flown at, where this commander brought the weapon hidden there out with them. */
  readonly weapon?: number;
  /** The room's manifests. Only old reports name a difficulty in place of a gun. */
  readonly cargo?: readonly ReturnedPack[];
  readonly team: readonly Sent[];
}

/** The firing bonus is separate from the XP earned from mission Credits. */
export const firingBonus = (shots: number) => Math.min(shots, 100);

const whole = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 0xffffffff;
const amount = (value: unknown): value is number =>
  typeof value === 'number' && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
const word = (value: unknown) => (label(value) ? value.trim() : '');
const gunSerial = (value: unknown): value is string => label(value) && /^g[a-z0-9]+$/.test(value);

function sentOf(raw: unknown): Sent | null {
  if (!row(raw)) return null;
  const { id, call, name, status, maxHp, damage, downs, kills, rescued, lastStand, cause, site } = raw;
  const how = (['standing', 'carried', 'left'] as const).find((each) => each === status);
  if (!how || !label(id) || !label(call) || !label(name) || !amount(maxHp) || !maxHp) return null;
  if (!amount(damage) || !whole(downs) || !whole(kills) || !Array.isArray(rescued)) return null;
  const limb = limbs.find((each) => each === raw['limb']);
  const { gun, shots, secondary, secondaryShots } = raw;
  // A foreign pad's serial can match a local one. It must never enter the account's firing history.
  if (shots !== undefined) {
    if (!whole(shots) || (shots > 0 && gun === undefined)) return null;
    if (gun !== undefined && (!gunSerial(gun) || id.startsWith('other-'))) return null;
  }
  if (secondary !== undefined || secondaryShots !== undefined) {
    if (!gunSerial(secondary) || !whole(secondaryShots) || shots === undefined || gun === undefined) return null;
  }
  return {
    ...{ id, call, name, status: how, maxHp, damage, downs, kills, lastStand: lastStand === true },
    ...{ rescued: [...new Set(rescued.filter(label))], cause: word(cause), site: word(site), ...(limb && { limb }) },
    ...(shots !== undefined && { shots }),
    ...(label(gun) && { gun }),
    ...(label(secondary) && whole(secondaryShots) && { secondary, secondaryShots }),
  };
}

/** The mission `raw` says, or null where it says none. */
export function sortieOf(raw: unknown): Sortie | null {
  if (!row(raw) || !Array.isArray(raw['team'])) return null;
  const { id, at, place, objective, primary, credits } = raw;
  const team = raw['team'].map(sentOf);
  const ids = new Set(team.map((sent) => sent?.id));
  if (!team.length || team.length > 4 || ids.size !== team.length) return null;
  if (!label(id) || !amount(at) || !label(place) || !label(objective) || typeof primary !== 'boolean') return null;
  if (!validMissionPay('credits', credits)) return null;
  const { weapon, level } = raw;
  const cargo =
    raw['cargo'] === undefined
      ? undefined
      : returnedPacks(
          raw['cargo'],
          team.filter((each) => each !== null),
        );
  if (cargo === null || (cargo && weapon !== undefined)) return null;
  const known = (one: unknown): one is number => whole(one) && one < difficultyLevels.length;
  const flown = { ...(known(weapon) && { weapon }), ...(known(level) && { level }) };
  const serials = team.flatMap((one) => [one?.gun, one?.secondary].filter(label));
  if (new Set(serials).size !== serials.length) return null;
  const sent = team.flatMap((each) =>
    each ? [{ ...each, rescued: each.rescued.filter((other) => other !== each.id && ids.has(other)) }] : [],
  );
  // A malformed modern receipt must not take the legacy path that levels a weapon automatically.
  const tracked = cargo !== undefined || sent.some((one) => one.shots !== undefined);
  if (sent.length !== team.length || (tracked && sent.some((one) => one.shots === undefined))) return null;
  return { id, at, place, objective, primary, credits, ...flown, ...(cargo && { cargo }), team: sent };
}
