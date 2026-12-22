import { stageOf } from '../platform/introStage.ts';
import type { Profile } from '../mission/run.ts';
import type { Platform } from '../platform/platform.ts';
import type { Shell } from './shell.ts';

/** The crossing flies the resumed vessel. Commissioning, the court and the bridge fly the
 * active one. Never write a local pledge into the room's file or use a recruit's foundry. */
export function shipProfiles(
  { run, profile, localCrew }: Pick<Shell, 'run' | 'profile' | 'localCrew'>,
  platform: Pick<Platform, 'localPledge'>,
  slot: number,
): { profile: Profile | null; saved: Profile | null } {
  const saved = run?.saved ?? null;
  const screen = run && stageOf(run.step).screen;
  const resuming = screen === 'title' || screen === 'crossing';
  const ship = resuming ? saved : profile;
  const commander =
    localCrew && ship && !ship.practice && !ship.drill && ship.intro?.commander !== false ? ship.alias.trim() : '';
  const pledge = platform.localPledge(commander || null, slot);
  if (pledge && ship && !ship.pledge) {
    const fitted = { ...ship, pledge };
    return resuming ? { profile, saved: fitted } : { profile: fitted, saved };
  }
  return { profile, saved };
}
