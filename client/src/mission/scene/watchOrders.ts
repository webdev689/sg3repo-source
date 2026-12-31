// The map reads the live mission's orders, including in-progress rescues and staged patrols.
import { fieldKeys } from '../../platform/keyBindings.ts';
import { liveThrow, westGuide, westSeal } from '../demolition.ts';
import { mountOf } from '../mount.ts';
import { intakeGuide, swapAction } from './intake.ts';
import { hollowGuide } from './hollowGuide.ts';
import { recorder } from './recorder.ts';
import { rescueGuide, rescueStep, rescueStop } from './rescueGuide.ts';
import { firstContact } from './contactHud.ts';
import { missionOf, missionTasks } from './missionHud.ts';
import { near, padMode, prefs, profile, run, touchMode } from './frame.ts';
import { passage, routeLength } from './passage.ts';
import {
  airlockExit,
  dropReturn,
  launchZ,
  passageAdvice,
  powerExit,
  relayGuard,
  rifleZ,
  ringZ,
  routeGuard,
  transmatGuide,
  transit,
} from './guidance.ts';
import { yardGuide } from '../repairPrompts.ts';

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
  /** Its number or letter on every map, where that is not its place in this list. */
  mark?: number | string;
};

function stop(x: number, z: number, title: string, hint: string, done = false): Stop {
  const path = done ? [] : profile.drill ? [[x, z] as Point] : passage(run, x, z);
  const distance = profile.drill && !done ? near(x, z) : routeLength(run, path);
  return { x, z, title, hint, path, done, distance };
}
export type Orders = [string, Stop[], string, string];

/** The instruction and the route must follow the same pin. When a station finishes,
 *  the nearest reachable unfinished one takes over until the next choice. */
export function activeStop(stops: Stop[], tracked: number) {
  const pinned = tracked >= 0 && !!stops[tracked] && !stops[tracked].done;
  const active = pinned
    ? tracked
    : stops.reduce(
        (best, s, i) => (!s.path.length || (best >= 0 && stops[best]!.distance <= s.distance) ? best : i),
        -1,
      );
  return { active, pinned };
}

export function orders(tracked = -1): Orders {
  const route = missionOrders(tracked);
  const swap = swapAction(run.rack, touchMode, padMode, prefs);
  // Keep the next objective and its map route. Only the contextual instruction changes.
  return swap ? [route[0], route[1], swap, 'Your primary returns to its mount.'] : route;
}

function gatlingGuide(): [string, string] {
  const blade = run.blade?.drawn;
  const sheathe = touchMode
    ? 'Tap Sheathe.'
    : padMode
      ? 'Hold B to sheathe the blade.'
      : 'Press ' + fieldKeys(prefs).blade + ' to sheathe the blade.';
  const key = fieldKeys(prefs).orbitals;
  const cast = touchMode ? 'Tap Cast.' : padMode ? 'Tap D-pad up.' : `Tap ${key}.`;
  const call = touchMode
    ? 'Tap Orbitals, then Gatling.'
    : padMode
      ? 'Hold D-pad up and press A.'
      : prefs?.ordnanceMode === 'hold'
        ? `Hold ${key} and press 1.`
        : `Tap ${key}, then press 1.`;
  return [
    blade ? 'Close the Codex. ' + sheathe : 'Close the Codex and aim down the lane.',
    (blade ? 'Aim down the lane. ' : '') + (run.ordnance === 'ready' ? cast : call),
  ];
}

function missionOrders(tracked: number): Orders {
  const phase = rescueStep(run);
  if (phase && phase !== 'loss') {
    const { order, action, hint } = rescueGuide(phase, touchMode, padMode, prefs);
    const target = rescueStop(phase, run.p);
    const stops: Stop[] = target ? [{ ...target, path: [[target.x, target.z]], done: false }] : [];
    return [order, stops, action, hint];
  }
  const keys = fieldKeys(mountOf(run) ? undefined : prefs);
  const interact = touchMode ? 'Use' : padMode ? 'A' : keys.interact;
  if (missionOf(run)) return missionTasks(run, interact, tracked);
  const { step, sites, host, thrown } = run;
  const blocked = relayGuard(host, step);
  const live = host.filter((h) => routeGuard(step, h) && h.t >= 0),
    enemy = live.sort((a, b) => near(a.x, a.z) - near(b.x, b.z))[0];
  const bulk = live.find((h) => h.kind === 'bulwark');
  const use = touchMode ? 'Tap Use' : 'Press ' + interact;
  const climb = touchMode ? 'Tap Climb' : padMode ? 'Press LB' : 'Press ' + keys.jump;
  const sealed = westSeal(run);
  const contact = firstContact(run);
  if (contact)
    return [contact[1], [], contact[0], run.contactClosed ? 'Keep clear of the pressure door.' : 'Clear the passage.'];
  const hollow = hollowGuide(run, touchMode, padMode, prefs);
  if (hollow) {
    if (hollow.waiting) return [hollow.order, [], hollow.action, hollow.hint];
    const route = stop(hollow.x, hollow.z, hollow.label, hollow.detail);
    if (run.hollow?.threats) route.hostile = true;
    return [hollow.order, [route], hollow.action, hollow.hint];
  }
  const travel = transit(
    step,
    run.p.z,
    sites.every((site) => site.linked),
    !blocked,
    run.furthestZ,
    !!run.rack,
  );
  if (travel) {
    const stops = [stop(0, travel.z, travel.destination, travel.name + ' passage')];
    const advice = passageAdvice(run, touchMode ? 'touch' : padMode ? 'pad' : 'keys', prefs);
    return [travel.title, stops, 'Follow the amber route.', advice ?? 'Arrows point uphill.'];
  }
  if (step === 'breach' || step === 'survivors' || step === 'pad') {
    const power = step === 'breach',
      log = step === 'survivors';
    if (sites.some((s) => !s.linked)) {
      // The yellow rail and ledge stay on the map after a climb. Drop the
      // instruction once the soldier is on the same side as that station.
      const ahead = (x: number, kind: 'climb' | 'mantle') =>
        run.walls.some((w) => w.kind === kind && w.broken < 0 && x * w.x > 0 && (w.x - run.p.x) * (x - w.x) > 0);
      const stops = sites.map((s) => {
        const west = s.x < 0,
          zone = west ? 'West ' : 'East ',
          distance = near(s.x, s.z);
        const detail = power
          ? west
            ? sealed
              ? liveThrow(run)
                ? 'Grenade live'
                : 'Use a grenade'
              : 'Seal destroyed'
            : ahead(s.x, 'mantle')
              ? 'Climb the rail'
              : 'Reset breaker'
          : log
            ? west && !s.progress && distance >= s.radius && !ahead(s.x, 'climb')
              ? 'Enter the ring'
              : recorder(s, distance)
            : 'Link relay';
        return stop(
          s.x,
          s.z,
          zone + (power ? 'breaker' : log ? 'recorder' : 'relay'),
          s.linked ? 'Complete' : detail,
          s.linked,
        );
      });
      const site = sites[activeStop(stops, tracked).active] ?? sites.find((s) => !s.linked)!;
      const west = site.x < 0;
      const inside = near(site.x, site.z) < site.radius;
      const side = west ? 'west' : 'east';
      if (power && west && sealed) {
        const { action, hint } = westGuide(run, sealed, touchMode, padMode, prefs);
        return ['Restore power', stops, action, hint];
      }

      if (power) {
        const reset = use + ' to reset the ' + side + ' breaker.';
        const reach =
          !west && ahead(site.x, 'mantle') ? climb + ' at the yellow rail.' : 'Step inside the ' + side + ' ring.';
        return ['Restore power', stops, inside ? reset : reach, inside ? '' : reset];
      }
      if (log) {
        const title = 'Copy recordings';
        if (inside)
          return west
            ? [title, stops, 'Stay inside the west ring.', 'Leaving costs you progress.']
            : [title, stops, 'Follow the moving ring.', 'The copy pauses if you fall behind.'];
        if (site.progress > 0)
          return west
            ? [title, stops, 'Get back inside the west ring.', 'You’re losing progress.']
            : [title, stops, 'Catch up to the east ring.', 'Step inside to resume the copy.'];
        const reach = west && ahead(site.x, 'climb') ? climb + ' at the yellow ledge.' : 'Enter the ' + side + ' ring.';
        return [title, stops, reach, west ? 'Stay in the ring for 5 s.' : 'Follow the moving ring for 5 s.'];
      }
      const link = use + ' to link the ' + side + ' relay.';
      return ['Link ground relays', stops, inside ? link : 'Enter the ' + side + ' ring.', inside ? '' : link];
    }
    if (step === 'pad' && blocked) {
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
    if (blocked) return ['Clear the area', [], 'Watch the vents.', 'More Lattice are coming.'];
    if (power || log)
      return [
        log ? 'Reach the drop zone' : 'Reach quarantine',
        [
          stop(
            0,
            log ? launchZ : powerExit,
            log ? 'Drop zone' : 'Central lock',
            log ? 'Both recordings copied' : 'Power restored',
          ),
        ],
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
  const intake = intakeGuide(run, touchMode, padMode, prefs);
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
  const back = dropReturn(step, run.p.z, !!profile.drill);
  if (back)
    return one(
      'Reach the drop zone',
      0,
      -50,
      'Drop zone',
      'Gatling drop',
      back,
      'Call the Gatling from inside the markings.',
    );
  if (step === 'throw')
    return one('Call the Gatling', 0, profile.drill ? -14 : -50, 'Drop zone', 'Gatling drop', ...gatlingGuide());
  // The beacon is still in the hand for the first part of an inbound call.
  if (step === 'inbound' && !thrown) return ['Track the drop', [], 'Watch for the Gatling beacon.', ''];
  if (thrown && (step === 'inbound' || step === 'heavy')) {
    const landed = step === 'heavy';
    return one(
      landed ? 'Collect the Gatling' : 'Track the drop',
      thrown.x,
      thrown.z,
      'Gatling',
      landed ? 'Ready for pickup' : 'Inbound',
      landed ? 'Stand by the Gatling.' : 'Stand clear of the beacon.',
      landed ? use + ' to equip it.' : 'Wait for the Gatling to land.',
    );
  }
  if (step === 'vault')
    return one(
      'Enter the vault',
      0,
      -55,
      'Vault threshold',
      'Lower pressure gate',
      'Walk through the pressure ring.',
      'Check the walls for first aid.',
    );
  if (bulk)
    return one(
      'Stop the Bulwark',
      bulk.x,
      bulk.z,
      'Bulwark',
      bulk.mask === 3 ? 'Core exposed' : bulk.mask ? 'One shoulder left' : 'Core shielded',
      bulk.mask === 3
        ? 'Shoot the exposed core in its chest.'
        : bulk.mask
          ? 'Shoot the last amber shoulder.'
          : 'Shoot the amber growths on both shoulders.',
      'Move off the marked ground before it strikes.',
    );
  if (step === 'exit')
    return one(
      'Leave the frigate',
      0,
      airlockExit,
      'Pressure gate',
      'Outskirts of Raum',
      'Cross the central chamber.',
      'Follow the exit lights.',
    );
  if (step === 'repair') {
    const { order, stop: at, action, hint } = yardGuide(run, touchMode, padMode, prefs);
    return one(order, at.x, at.z, at.title, at.hint, action, hint);
  }
  const guide = transmatGuide(run, touchMode, padMode, prefs);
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
