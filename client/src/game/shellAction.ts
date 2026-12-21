// A single key, button or touch press after the controls have resolved the input device.
import { bladeAvailable, canDraw } from '../mission/scene/gear.ts';
import { rescueStep } from '../mission/scene/rescueGuide.ts';
import type { OrbitDialogue } from '../mission/dialogue.ts';
import { withVolume } from '../platform/preferences.ts';
import type { WristKey } from '../mission/wrist.ts';
import { fragSteps, reels } from '../mission/scene/shared.ts';
import { inMission } from '../platform/missionAccess.ts';
import type { MissionCommand } from '../rules/mission.ts';
import type { Shell, ShellOut } from './shell.ts';

/** The keys' commands in play (`action`'s table). */
const KEYED: Readonly<Record<string, MissionCommand>> = {
  e: 'use',
  ' ': 'jump',
  c: 'crouch',
  g: 'frag',
  r: 'reload',
  '1': 'primary',
  '2': 'secondary',
  tab: 'switch',
  x: 'switch',
};

/** `action(key)`: what a key, a button or a touch control does. */
export function shellAction(shell: Shell, out: ShellOut, dialogue: OrbitDialogue, key: string): void {
  const run = shell.run;
  if (!shell.initialized || !run) return;
  if (key === 'i' && !inMission(run.step, run.profile.practice, run.profile.drill)) return;
  if (key === 'i' && !shell.route && shell.playable()) return shell.togglePause();
  if (key !== 'u' && !shell.route && shell.playable() && run.step !== 'orbit') {
    if (key === 'p') return shell.togglePause();
    if (key === 'm') return shell.wristKey(key);
    if (shell.wrist.active) {
      const keys: Readonly<Record<string, WristKey>> = {
        escape: 'escape',
        arrowup: 'up',
        arrowdown: 'down',
        enter: 'enter',
        e: 'enter',
        ' ': 'enter',
      };
      const unitKey = keys[key];
      if (unitKey) shell.wristKey(unitKey);
      return;
    }
    if (key === 'q') return shell.beginOrbitals('key');
    if (shell.quick.active) {
      if (key === 'escape') return shell.quick.reset();
      if (/^[0-9]$/.test(key)) return shell.quick.shortcut(run, Number(key) - 1);
      if (key !== ' ' && key !== 'c') return;
    }
    // A closed or out-of-range tab must not turn a held chord into a weapon switch.
    if (shell.pressed.has('q') && (key === '1' || key === '2')) return;
    if (key === 'f') {
      if (fragSteps.includes(run.step) && run.profile.haul?.field.medkit.some((count) => count > 0))
        shell.togglePause('utility');
      return;
    }
  }
  if ((key === 'm' && run.step === 'title') || key === 'u') {
    shell.prefs = withVolume(shell.prefs);
    shell.sound();
    return;
  }
  if (shell.route) {
    if ((key === 'escape' || key === 'p' || key === 'i') && shell.route === 'paused') shell.togglePause();
    return;
  }
  if (run.step === 'title' && key === 'v') return shell.practice(false);
  if (run.step === 'title' && key === 'b') return shell.practice(true);
  if (run.step === 'title' && (key === 'enter' || key === ' ' || key === 'start')) return shell.begin();
  if (key === 'escape' || key === 'p') return shell.togglePause();
  if (reels[run.step] && ['enter', ' ', 'start'].includes(key)) {
    shell.pressed.delete(' ');
    return shell.act('skip');
  }
  if (!shell.playable()) return;
  if (key === 'v' && rescueStep(run) !== 'blast') {
    shell.thirdPerson = !shell.thirdPerson;
    return out.menus({ kind: 'announce', text: shell.thirdPerson ? 'Third-person view.' : 'First-person view.' });
  }
  const profile = shell.profile;
  if (profile?.drill && key === 'h' && run.step !== 'inbound' && run.action !== 'frag') {
    const steel = !profile.steel;
    shell.act('steel');
    out.arms(steel ? 'Bionic' : profile.look.skin);
    out.menus({ kind: 'announce', text: steel ? 'Bionic hand.' : 'Human hand.' });
    return;
  }
  if (key === 'e' && run.step === 'orbit' && profile?.cleared && !profile.practice && out.land) return out.land();
  if (key === 'e' && dialogue.replay(run)) return;
  if (key === 'b' || key === 'z' || key === 'heavy' || key === 'l' || key === 'n') {
    if (!bladeAvailable(run)) return;
    if (key === 'b') return shell.act('quick');
    if (key === 'z') {
      if (run.blade?.drawn || canDraw(run.profile, run.support)) shell.act('blade');
      return;
    }
    if (run.blade?.drawn) shell.act(key === 'l' ? 'lunge' : key === 'n' ? 'plunge' : 'heavy');
    return;
  }
  const command = KEYED[key];
  if (run.blade?.drawn && command !== 'use' && command !== 'jump' && command !== 'crouch') return;
  if (command) shell.act(command);
}
