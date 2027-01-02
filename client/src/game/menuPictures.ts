import { facing } from '../mission/crew/native.ts';
import { coatFor } from '../platform/unionWear.ts';
import { uniformCard } from './courtActors.ts';
// The pictures of the player's own that the menus show, painted by the crew on the game's thread: the character in the
// pause hangar, with the soldier they play where they play one, and the recruit's portrait as it is chosen.
import { Crew } from '../mission/scene/elsewhere.ts';
import { silhouette } from '../mission/crew/silhouette.ts';
import { fieldIdentity } from '../platform/uniformIdentity.ts';
import { inMission } from '../platform/missionAccess.ts';
import type { Platform } from '../platform/platform.ts';
import type { Shell } from './shell.ts';
import type { ShellOut } from './shellOut.ts';

export function menuPictures(
  platform: Pick<Platform, 'menus' | 'fault'>,
  playing: () => Shell,
): Pick<ShellOut, 'pauseActor' | 'portrait'> {
  let portraitAt = '';
  let actorRequest = 0;
  return {
    pauseActor: (profile) => {
      const shell = playing();
      // The menu can rotate faster than a bitmap transfer completes.
      const request = ++actorRequest;
      const send = (actor: OffscreenCanvas, soldier = false) =>
        createImageBitmap(actor).then(
          (picture) => {
            if (request !== actorRequest || shell.looting || (shell.route !== 'paused' && shell.route !== 'commanders'))
              picture.close();
            else platform.menus({ kind: 'pauseActor', picture, soldier });
          },
          (error: unknown) => platform.fault(error),
        );
      const coat = profile.alias === shell.profile?.alias ? coatFor() : undefined;
      const officer =
        profile.intro?.commander === false
          ? silhouette(Crew.body(Crew.commander))
          : coat
            ? uniformCard(profile.look, coat, facing)
            : Crew.body(profile.look);
      void send(officer);
      if (profile.intro && shell.run && inMission(shell.run.step, profile.practice, profile.drill)) {
        const { look, soldier } = fieldIdentity(profile);
        const sigil = soldier?.uniform?.sigil;
        void send(sigil ? uniformCard(look, sigil, facing) : Crew.body(look), true);
      }
    },
    portrait: ({ look }, t) => {
      // The crew paints a new portrait 16 times a second at most: one is sent each time it does.
      const drawn = JSON.stringify(look) + Math.floor(t * 16);
      if (drawn === portraitAt) return;
      portraitAt = drawn;
      createImageBitmap(Crew.portrait(look, t, false)).then(
        (picture) => platform.menus({ kind: 'portrait', picture }),
        (error: unknown) => platform.fault(error),
      );
    },
  };
}
