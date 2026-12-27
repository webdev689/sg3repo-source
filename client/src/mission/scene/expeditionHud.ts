// A way out always remains after the roll. The crew can pin a deeper objective without
// redirecting another commander's compass or asking the room to change anyone's target.
import { relaySeconds, relayRadius, breachRadius } from '../operations/shiftLimits.ts';
import type { SquadState } from '../../rules/squad.ts';
import type { ExpeditionState } from '../../rules/operation.ts';
import type { Waypoint } from './compass.ts';
import { gold, ice, red } from './draw.ts';
import { field, run as current } from './frame.ts';
import { braced, bulwarkHealth } from './bulwark.ts';
import { foundLine, takes } from './finds.ts';
import { strip } from './strip.ts';
import { far, clock, pin, stop, wayHint, wayStrip, wayOrders, type Prompt, type Seen } from './wayHud.ts';
import type { Orders } from './watchOrders.ts';
import type { XZ } from '../operations/land.ts';
import type { ExpeditionPlan } from '../operations/expeditionPlan.ts';

type On = Seen & {
  readonly expedition?: ExpeditionState | undefined;
  readonly squad?: Pick<SquadState, 'mates' | 'fall'> | undefined;
};
// Run::guarded counts only soldiers standing strictly inside, unlike boarding at the pad.
function guarding(run: On, at: XZ, radius: number) {
  if (!run.squad?.fall && far(run, at) < radius) return 'self';
  return run.squad?.mates.some((mate) => !mate.fall && far(mate, at) < radius) ? 'mate' : null;
}
// A soldier seen through the next wall may be close enough without blocking the breach.
// Only older recordings need the distance check.
function breachGuard(run: On, warning: NonNullable<ExpeditionState['warning']>) {
  return warning.guard === undefined ? guarding(run, warning, breachRadius) : warning.guard;
}

// All three displays read the same guard. Only the room knows whether the
// soldier inside the ring can see the opening or has a wall in the way.
export function breachCue(run: On, warning: NonNullable<ExpeditionState['warning']>) {
  const guard = breachGuard(run, warning);
  const escort = warning.guardian && !warning.alone;
  const position =
    guard === 'self'
      ? 'HOLD HERE'
      : guard
        ? 'COVER ALLY'
        : escort
          ? 'BLOCK ESCORT'
          : warning.guardian
            ? 'STOP BOSS'
            : 'BLOCK BREACH';
  const map = guard === 'self' ? 'Stay in the circle' : guard ? 'Cover your squadmate' : 'Stand in the red circle';
  const hint =
    guard === 'mate'
      ? 'Cover your squadmate until the breach seals'
      : escort
        ? guard
          ? 'Stay here to block the escort'
          : 'Stand in the circle to block the escort'
        : warning.guardian
          ? guard
            ? 'Stay here to stop the boss'
            : 'Stand in the second circle to stop the boss'
          : guard
            ? 'Stay here until the breach seals'
            : 'Stand in the circle with the breach in sight';
  return { guard, position, map, hint };
}

// The pile keeps its original kind after a swap. The room sends the item still on the ground.
const weaponCase = (s: ExpeditionState) =>
  s.opened
    ? s.finds.find(
        (f) => f.kind === 'weapon' && f.taken === null && !f.container && (!f.item || f.item.kind === 'weapon'),
      )
    : undefined;

const verbs = {
  relay: 'Start relay',
  roll: 'Copy crew roll',
  release: 'Open freight door',
  box: 'Play recording',
  call: 'Call transmat',
};
export const choices = (s: ExpeditionState) => s.exit.phase === 'ready' && (!s.opened || !!weaponCase(s)) && !s.outcome;

function walk(from: XZ, to: XZ, requirePath = false) {
  const path = field?.route?.(from, to);
  if (!path?.length) return requirePath ? Infinity : Math.hypot(from.x - to.x, from.z - to.z);
  let total = 0,
    prev = from;
  for (const [x, z] of path) {
    total += Math.hypot(x - prev.x, z - prev.z);
    prev = { x, z };
  }
  return total;
}

// At the register, give the freight road the tie for its supplies. Anyone already returning
// through the ward sees their own quickest route out, even when nobody opened the return.
function targets(plan: ExpeditionPlan, s: ExpeditionState, tracked: number, from: XZ) {
  const boarding = s.exit.phase === 'arriving' || s.exit.phase === 'closing';
  // During countdown, allow eight metres for using the latch. Never send a soldier
  // out of the boarding circle or recommend an unverified passage without a route.
  let viaFreight = false;
  if (!s.shortcut && (s.exit.phase === 'ready' || boarding) && far({ p: from }, s.exit) > s.exit.radius) {
    const toLatch = walk(from, plan.release, boarding);
    const freight = toLatch + Math.hypot(plan.release.x - plan.exit.x, plan.release.z - plan.exit.z);
    const normal = walk(from, plan.exit, boarding);
    viaFreight = Number.isFinite(freight) && freight <= normal + (boarding ? -8 : 2);
  }
  const goal = !s.powered ? 'relay' : !s.recovered ? 'roll' : viaFreight ? 'release' : 'exit';
  const main = { id: 0, at: plan[goal], goal },
    optional = { id: 1, at: weaponCase(s) ?? plan.box, goal: s.opened ? 'case' : 'box' };
  return !choices(s) ? [main] : tracked === 1 ? [optional, main] : [main, optional];
}

export function shiftPins(run: On, tracked: number): Waypoint[] {
  const s = run.expedition,
    plan = field?.shift;
  if (!s || s.outcome || !plan) return [];
  const result = targets(plan, s, tracked, run.p).map(({ at, id }, i) => {
    const route = field?.route?.(run.p, at);
    const [x, z] = route?.find(([x, z]) => Math.hypot(run.p.x - x, run.p.z - z) > 1.8) ?? [at.x, at.z];
    return pin(run, at, i === 0, { bearing: Math.atan2(x - run.p.x, run.p.z - z), id: id + 1 });
  });
  if (s.warning) result.push(pin(run, s.warning, false, { threat: 'contact' }));
  return result;
}

// Proximity only. The room still decides boarding and carried casualties.
function headcount(run: On, s: ExpeditionState) {
  let inside = Number(far(run, s.exit) <= s.exit.radius);
  let down = Number(!!run.squad?.fall);
  const mates = run.squad?.mates ?? [];
  for (const mate of mates) {
    if (far(mate, s.exit) <= s.exit.radius) inside++;
    if (mate.fall) down++;
  }
  return { inside, total: mates.length + 1, down };
}

// Use the same two strips and sight clearance as the other field jobs. Distant
// parties keep their own orders. Extraction and new breaches still take priority.
function guardianStrip(run: On) {
  const boss = current.host?.find((h) => h.kind === 'bulwark' && h.hp > 0 && h.t >= 0 && far(run, h) <= 30);
  if (!boss) return false;
  const plating = braced(boss, current.t);
  const position = plating ? 'ARMORED' : ['SHOULDERS', 'SHOULDER', 'SHOULDER', 'CORE'][boss.mask & 3]!;
  const life = boss.hp / boss.full;
  const { core, shoulder } = bulwarkHealth;
  strip((boss.form ?? 'bulwark').toUpperCase(), Math.ceil(life * 100) + '%', life, {
    tone: plating ? ice : boss.mask === 3 ? red : gold,
    position,
    ticks: [core / boss.full, (core + shoulder) / boss.full],
    below: true,
  });
  return true;
}

export function shiftStrip(run: On, tracked: number) {
  const s = run.expedition,
    plan = field?.shift;
  if (!s || s.outcome || !plan) return;
  if (s.charge !== null) {
    const guard = guarding(run, plan.relay, relayRadius);
    strip(guard ? 'HOLD RELAY' : 'RELAY PAUSED', clock(s.charge), 1 - s.charge / relaySeconds, {
      position: guard === 'self' ? 'IN RING' : guard ? 'ALLY IN' : 'STEP IN',
      tone: guard ? gold : red,
    });
  } else if (s.exit.phase === 'arriving' || s.exit.phase === 'closing') wayStrip(run, s.exit, 'ROLL COPIED');
  else {
    const goal = targets(plan, s, tracked, run.p)[0]!;
    const metres = Math.ceil(walk(run.p, goal.at)) + ' M';
    const label = jobs[goal.goal]![2];
    strip(label, metres, !s.powered ? 0 : !s.recovered ? 0.33 : 0.67, {
      tone: s.recovered ? gold : ice,
      ticks: [1 / 3, 2 / 3],
    });
  }
  if (s.warning) {
    const { guard, position } = breachCue(run, s.warning);
    strip(s.warning.guardian?.toUpperCase() ?? 'BREACH', clock(s.warning.clock), 1 - s.warning.clock / 3, {
      tone: guard ? ice : red,
      below: true,
      position,
    });
  } else if ((s.exit.phase === 'arriving' || s.exit.phase === 'closing') && run.squad?.mates.length) {
    const { inside, total, down } = headcount(run, s);
    strip('SQUAD INSIDE', inside + '/' + total, inside / total, {
      below: true,
      tone: down ? red : inside === total ? ice : gold,
      position: down ? down + ' DOWN' : '',
    });
  } else if (!guardianStrip(run) && choices(s)) {
    strip(tracked === 1 ? '1   EXTRACT' : s.opened ? '2   WEAPON CASE' : '2   RECORDER', 'CODEX', 1, {
      below: true,
      tone: ice,
    });
  }
}

export function shiftHint(run: On, use: string): Prompt | undefined {
  const s = run.expedition,
    plan = field?.shift;
  if (!s || s.outcome || !plan) return;
  const escape = wayHint(run, s.exit);
  // The latch can be the only way to make the last call. Preserve the hold bar
  // there, but never put a pickup or a combat prompt above the boarding warning.
  if (escape && s.use?.does !== 'release') return escape;
  if (s.use) {
    const { does, held, seconds } = s.use;
    let action = does === 'take' ? takes(run.p, s.finds) : verbs[does];
    if (does === 'call' && run.squad?.mates.length) {
      const { inside, total } = headcount(run, s);
      action += ' · ' + inside + '/' + total + ' in ring';
    }
    return [use + '   Hold · ' + action, { progress: held / seconds }];
  }
  if (s.warning && far(run, s.warning) < 16) {
    const cue = breachCue(run, s.warning);
    if (!cue.guard && !s.warning.guardian && s.charge !== null && guarding(run, plan.relay, relayRadius) === 'self')
      return ['Hold the relay or move to block the breach'];
    return [cue.hint];
  }
  if (s.charge !== null && far(run, plan.relay) < 15) {
    const guard = guarding(run, plan.relay, relayRadius);
    return [
      guard === 'self'
        ? 'Stay in the ring until power returns'
        : guard
          ? 'Cover your squadmate at the relay'
          : 'Step into the ring to resume charging the relay',
    ];
  }
  for (const door of plan.doors) {
    if (far(run, door) > 5.2) continue;
    if (door.kind === 'release' && !s.shortcut) return ['Use the switch inside to open the freight door'];
    if (door.kind === 'relay' && !s.powered) return ['Restore power at the relay to unlock this door'];
    if (door.kind === 'roll' && !s.recovered) return ['Copy the crew roll to unlock this door'];
  }
  if ((s.exit.phase === 'ready' || s.exit.phase === 'arriving') && far(run, plan.box) < 9 && weaponCase(s))
    return ['The weapon case by the recorder is unlocked'];
  return undefined;
}

const jobs: Record<string, readonly [string, string, string]> = {
  relay: ['Relay', 'Restore power', 'START RELAY'],
  roll: ['Crew roll', 'Copy names', 'CREW ROLL'],
  box: ['Recorder', 'Unlock case', 'PLAY RECORDING'],
  case: ['Weapon case', 'Inspect weapon', 'INSPECT WEAPON'],
  release: ['Freight door', 'Open shortcut', 'OPEN SHORTCUT'],
  exit: ['Entry pad', 'Call transmat', 'CALL TRANSMAT'],
};
export function shiftOrders(run: On, use: string, tracked: number): Orders {
  const s = run.expedition,
    plan = field?.shift;
  if (!s || !plan || s.outcome) return ['', [], '', ''];
  if (s.exit.phase !== 'locked' && s.exit.phase !== 'ready') {
    const boarding = wayOrders(run, s.exit, use);
    if (s.exit.phase === 'gone') return boarding;
    if (targets(plan, s, tracked, run.p)[0]?.goal === 'release') {
      boarding[1] = [stop(run, plan.release, 'Freight door', 'Open shortcut', { mark: 1 })];
      boarding[2] = use + '   Open the freight door to reach the entry pad.';
    }
    // Both strips disappear while the watch is raised, even during a breach.
    if (run.squad?.mates.length) {
      const { inside, total, down } = headcount(run, s);
      boarding[2] += ' ' + inside + '/' + total + ' in ring' + (down ? ' · ' + down + ' down' : '');
    }
    return boarding;
  }
  const goals = targets(plan, s, tracked, run.p);
  const list = goals.map(({ goal, at, id }) => {
    const [title, hint] = jobs[goal]!;
    return stop(run, at, title, goal === 'relay' && s.charge !== null ? 'Hold the ring' : hint, { mark: id + 1 });
  });
  if (!s.powered)
    return [
      'The Last Shift',
      list,
      s.charge === null
        ? use + '   Hold to start the relay.'
        : guarding(run, plan.relay, relayRadius)
          ? 'Keep one soldier in the ring · ' + clock(s.charge)
          : 'Step into the ring to resume the paused relay.',
      'Stand in the red circle to seal the breach.',
    ];
  if (!s.recovered)
    return [
      'Power restored',
      list,
      use + '   Hold to copy the crew roll.',
      s.shortcut ? 'The freight door is open.' : 'Open the freight door from inside for supplies.',
    ];
  const alert = s.warning;
  if (alert?.guardian) {
    return [
      alert.guardian.toUpperCase(),
      list,
      breachCue(run, alert).hint,
      alert.alone ? 'Keep the breach in sight until it seals.' : 'Seal both breaches to stop the boss.',
    ];
  }
  const item = goals.some(({ goal }) => goal === 'case');
  const freight = goals.some(({ goal }) => goal === 'release');
  return [
    'Crew roll copied',
    list,
    item
      ? 'Inspect the weapon or extract.'
      : s.opened
        ? 'Return to the entry pad.'
        : 'Extract or use the recorder to unlock a weapon case.',
    foundLine(s) ||
      (freight ? 'Open the freight door for a shortcut and supplies.' : 'Call the transmat at the entry pad.'),
  ];
}
