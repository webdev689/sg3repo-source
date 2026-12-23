import type { EnvoyMenu } from '../platform/envoys.ts';
import type { MissionFile } from '../rules/mission.ts';

/** What a resident of the city tells the commander of `profile`, and what of the commander's own it shows. */
export function envoyMenu(
  said: Pick<EnvoyMenu, 'index' | 'name' | 'lines' | 'localCrew' | 'steady' | 'largeCaptions'>,
  market: EnvoyMenu['market'],
  profile: MissionFile,
): EnvoyMenu {
  const { largeCaptions, ...rest } = said;
  return {
    ...rest,
    commander: profile.alias,
    ...(market && { market }),
    ...(said.localCrew &&
      !market &&
      profile.cleared &&
      profile.intro?.commander && {
        survivor: {
          seed: profile.intro.seed,
          points: profile.soldierServicePoints ?? 0,
          kills: profile.intro.kills ?? 0,
        },
      }),
    ...(largeCaptions && { largeCaptions }),
  };
}
