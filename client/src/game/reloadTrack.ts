// The reload of a fitted gun or the Gatling, told with how fast it goes, so that its sounds end as it does. The rules
// name it as it begins. What quickens it, by the gun's parts, by whose hands it is in or by a perk, shows on its own
// clock a tick on.
import { TICK_HZ } from '../../../generated/messages/ts/rules.ts';
import { weaponStats, type ArmoryChoice } from '../../../shared/armory.ts';
import { guns } from '../mission/arms/guns.ts';
import { mateNear } from '../mission/squad.ts';
import type { Spot } from '../platform/messages.ts';
import type { MissionEvent, MissionState } from '../rules/mission.ts';

export type ReloadRun = Pick<MissionState, 't' | 'action' | 'act' | 'armory' | 'gun' | 'squad'>;
interface Sound {
  readonly voice: string;
  readonly pan: number;
  /** Where another commander reloads. */
  readonly at?: Spot;
}
/** One begun: whose it is, by their pad, or null for the player's own, its clock as last seen, how much of it was left
 *  then, and whether it was told, after which only the player's own is watched to its end. */
interface Begun {
  readonly sound: Sound;
  readonly slot: number | null;
  t: number;
  act: number;
  left: number;
  told: boolean;
}
/** The ticks a reload may be gone from a shared mission's page and be the same one: the room takes it back for a moment
 *  and gives it again, and the page names it once (`ALIKE` in `crates/company/src/page.rs`). */
const AGAIN = 12;

/** Whether the rules' sound `name` is a fitted gun's reload or the Gatling's, which no other path plays. */
export const isReload = (name: string): boolean => /^reload(?:[A-Z][a-z]+(?:[01]|High|Burst)|Gatling)$/.test(name);

const hands = (run: ReloadRun, slot: number | null) =>
  slot === null ? run : run.squad?.mates.find((mate) => mate.slot === slot);

type Loading = Pick<ReloadRun, 'gun'> & { readonly armory?: ArmoryChoice & { readonly reload: number } };
/** The seconds the reload in hand takes, and the seconds its sounds were made for. */
function lengths({ gun, armory }: Loading): readonly [number, number] | undefined {
  if (gun === 'Gatling') return [guns.Gatling!.reload, guns.Gatling!.reload];
  return armory && [armory.reload, weaponStats(armory.variant, armory.archetype).reload];
}

export class ReloadTrack {
  private begun: Begun[] = [];

  /** Tells each reload once, at `rate` times the speed its sounds were made for. It `cut`s the player's own short where
   *  they break it off, as a climb, a throw or a fall does. */
  follow(
    run: ReloadRun,
    events: readonly MissionEvent[],
    tell: (sound: Sound & { rate: number }) => void,
    cut: () => void,
  ): void {
    this.begun = this.begun.filter((one) => {
      const holds = hands(run, one.slot);
      const { action, act } = holds ?? {};
      const takes = holds && lengths(holds);
      const ticks = (run.t - one.t) * TICK_HZ;
      if (action !== 'reload' || act === undefined || !takes) {
        // A visible handoff to the wrist or beacon is conclusive on this tick,
        // unlike a brief gap while the room corrects a predicted reload.
        const handedOff = action === 'orbitals' || action === 'throw';
        if (!handedOff && Math.abs(ticks) <= AGAIN) return true;
        if (one.told && one.left > 3 / TICK_HZ) cut();
        return false;
      }
      const speed = (act - one.act) * TICK_HZ;
      const [whole, made] = takes;
      [one.t, one.act, one.left] = [run.t, act, whole - act];
      // A pause holds the clock, and a mission catching up with its room jumps: neither says how fast the reload goes.
      if (one.told || Math.abs(ticks - 1) > 0.5 || speed <= 0) return true;
      tell({ ...one.sound, rate: (speed * made) / whole });
      one.told = true;
      return one.slot === null;
    });
    for (const event of events) {
      if (event.kind !== 'fx' || !isReload(event.name)) continue;
      const { name: voice, pan, at } = event;
      const slot = at ? mateNear(run, at, ({ action }) => action === 'reload')?.slot : null;
      const hand = slot === undefined ? undefined : hands(run, slot);
      if (hand?.action === 'orbitals' || hand?.action === 'throw') continue;
      const act = hand?.act;
      if (slot === undefined || act === undefined) continue;
      this.begun.push({ sound: { voice, pan, ...(at && { at }) }, slot, t: run.t, act, left: 0, told: false });
    }
  }
}
