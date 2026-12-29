// A way out always remains after the roll. The crew can pin a deeper objective without
// redirecting another commander's compass or asking the room to change anyone's target.
import { contractAction, contractHint, contractNames } from '../operations/shiftContract.ts';
import { sealed } from '../operations/searchMotion.ts';
import { aboveCourt } from '../operations/shiftReturn.ts';
import { relaySeconds, relayRadius, breachRadius } from '../operations/shiftLimits.ts';
import type { SquadState } from '../../rules/squad.ts';
import type { ExpeditionState } from '../../rules/operation.ts';
import type { Waypoint } from './compass.ts';
import { gold, ice, red } from './draw.ts';
import { field, run as current } from './frame.ts';
import { braced, bulwarkHealth } from './bulwark.ts';
import { foundLine, takes } from './finds.ts';
import { strip } from './strip.ts';
import { outside, far, clock, pin, stop, wayHint, wayStrip, wayOrders, type Prompt, type Seen } from './wayHud.ts';
import type { Orders } from './watchOrders.ts';
import { front, failureLevel } from '../operations/shiftReturnLine.ts';
import type { XZ } from '../operations/land.ts';
import type { ExpeditionPlan } from '../operations/expeditionPlan.ts';
import { onCrossing, walkDistance, assignment, routePoint } from '../operations/expeditionPath.ts';

type On = Seen & {
  readonly expedition?: ExpeditionState | undefined;
  readonly squad?: Pick<SquadState, 'mates' | 'fall'> | undefined;
};
// Run::guarded counts only soldiers standing strictly inside, unlike boarding at the pad.
function guarding(run: On, at: XZ, radius: number) {
  if (!run.squad?.fall && far(run, at) < radius) return 'self';
  return run.squad?.mates.some((mate) => !mate.fall && far(mate, at) < radius) ? 'mate' : null;
}
function relayGuard(run: On, at: XZ, s: ExpeditionState) {
  return s.relayGuard === undefined ? guarding(run, at, relayRadius) : s.relayGuard;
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
  drain: 'Purge return line',
  send: 'Send crew roll',
  relay: 'Start relay',
  roll: 'Copy crew roll',
  release: 'Open freight door',
  box: 'Play recording',
  call: 'Call transmat',
};
// The wrist retains a pin until the player clears it. Give each pair its own
// range so tracking a circuit can never turn into tracking the recorder.
export function choiceBase(s: ExpeditionState) {
  if (s.outcome) return;
  if (s.contract) {
    if (s.contract.other || s.contract.rescue) return 8 + s.contract.phase * 2;
    if (s.exit.phase === 'ready' && (!s.opened || weaponCase(s))) return 0;
    return;
  }
  const circuit = s.incident;
  if (s.exit.phase === 'ready' && (!s.opened || weaponCase(s))) return 0;
  if (s.exit.phase !== 'locked') return;
  if (s.recovered) return circuit?.job === 3 ? 4 : undefined;
  if (!circuit?.panel || circuit.isolated || circuit.job === 1) return;
  if (circuit.job === 2) return s.powered ? undefined : 2;
  return 6;
}

type Task = { id: number; at: XZ; goal: string };
function targets(plan: ExpeditionPlan, s: ExpeditionState, tracked: number, from: XZ) {
  const main = { id: 0, ...assignment(plan, s, from, (a, b) => field?.route?.(a, b)) };
  const base = choiceBase(s);
  if (base === undefined) return [main];
  let other: Task;
  if (s.contract && base >= 8) {
    other = { id: 1, at: s.contract.other ?? s.contract.rescue!, goal: s.contract.other ? 'alternative' : 'rescue' };
  } else if (base === 0) other = { id: 1, at: weaponCase(s) ?? plan.box, goal: s.opened ? 'case' : 'box' };
  else if (base === 4) {
    main.id = Number(main.at === plan.relay);
    other = { id: 1 - main.id, at: main.id ? plan.release : plan.relay, goal: 'send' };
  } else if (base === 2) {
    main.id = Number(main.goal === 'relay');
    other = main.id ? { id: 0, at: s.incident!.panel!, goal: 'panel' } : { id: 1, at: plan.relay, goal: 'relay' };
  } else other = { id: 1, at: s.incident!.panel!, goal: 'panel' };
  return tracked === base + other.id ? [other, main] : [main, other];
}

export function shiftListed(s: ExpeditionState, from: XZ, tracked: number, second: boolean) {
  const base = choiceBase(s);
  if (base === undefined) return;
  const plan = field?.shift;
  if (!plan) return base + Number((tracked === base + 1) !== second);
  return base + targets(plan, s, tracked, from)[Number(second)]!.id;
}

export function shiftPins(run: On, tracked: number): Waypoint[] {
  const s = run.expedition,
    plan = field?.shift;
  if (!s || s.outcome || !plan) return [];
  // A turn between platforms can be shorter than a stride. Keep pointing at
  // the gap until the soldier has actually cleared the landing.
  const lookAhead = plan.rooms.some((room) => onCrossing(room, run.p) || aboveCourt(plan, room, run.p)) ? 0.2 : 1.8;
  const result = targets(plan, s, tracked, run.p).map(({ at, id }, i) => {
    const route = field?.route?.(run.p, at);
    const [x, z] = routePoint(plan, run.p, route, lookAhead) ?? [at.x, at.z];
    return pin(run, at, i === 0, { bearing: Math.atan2(x - run.p.x, run.p.z - z), id: id + 1 });
  });
  if (s.warning) result.push(pin(run, s.warning, false, { threat: 'contact' }));
  return result;
}

// Check the landing deck and the ring edge. The room still decides boarding and carried casualties.
function headcount(run: On, s: ExpeditionState) {
  let inside = Number(!outside(run, s.exit));
  let down = Number(!!run.squad?.fall);
  const mates = run.squad?.mates ?? [];
  for (const mate of mates) {
    if (!outside(mate, s.exit)) inside++;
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
  const goals = targets(plan, s, tracked, run.p);
  if (s.charge !== null) {
    const guard = relayGuard(run, plan.relay, s);
    strip(guard ? 'HOLD RELAY' : 'RELAY PAUSED', clock(s.charge), 1 - s.charge / relaySeconds, {
      position: guard === 'self' ? 'IN RING' : guard ? 'ALLY IN' : 'STEP IN',
      tone: guard ? gold : red,
    });
  } else if (s.exit.phase === 'arriving' || s.exit.phase === 'closing')
    wayStrip(run, s.exit, s.contract ? 'OBJECTIVES DONE' : 'ROLL COPIED');
  else {
    const goal = goals[0]!;
    const metres = Math.ceil(walkDistance(run.p, goal.at, field?.route?.(run.p, goal.at))) + ' M';
    const circuit = s.incident;
    const extra = circuit?.job ? 1 : 0;
    const step = circuit?.job === 3 ? s.exit.phase !== 'locked' : !!circuit?.isolated;
    const done = Number(s.powered) + Number(s.recovered) + extra * Number(step);
    const label = taskName(goal, plan, s)[2];
    if (s.contract) {
      const c = s.contract;
      const total = [2, 4, 3, 3, 3, 4, 3, 4, 4][c.kind]!;
      strip(label, metres, c.completed ? 1 : (c.phase + (c.action === 3 ? c.progress : 0)) / total, {
        tone: c.completed ? gold : ice,
      });
    } else
      strip(label, metres, done / (3 + extra), {
        tone: s.recovered ? gold : ice,
        ticks: extra ? [0.25, 0.5, 0.75] : [1 / 3, 2 / 3],
      });
  }
  if (s.warning) {
    const { guard, position } = breachCue(run, s.warning);
    strip(
      s.warning.guardian?.toUpperCase() ?? (s.warning.intercept ? 'AMBUSH' : 'BREACH'),
      clock(s.warning.clock),
      1 - s.warning.clock / 3,
      {
        tone: guard ? ice : red,
        below: true,
        position,
      },
    );
  } else if ((s.exit.phase === 'arriving' || s.exit.phase === 'closing') && run.squad?.mates.length) {
    const { inside, total, down } = headcount(run, s);
    strip('SQUAD INSIDE', inside + '/' + total, inside / total, {
      below: true,
      tone: down ? red : inside === total ? ice : gold,
      position: down ? down + ' DOWN' : '',
    });
  } else if (guardianStrip(run)) return;
  else if (s.contract?.loss)
    strip('AIR LOSS', clock(s.contract.loss), s.contract.loss / 20, { below: true, tone: red });
  else if (s.contract?.clock)
    strip('GROWTH', clock(s.contract.clock), 1 - s.contract.phase / 4, { below: true, tone: gold });
  else if (s.incident?.age !== undefined && !s.incident.spent && !s.incident.isolated) {
    const left = Math.max(0, 12 - s.incident.age);
    strip(
      { wreck: 'FLOODING', cave: 'FALLING ROCK', derelict: 'PRESSURE LOSS' }[plan.site],
      left > 0 ? clock(left) : 'HELD',
      1 - left / 12,
      { below: true, tone: red, position: 'INTAKE' },
    );
  } else {
    const line = s.returnLine;
    if (line && !line.cleared && s.exit.phase === 'ready') {
      const event = front(line);
      if (event && event.in <= 6) {
        strip('GROWTH', clock(event.in), 1 - event.in / 6, {
          below: true,
          tone: red,
          position: event.at.toUpperCase(),
        });
        return;
      }
      if (failureLevel(s) > 0.75) {
        strip('REACTOR OFFLINE', 'PURGE', 1, { below: true, tone: gold, position: 'Relay or freight' });
        return;
      }
    }
    // While the relay owns the upper clock, show the remaining circuit
    // work even if someone has pinned the breaker above the relay.
    const other = s.charge === null ? goals[1] : goals.find((entry) => entry.goal === 'panel');
    if (!other) return;
    const label =
      other.goal === 'release' || other.goal === 'exit'
        ? 'EXTRACT'
        : other.goal === 'box'
          ? 'RECORDER'
          : other.goal === 'case'
            ? 'WEAPON CASE'
            : taskName(other, plan, s)[2];
    strip(other.id + 1 + '   ' + label, 'CODEX', 1, { below: true, tone: ice });
  }
}

export function shiftHint(run: On, use: string): Prompt | undefined {
  const s = run.expedition,
    plan = field?.shift;
  // A fallen soldier has no order to carry out while the squad chooses who fights on.
  if (!s || s.outcome || !plan || run.squad?.fall) return;
  const escape = wayHint(run, s.exit);
  // The latch can be the only way to make the last call. Preserve the hold bar
  // there, but never put a pickup or a combat prompt above the boarding warning.
  const latch = s.use?.does === 'release' || (s.use?.does === 'site' && s.contract?.offered === 33);
  if (escape && !latch && s.use?.does !== 'drain') return escape;
  if (s.use) {
    const { does, held, seconds } = s.use;
    let action =
      does === 'take'
        ? takes(run.p, s.finds)
        : does === 'site'
          ? contractAction(s.contract?.offered ?? 0)
          : does === 'panel'
            ? s.incident?.job === 1
              ? 'Power freight door'
              : s.incident?.job === 2
                ? 'Close breaker'
                : 'Isolate damaged line'
            : verbs[does];
    if (does === 'take' && s.finds.some((find) => find.target && sealed(find))) return [action];
    if (does === 'drain' && run.squad?.mates.length) action = 'Purge · Hold both switches to speed up';
    if (does === 'call' && run.squad?.mates.length) {
      const { inside, total } = headcount(run, s);
      action += ' · ' + inside + '/' + total + ' in ring';
    }
    return [use + '   Hold · ' + action, { progress: held / seconds }];
  }
  if (s.warning && far(run, s.warning) < 16) {
    const cue = breachCue(run, s.warning);
    if (!cue.guard && !s.warning.guardian && s.charge !== null && relayGuard(run, plan.relay, s) === 'self')
      return ['Hold the relay or move to block the breach'];
    return [cue.hint];
  }
  const working = s.exit.phase === 'locked' || s.exit.phase === 'ready';
  if (working && s.contract && (s.contract.action === 3 || s.contract.loss > 0)) return [contractHint(s.contract)];
  if (s.charge !== null && far(run, plan.relay) < 15) {
    const guard = relayGuard(run, plan.relay, s);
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
    if (door.kind === 'relay' && s.incident?.spent && !s.incident.intake)
      return ['The intake sealed. Follow the open passage.'];
    if (s.contract) {
      if (door.kind === 'release' && s.powered && !s.shortcut)
        return ['Use the switch inside to open the freight door'];
      continue;
    }
    if (door.kind === 'relay' && s.incident && !s.incident.intake) {
      if (s.incident.job === 1) return ['Enter through freight and copy the roll first.'];
      if (s.powered) return ['Close the breaker to release this door.'];
    }
    if (door.kind === 'release' && !s.shortcut && s.incident?.job === 1)
      return ['Power the freight door at the circuit box.'];
    if (door.kind === 'release' && !s.shortcut && s.incident?.job === 3 && s.recovered && s.exit.phase === 'locked')
      return ['Send the names from freight to open the door.'];
    if (door.kind === 'release' && !s.shortcut) return ['Use the switch inside to open the freight door'];
    if (door.kind === 'relay' && !s.powered && !s.incident?.intake)
      return ['Restore power at the relay to unlock this door'];
    if (door.kind === 'roll' && !s.recovered) return ['Copy the crew roll to unlock this door'];
  }
  if ((s.exit.phase === 'ready' || s.exit.phase === 'arriving') && far(run, plan.box) < 9 && weaponCase(s))
    return ['The weapon case by the recorder is unlocked'];
  return undefined;
}

const jobs: Record<string, readonly [string, string, string]> = {
  panel: ['Circuit box', 'Isolate line', 'ISOLATE LINE'],
  relay: ['Relay', 'Restore power', 'START RELAY'],
  roll: ['Crew roll', 'Copy names', 'CREW ROLL'],
  box: ['Recorder', 'Unlock case', 'PLAY RECORDING'],
  case: ['Weapon case', 'Inspect weapon', 'INSPECT WEAPON'],
  release: ['Freight door', 'Open shortcut', 'OPEN SHORTCUT'],
  exit: ['Entry pad', 'Call transmat', 'CALL TRANSMAT'],
};
function taskName(task: Task, plan: ExpeditionPlan, state: ExpeditionState): readonly [string, string, string] {
  if (state.contract && ['contract', 'alternative', 'rescue'].includes(task.goal)) {
    const c = state.contract;
    const action = contractAction(task.goal === 'rescue' ? 32 : task.goal === 'alternative' ? c.alternative : c.action);
    return [action, task.goal === 'rescue' ? 'Optional' : contractNames[c.kind]!, action.toUpperCase()];
  }
  if (task.goal === 'panel') {
    if (state.incident?.job === 1) return ['Circuit box', 'Power door', 'POWER FREIGHT'];
    if (state.incident?.job === 2) return ['Circuit box', 'Close breaker', 'CLOSE BREAKER'];
  }
  if (task.goal === 'send')
    return task.at === plan.relay
      ? ['Relay', 'Send names', 'RELAY TRANSMITTER']
      : ['Freight', 'Send names', 'FREIGHT TRANSMITTER'];
  return jobs[task.goal]!;
}

// The watch covers both clocks. Keep the shutter warning on its own
// countdown until the safety catch releases or the passage seals.
function intakeReport(c: ExpeditionState['incident']) {
  if (c?.age === undefined || c.isolated) return '';
  if (c.spent) return c.intake ? '' : 'The intake sealed. Freight is open.';
  const left = 12 - c.age;
  return left > 0 ? 'Intake may seal in ' + clock(left) + '.' : 'Keep clear of the intake. Freight is open.';
}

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
  const guard = s.charge !== null && relayGuard(run, plan.relay, s);
  const ring = guard === 'self' ? 'Hold the ring' : guard ? 'Cover ally' : 'Step in';
  const relayAction =
    s.charge === null
      ? use + '   Hold to start the relay.'
      : guard
        ? (guard === 'self' ? 'Hold the ring' : 'Cover your squadmate') + ' · ' + clock(s.charge)
        : 'Step into the ring to resume the paused relay.';
  const list = goals.map((task) => {
    const { goal, at, id } = task;
    const [title, hint] = taskName(task, plan, s);
    return stop(run, at, title, goal === 'relay' && s.charge !== null ? ring : hint, { mark: id + 1 });
  });
  const c = s.incident;
  const first = goals[0]!;
  const alert = s.warning;
  if (alert?.guardian) {
    return [
      alert.guardian.toUpperCase(),
      list,
      breachCue(run, alert).hint,
      alert.alone ? 'Keep the breach in sight until it seals.' : 'Seal both breaches to stop the boss.',
    ];
  }
  if (s.contract) {
    const job = s.contract;
    const urgent = job.loss > 0 || c?.spent ? '' : intakeReport(c);
    const hint = urgent || contractHint(job, first.goal);
    return [contractNames[job.kind]!, list, taskName(first, plan, s)[0], hint];
  }
  if (c?.job === 1 && !s.recovered)
    return [
      'Cold start',
      list,
      c.isolated ? 'Go through freight and copy the crew roll.' : use + '   Power the freight door at the circuit box.',
      'Copy the names before starting the relay.',
    ];
  if (c?.job === 2 && !c.isolated) {
    return [
      'Split feed',
      list,
      first.goal === 'relay' ? relayAction : use + '   Close the breaker.',
      s.powered
        ? 'The relay is ready.'
        : run.squad?.mates.length
          ? 'The squad can work both ends at once.'
          : 'Finish both in either order.',
    ];
  }
  if (c?.job === 3 && s.recovered && s.exit.phase === 'locked')
    return [
      'Second copy',
      list,
      use + (first.at === plan.relay ? '   Send from the relay.' : '   Send from freight.'),
      intakeReport(c) || 'Either transmitter can send the names.',
    ];
  if (first.goal === 'panel')
    return ['Circuit box', list, use + '   Isolate the damaged line.', 'The intake stays open after the copy.'];
  if (!s.powered)
    return [
      'The Last Shift',
      list,
      relayAction,
      c?.panel && !c.isolated
        ? 'Isolate the line to keep the intake open.'
        : 'Stand in the red circle to seal the breach.',
    ];
  if (!s.recovered)
    return [
      'Power restored',
      list,
      use + '   Hold to copy the crew roll.',
      s.shortcut
        ? 'The freight door is open.'
        : c?.panel && !c.isolated
          ? 'Isolate the line first to prevent a failure.'
          : 'Open freight from inside for supplies.',
    ];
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
    (c?.spent ? '' : intakeReport(c)) ||
      foundLine(s) ||
      (freight ? 'Open the freight door for a shortcut and supplies.' : 'Call the transmat at the entry pad.'),
  ];
}
