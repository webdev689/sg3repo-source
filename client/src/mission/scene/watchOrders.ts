// The map reads the live mission's orders, including in-progress rescues and staged patrols.
import { pauseContext } from '../../platform/missionAccess.ts';
import { intakeGuide, swapAction } from './intake.ts';
import { recorder } from './recorder.ts';
import { rescueGuide, rescueStep, rescueStop } from './rescueGuide.ts';
import { firstContact } from './contactHud.ts';
import { missionOf, missionTasks } from './missionHud.ts';
import { near, padMode, profile, run, touchMode } from './frame.ts';
import { passage, routeLength } from './passage.ts';
import { launchZ, powerExit, relayGuard, rifleZ, ringZ, transmatGuide, transit } from './guidance.ts';
import { lostTeam } from './shared.ts';
import { yardGuide } from '../repairs.ts';

type Point = [number, number];
export type Stop = {
  x: number;
  z: number;
  title: string;
  hint: string;
  done: boolean;
  path: Point[];
  distance: number;
  hostile?: boolean;
  /** Its number on every map, where that is not its place in this list. */
  mark?: number;
};

function stop(x: number, z: number, title: string, hint: string, done = false): Stop {
  const path = done ? [] : profile.drill ? [[x, z] as Point] : passage(run, x, z);
  const distance = profile.drill && !done ? near(x, z) : routeLength(run, path);
  return { x, z, title, hint, path, done, distance };
}
export type Orders = [string, Stop[], string, string];

export function orders(tracked = -1): Orders {
  const route = missionOrders(tracked);
  const swap = swapAction(run.rack, touchMode, padMode);
  // Keep the next objective and its map route. Only the contextual instruction changes.
  return swap ? [route[0], route[1], swap, 'Your primary returns to its mount.'] : route;
}

function missionOrders(tracked: number): Orders {
  const phase = rescueStep(run);
  if (phase) {
    const { order, action, hint } = rescueGuide(phase, touchMode, padMode);
    const target = rescueStop(phase, run.p);
    const stops: Stop[] = target ? [{ ...target, path: [[target.x, target.z]], done: false }] : [];
    return [order, stops, action, hint];
  }
  if (missionOf(run)) return missionTasks(run, touchMode ? 'Use' : padMode ? 'A' : 'E', tracked);
  const { step, sites, host, thrown } = run;
  const live = host.filter((h) => h.hp > 0 && h.t >= 0),
    enemy = live.sort((a, b) => near(a.x, a.z) - near(b.x, b.z))[0];
  const bulk = live.find((h) => h.kind === 'bulwark');
  const interact = touchMode ? 'Use' : padMode ? 'A' : 'E';
  const frag = touchMode ? 'Throw' : padMode ? 'RB' : 'G';
  const hop = touchMode ? 'Jump' : padMode ? 'LB' : 'Space';
  const sealed = run.walls.some((w) => w.kind === 'frag' && w.broken < 0);
  const contact = firstContact(run);
  if (contact)
    return [contact[1], [], contact[0], run.contactClosed ? 'Keep clear of the pressure door.' : 'Clear the passage.'];
  const travel = transit(
    step,
    run.p.z,
    sites.every((site) => site.linked),
    !enemy,
    run.furthestZ,
    !!run.rack,
  );
  if (travel) {
    const tag = lostTeam.find((member) => near(member.x, member.z) < 12);
    const kept = tag && profile.tags & (1 << (tag.id - 1));
    const action = !tag
      ? 'Follow the amber route.'
      : kept
        ? near(tag.x, tag.z) < 5
          ? 'Move clear to play the recording.'
          : interact + '   Play recording'
        : interact + '   Recover the tag up close';
    const recovered =
      pauseContext(run, profile) === 'deployment' ? 'See Starfarer / Team tags.' : 'Team tag recovered.';
    const hint = tag ? (kept ? recovered : 'Recovery is optional.') : 'Arrows point uphill.';
    return [travel.title, [stop(0, travel.z, travel.destination, travel.name + ' passage')], action, hint];
  }
  if (step === 'breach' || step === 'survivors' || step === 'pad') {
    const power = step === 'breach',
      log = step === 'survivors';
    if (sites.some((s) => !s.linked)) {
      const stops = sites.map((s) => {
        const west = s.x < 0,
          zone = west ? 'West ' : 'East ';
        const detail = power
          ? west
            ? sealed
              ? 'Blast the striped seal'
              : 'Seal destroyed'
            : 'Climb the rail'
          : log
            ? recorder(s, near(s.x, s.z))
            : 'Track relay';
        return stop(
          s.x,
          s.z,
          zone + (power ? 'breaker' : log ? 'recorder' : 'relay'),
          s.linked ? 'Complete' : detail,
          s.linked,
        );
      });
      return [
        power ? 'Restore power' : log ? 'Recover recordings' : 'Link both relays',
        stops,
        power && sealed
          ? frag + '   Blast the seal from the yellow line'
          : log
            ? 'Climb west or follow the east carrier.'
            : power
              ? hop + '   Climb the rail'
              : 'Link each relay from inside its ring.',
        power && sealed
          ? 'Refill at the west locker.'
          : log
            ? 'Stay in range for 5 s.'
            : power
              ? 'Activate inside the ring.'
              : '',
      ];
    }
    if (step === 'pad' && relayGuard(host)) {
      if (!enemy) return ['Watch the flanks', [], 'Dorset patrol inbound.', 'Stay near cover.'];
      return [
        'Clear the relay yard',
        [{ ...stop(enemy.x, enemy.z, 'Dorset rifleman', live.length + ' detected'), hostile: true }],
        'Clear the remaining riflemen.',
        'Then start the transmat.',
      ];
    }
    if (enemy)
      return [
        'Clear the area',
        [stop(enemy.x, enemy.z, 'Nearest contact', live.length + ' detected')],
        'Clear the remaining Lattice to open the route.',
        '',
      ];
    if (power || log)
      return [
        log ? 'Reach the drop zone' : 'Reach quarantine',
        [stop(0, log ? launchZ : powerExit, log ? 'Drop zone' : 'Central lock', 'Both stations online')],
        'Return to the main passage.',
        log ? 'Follow it into the ossuary.' : 'Follow it to the next deck.',
      ];
  }
  const one = (
    title: string,
    x: number,
    z: number,
    label: string,
    hint: string,
    a: string,
    b: string,
  ): [string, Stop[], string, string] => [title, [stop(x, z, label, hint)], a, b];
  const intake = intakeGuide(run, touchMode, padMode);
  if (intake) return one(intake.order, intake.x, intake.z, intake.label, intake.detail, intake.action, intake.hint);
  if (step === 'search')
    return one(
      'Recover your weapon',
      0,
      rifleZ,
      'Supply rack',
      'Primary weapon',
      interact + '   Pick up the rifle',
      'The rack is in the intake.',
    );
  if (step === 'throw')
    return one(
      'Call the Gatling',
      0,
      profile.drill ? -14 : -50,
      'Drop zone',
      'Gatling drop',
      'Close the map and aim down the lane.',
      touchMode ? 'Tap Orbitals, then Gatling.' : padMode ? 'Hold D-pad up and press A.' : 'Hold Q and press 1.',
    );
  if (thrown && (step === 'inbound' || step === 'heavy'))
    return one(
      step === 'heavy' ? 'Collect the Gatling' : 'Track the drop',
      thrown.x,
      thrown.z,
      'Gatling',
      step === 'heavy' ? 'Ready for pickup' : 'Inbound',
      'Keep clear of the landing.',
      interact + '   Collect the support gun',
    );
  if (step === 'vault')
    return one(
      'Enter the vault',
      0,
      -55,
      'Vault threshold',
      'Lower pressure gate',
      'Reload both weapons.',
      'Check the walls for first aid.',
    );
  if (bulk)
    return one(
      'Stop the Bulwark',
      bulk.x,
      bulk.z,
      'Bulwark',
      bulk.mask === 3 ? 'Core exposed' : 'Break the shoulders',
      'Leave the marked lanes before the strike lands.',
      '',
    );
  if (step === 'exit')
    return one(
      'Leave the frigate',
      0,
      -84,
      'Pressure gate',
      'Outskirts of Raum',
      'Cross the central chamber.',
      'Follow the exit lights.',
    );
  if (step === 'repair') {
    const { order, stop: at, action, hint } = yardGuide(run, touchMode, padMode);
    return one(order, at.x, at.z, at.title, at.hint, action, hint);
  }
  const guide = transmatGuide(run, touchMode, padMode);
  return one(
    guide.order,
    0,
    ringZ,
    'Transmat',
    step === 'siege' ? 'Wave 0' + run.wave : 'Ground platform',
    guide.action,
    guide.hint,
  );
}
