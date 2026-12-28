// The guns in play, whose sounds the page readies before the first is heard: one that comes late is not heard at all,
// and all of them together are too many to fetch for everyone.
import { gunSounds, type ArmoryChoice } from '../../../shared/armory.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import { pieceOf } from '../platform/ordnance.ts';
import { ofGun, SOUNDS } from '../platform/soundSheet.ts';
import type { MissionState } from '../rules/mission.ts';

type Held = { readonly armory?: ArmoryChoice; readonly gun?: MissionState['gun'] };
export type ArmedRun = Held & {
  readonly ammo?: MissionState['ammo'];
  readonly brought?: readonly { readonly slot: number }[];
  readonly squad?: { readonly mates: readonly Held[] } | undefined;
};

const own = (...starts: readonly string[]) =>
  Object.keys(SOUNDS).filter(
    (name) => starts.some((start) => name.startsWith(start)) && ofGun(SOUNDS[name]!.recording!),
  );
/** What each ordnance weapon sounds like, by its name as a gun and as a piece called down. */
const ORDNANCE: Readonly<Record<string, readonly string[]>> = {
  gatling: own('gatling', 'reloadGatling'),
  flamethrower: own('flame.'),
  lobber: own('lobber.'),
};

export class GunTrack {
  private readonly told = new Set<string>();

  /** Tells the page the sounds of each gun come into play since the last run: the player's own and the squad's, and the
   *  ordnance weapons they hold or can call. */
  follow(run: ArmedRun, send: (command: ScoreCommand) => void): void {
    const held = [run, ...(run.squad?.mates ?? [])];
    const heavy = [
      ...held.map(({ gun }) => gun?.toLowerCase()),
      ...Object.keys(run.ammo ?? {}).map((gun) => gun.toLowerCase()),
      ...(run.brought ?? []).map(({ slot }) => pieceOf(slot)?.id),
    ];
    const names = [
      ...held.flatMap(({ armory }) => (armory ? Object.values(gunSounds(armory)) : [])),
      ...heavy.flatMap((name) => ORDNANCE[name ?? ''] ?? []),
    ].filter((name) => !this.told.has(name));
    if (!names.length) return;
    for (const name of names) this.told.add(name);
    send({ kind: 'guns', names: [...new Set(names)] });
  }
}
