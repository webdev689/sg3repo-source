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
export function breachGuard(run: On, warning: NonNullable<ExpeditionState['warning']>) {
  return warning.guard === undefined ? guarding(run, warning, breachRadius) : warning.guard;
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
  release: 'Open return + supplies',
  box: 'Read recorder',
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
  const position = plating ? 'BRACED' : ['SHOULDERS', 'RIGHT', 'LEFT', 'CORE'][boss.mask & 3]!;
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
      position: guard === 'self' ? 'IN RING' : guard ? 'ALLY IN' : 'EMPTY',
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
    const guard = breachGuard(run, s.warning);
    strip(s.warning.guardian?.toUpperCase() ?? 'BREACH', clock(s.warning.clock), 1 - s.warning.clock / 3, {
      tone: guard ? ice : red,
      below: true,
      position:
        guard === 'self'
          ? 'HOLD'
          : guard
            ? 'ALLY IN'
            : s.warning.guardian && !s.warning.alone
              ? 'CUT ESCORT'
              : 'BLOCK IT',
    });
  } else if ((s.exit.phase === 'arriving' || s.exit.phase === 'closing') && run.squad?.mates.length) {
    const { inside, total, down } = headcount(run, s);
    strip('SQUAD INSIDE', inside + '/' + total, inside / total, {
      below: true,
      tone: down ? red : inside === total ? ice : gold,
      position: down ? down + ' DOWN' : '',
    });
  } else if (!guardianStrip(run) && choices(s)) {
    strip(tracked === 1 ? '1   RETURN' : s.opened ? '2   WEAPON CASE' : '2   RECORDER', 'WRIST', 1, {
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
    const guard = breachGuard(run, s.warning);
    if (s.warning.guardian && !s.warning.alone) {
      if (guard === 'self') return ['Hold to stop the escort · Watch the next breach'];
      if (guard) return ['Escort blocked · Cover the next breach'];
      return ['Block the escort first, then seal the next breach'];
    }
    if (guard === 'self') return ['Hold here until the breach seals'];
    if (guard) return ['Cover the soldier blocking the breach'];
    if (s.charge !== null && guarding(run, plan.relay, relayRadius) === 'self')
      return ['Guard the relay or move to block the breach'];
    return ['Reach the fracture to block it'];
  }
  if (s.charge !== null && far(run, plan.relay) < 15)
    return [
      guarding(run, plan.relay, relayRadius)
        ? 'Keep one soldier inside the ring · 6 m'
        : 'Step inside the ring to resume power',
    ];
  for (const door of plan.doors) {
    if (far(run, door) > 5.2) continue;
    if (door.kind === 'release' && !s.shortcut) return ['Freight return · Opens from inside'];
    if (door.kind === 'relay' && !s.powered) return ['Isolation seal · Restore power'];
    if (door.kind === 'roll' && !s.recovered) return ['Archive sealed · Copy crew roll'];
  }
  if ((s.exit.phase === 'ready' || s.exit.phase === 'arriving') && far(run, plan.box) < 9 && weaponCase(s))
    return ['Weapon case unlocked · By the recorder'];
  return undefined;
}

const jobs: Record<string, readonly [string, string, string]> = {
  relay: ['Restore power', 'Hold the ring', 'RESTORE POWER'],
  roll: ['Crew roll', 'Copy names', 'COPY ROLL'],
  box: ['Recorder', 'Optional case', 'READ RECORDER'],
  case: ['Weapon case', 'Optional pickup', 'TAKE CASE'],
  release: ['Freight return', 'Shortcut + kit', 'OPEN SHORTCUT'],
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
      boarding[1] = [stop(run, plan.release, 'Freight return', 'Open to reach pad', { mark: 1 })];
      boarding[2] = use + '   Open freight. Board at entry.';
    }
    // Both strips disappear while the watch is raised, even during a breach.
    if (run.squad?.mates.length) {
      const { inside, total, down } = headcount(run, s);
      boarding[2] += ' ' + inside + '/' + total + ' in ring' + (down ? ' · ' + down + ' down' : '');
    }
    return boarding;
  }
  const list = targets(plan, s, tracked, run.p).map(({ goal, at, id }) => {
    const [title, hint] = jobs[goal]!;
    return stop(run, at, title, hint, { mark: id + 1 });
  });
  if (!s.powered)
    return [
      'The Last Shift',
      list,
      s.charge === null
        ? use + '   Hold to start the relay.'
        : guarding(run, plan.relay, relayRadius)
          ? 'Hold the ring · ' + clock(s.charge)
          : 'Relay paused · Enter the ring.',
      'Stand on a breach to seal it.',
    ];
  if (!s.recovered)
    return [
      'Isolation lifted',
      list,
      use + '   Hold to copy the roll.',
      s.shortcut ? 'Freight return open.' : 'Open the return from inside.',
    ];
  const alert = s.warning;
  if (alert?.guardian) {
    return [
      alert.guardian.toUpperCase(),
      list,
      alert.alone ? 'Seal the second breach.' : 'Block the escort at the breach.',
      alert.alone ? 'Hold the circle or fight.' : 'A second seal stops the boss.',
    ];
  }
  return [
    'Bring them home',
    list,
    s.opened
      ? weaponCase(s)
        ? 'Take the case or extract.'
        : 'Recorder read. Return to the pad.'
      : 'Extract or risk the archive.',
    foundLine(s) || (s.shortcut ? 'Call at the entry pad.' : 'Return by either route.'),
  ];
}
