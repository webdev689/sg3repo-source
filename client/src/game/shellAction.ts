// A single key, button or touch press after the controls have resolved the input device.
import { bladeAvailable } from '../mission/scene/gear.ts';
import type { OrbitDialogue } from '../mission/dialogue.ts';
import { withVolume } from '../platform/preferences.ts';
import type { WristKey } from '../mission/wrist.ts';
import { patchable, utilityStock } from '../platform/fieldSoldier.ts';
import { mountOf } from '../mission/mount.ts';
import { pilotsMastiff, seatIn, seatOf } from './seatControls.ts';
import { stageOf } from '../platform/introStage.ts';
import { inMission, pauseContext } from '../platform/missionAccess.ts';
import type { MissionCommand } from '../rules/input.ts';
import type { Shell } from './shell.ts';
import type { ShellOut } from './shellOut.ts';
import { openOrders, pick } from './squadCall.ts';
import { successors } from '../mission/scene/squadHud.ts';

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
  v: 'fuse',
};

/** `action(key)`: what a key, a button or a touch control does. */
export function shellAction(shell: Shell, out: ShellOut, dialogue: OrbitDialogue, key: string): void {
  const run = shell.run;
  if (!shell.initialized || !run) return;
  if (key === 'i' && pauseContext(run, run.profile) !== 'deployment') return;
  if (key === 'i' && !shell.route && shell.playable()) return shell.togglePause();
  const stage = stageOf(run.step),
    mounted = !!mountOf(run);
  const field = key !== 'u' && !shell.route && shell.playable() && stage.screen !== 'hub';
  if (field) {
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
  }
  if (field && !mounted) {
    if (key === 'q') return shell.beginOrbitals('key');
    if (shell.quick.active) {
      if (key === 'escape') return shell.quick.reset();
      if (/^[0-9]$/.test(key)) return shell.quick.shortcut(run, Number(key) - 1, key);
      if (key !== ' ' && key !== 'c') return;
    }
    if (key === 't') return openOrders(shell, 'key');
    if (/^[0-9]$/.test(key) && (shell.orders.active || successors(run.squad).length))
      return pick(shell, Number(key) - 1);
    // A closed or out-of-range tab must not turn a held chord into a weapon switch.
    if (shell.pressed.has('q') && (key === '1' || key === '2')) return;
    if (key === 'f') {
      if (run.utility?.item.kind === 'repairTool') return shell.act('utility');
      if (!stage.frags || !utilityStock(run, run.profile)) return;
      // A box checks ammunition in the room. A drone can launch before the first wound.
      if (run.utility && run.utility.item.kind !== 'medkit') {
        if (inMission(run.step, run.profile.practice, run.profile.drill)) shell.act('utility');
        return;
      }
      // The slot raises a Medpatch, which the room picks; at full health a deployment opens its inspection instead.
      if (patchable(run) && inMission(run.step, run.profile.practice, run.profile.drill)) return shell.act('utility');
      shell.togglePause('utility');
      return;
    }
  }
  if ((key === 'm' && stage.screen === 'title') || key === 'u') {
    shell.prefs = withVolume(shell.prefs);
    shell.sound();
    return;
  }
  if (shell.route) {
    if ((key === 'escape' || key === 'p' || key === 'i') && shell.route === 'paused') shell.togglePause();
    return;
  }
  if (stage.screen === 'title' && (key === 'enter' || key === ' ' || key === 'start')) return shell.begin();
  if (key === 'escape' || key === 'p') return shell.togglePause();
  if (stage.film && ['enter', ' ', 'start'].includes(key)) {
    shell.pressed.delete(' ');
    return shell.act('skip');
  }
  if (!shell.playable()) return;
  // A finger's button names the seat it takes, and its G takes one before it throws anything.
  if (key === 'seatGun' || key === 'seatLeft' || key === 'seatRight') return shell.act(key);
  const seat = key === 'g' && seatOf(shell, key);
  if (seat) return shell.act(seat);
  if (key === 'r' && seatIn(run)) return shell.act('reload');
  if (key === ' ' && pilotsMastiff(run, seatIn(run))) return shell.act('jump');
  if (mounted) {
    if (key === 'v' || key === 'vehicleView') shell.vehicleThirdPerson = !shell.vehicleThirdPerson;
    return;
  }
  const profile = shell.profile;
  if (profile?.drill && key === 'h' && !stage.heavyInbound && run.action !== 'frag') {
    const steel = !profile.steel;
    shell.act('steel');
    out.arms(steel ? 'Bionic' : profile.look.skin);
    out.menus({ kind: 'announce', text: steel ? 'Bionic hand.' : 'Human hand.' });
    return;
  }
  if (key === 'e' && stage.screen === 'hub') return;
  if (key === 'e' && dialogue.replay(run)) return;
  if (key === 'b' || key === 'z') {
    if (!bladeAvailable(run)) return;
    // B is the one melee attack: the room picks a quick cut, the chain's next strike, a lunge or a plunge.
    return shell.act(key === 'b' ? 'quick' : 'blade');
  }
  const command = KEYED[key];
  if (run.blade?.drawn && command !== 'use' && command !== 'jump' && command !== 'crouch') return;
  if (key === 'v' && run.gun !== 'Lobber') return;
  if (command) shell.act(command);
}
