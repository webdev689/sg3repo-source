// The reload of a fitted gun, told with how fast it goes, so that its sounds end as it does. The rules name it as it
// begins. What quickens it, by the gun's parts, by whose hands it is in or by a perk, shows on its own clock a tick on.
import { TICK_HZ } from '../../../generated/messages/ts/rules.ts';
import { weaponStats } from '../../../shared/armory.ts';
import type { Spot } from '../platform/messages.ts';
import type { MissionEvent, MissionState } from '../rules/mission.ts';

export type ReloadRun = Pick<MissionState, 't' | 'action' | 'act' | 'armory' | 'squad'>;
interface Sound {
  readonly voice: string;
  readonly pan: number;
  /** Where another commander reloads. */
  readonly at?: Spot;
}
/** One begun and not told yet: whose it is, by their pad, or null for the player's own, and its clock as last seen. */
interface Begun {
  readonly sound: Sound;
  readonly slot: number | null;
  t: number;
  act: number;
}

/** Whether the rules' sound `name` is a fitted gun's reload, which no other path plays. */
export const isReload = (name: string): boolean => /^reload[A-Z][a-z]+[01]$/.test(name);

const hands = (run: ReloadRun, slot: number | null) =>
  slot === null ? run : run.squad?.mates.find((mate) => mate.slot === slot);

/** Whose reload is heard at a place: the nearest who reloads. */
function slotAt(run: ReloadRun, [x, z]: Spot): number | undefined {
  const reloading = run.squad?.mates.filter(({ action }) => action === 'reload') ?? [];
  const far = reloading.map(({ p }) => Math.hypot(p.x - x, p.z - z));
  return reloading[far.indexOf(Math.min(...far))]?.slot;
}

export class ReloadTrack {
  private begun: Begun[] = [];

  /** Tells each reload once, at `rate` times the speed its sounds were made for. */
  follow(run: ReloadRun, events: readonly MissionEvent[], tell: (sound: Sound & { rate: number }) => void): void {
    this.begun = this.begun.filter((one) => {
      const { action, act, armory } = hands(run, one.slot) ?? {};
      if (action !== 'reload' || act === undefined || !armory) return false;
      const [ticks, speed] = [(run.t - one.t) * TICK_HZ, (act - one.act) * TICK_HZ];
      [one.t, one.act] = [run.t, act];
      // A pause holds the clock, and a mission catching up with its room jumps: neither says how fast the reload goes.
      if (Math.abs(ticks - 1) > 0.5 || speed <= 0) return true;
      tell({ ...one.sound, rate: (speed * weaponStats(armory.variant).reload) / armory.reload });
      return false;
    });
    for (const event of events) {
      if (event.kind !== 'fx' || !isReload(event.name)) continue;
      const { name: voice, pan, at } = event;
      const slot = at ? slotAt(run, at) : null;
      const act = slot === undefined ? undefined : hands(run, slot)?.act;
      if (slot === undefined || act === undefined) continue;
      this.begun.push({ sound: { voice, pan, ...(at && { at }) }, slot, t: run.t, act });
    }
  }
}
