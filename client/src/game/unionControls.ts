import { inspectionPicture } from './inspectionPicture.ts';
import { debriefed } from '../platform/missionAccess.ts';
import { coatFor } from '../platform/unionWear.ts';
import { rig } from '../mission/crew/atlas.ts';
import { uniformCard } from './courtActors.ts';
import type { AccountLink } from '../net/accounts.ts';
import { unionLink } from '../net/unionLink.ts';
import type { Platform } from '../platform/platform.ts';
import type { CrewDesk } from './crewDesk.ts';
import type { Shell } from './shell.ts';
import { unionPortrait } from './unionPortrait.ts';
import { commandDeck } from './vesselAccess.ts';

export function unionControls(
  accounts: AccountLink | null,
  platform: Platform,
  crew: CrewDesk | null,
  device: GPUDevice,
  format: GPUTextureFormat,
) {
  let current: Shell | undefined;
  let pausedCoat: string | undefined;
  let reported = false;
  unionLink.portrait = unionPortrait;
  unionLink.uniform = (sigil) => {
    const profile = current?.profile;
    if (!rig || !profile || profile.intro?.commander === false) return;
    const actor = uniformCard(profile.look, sigil, 0, true);
    return actor.getContext('2d')!.getImageData(0, 0, actor.width, actor.height);
  };
  unionLink.connect(
    accounts,
    (said) => platform.menus(said),
    (slot) => crew?.ask(slot),
  );
  return {
    get active() {
      return unionLink.active;
    },
    read(shell: Shell, now: number, visiting: boolean) {
      current = shell;
      const input = platform.takeInput();
      const events = unionLink.active ? input.filter((event) => event.kind === 'blur' || event.kind === 'lock') : input;
      const docked = !visiting && !!commandDeck(shell.run);
      const returned = !!shell.run && debriefed(shell.run);
      if (returned && !reported) unionLink.returned();
      reported = returned;
      const choices = platform.takeChoices().filter((choice) => {
        if (choice.kind !== 'inspection') return true;
        platform.menus(inspectionPicture(device, format, choice));
        return false;
      });
      const requests = unionLink.take(choices, shell.commanders.crewSlot, now, docked);
      // The hall can sit on top of an existing pause menu. Update only its
      // bitmap on a completed equip, preserving the open tab and draft edits.
      if (shell.route !== 'paused') pausedCoat = undefined;
      else if (!unionLink.active) {
        const coat = JSON.stringify(coatFor() ?? null);
        if (pausedCoat !== undefined && pausedCoat !== coat && shell.profile) shell.out.pauseActor(shell.profile);
        pausedCoat = coat;
      }
      return { events, requests };
    },
  };
}
