// What the player is told of a mission to hold a place: its clock, the machine and the gates, where to go, and what
// use does here. The words are stand-ins.
import type { HoldGate, HoldState } from '../../rules/operation.ts';
import type { Waypoint } from './compass.ts';
import { ctx, edge } from './frame.ts';
import { gold, ice, rect, red, text, white } from './draw.ts';
import { strip } from './strip.ts';
import type { PromptLook } from './prompt.ts';
import type { Orders, Stop } from './watchOrders.ts';

/** What of a run is read here: the page's own, or the rules' as it comes. */
type Holding = { readonly p: Place; readonly hold?: HoldState | undefined };
type Held = { readonly p: Place; readonly hold: HoldState };
type Place = { readonly x: number; readonly z: number };

/** Seconds a gate a wave was called at stays marked. */
const marked = 12;
/** How near the machine a player no longer needs to be pointed at it, metres. */
const beside = 9;

/** Whether something was at the machine a moment ago. */
export const struck = ({ struck: at }: HoldState['core'], t: number) => at !== null && t - at < 3;

const holding = (run: Holding): run is Held => !!run.hold;
const far = ({ p }: Holding, { x, z }: Place) => Math.hypot(x - p.x, z - p.z);
const pressed = ({ t }: HoldState, { called, struck: at, bars }: HoldGate) =>
  (called !== null && t - called < marked) || (bars === 'shut' && at !== null && t - at < 1.5);

/** The gates that need the player, the nearest first: those under attack, or while there is time, those still open. */
function gates(run: Held) {
  const { hold } = run,
    near = (a: HoldGate, b: HoldGate) => far(run, a) - far(run, b);
  return {
    attacked: hold.gates.filter((gate) => pressed(hold, gate)).sort(near),
    open: hold.phase === 'ready' ? hold.gates.filter(({ bars }) => bars === 'open').sort(near) : [],
  };
}

/** Where the compass points: the gates attacked, then the one place to be. */
export function holdPins(run: Holding): Waypoint[] {
  if (!holding(run) || run.hold.outcome) return [];
  const { hold, p } = run,
    { attacked, open } = gates(run);
  const pin = (to: Place, focus: boolean, threat?: 'contact'): Waypoint => ({
    id: 0,
    focus,
    bearing: Math.atan2(to.x - p.x, p.z - to.z),
    distance: Math.ceil(far(run, to)),
    progress: 0,
    ...(threat && { threat }),
  });
  const pins = attacked.slice(0, 2).map((gate) => pin(gate, false, 'contact'));
  if (hold.exit.phase !== 'locked') pins.push(pin(hold.exit, true));
  else {
    if (open[0] && !pins.length) pins.push(pin(open[0], false));
    if (far(run, hold.core) > beside) pins.push(pin(hold.core, struck(hold.core, hold.t)));
  }
  return pins;
}

const clock = (seconds: number) => {
  const whole = Math.ceil(seconds);
  return whole < 100 ? `${whole} S` : `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

/** The clock under the compass, and below it how the machine and the inner gates stand. */
export function holdStrips({ phase, clock: left, span, exit, core, gates: all, outcome }: HoldState) {
  if (outcome) return;
  if (phase === 'ready') strip('SET UP / FIRST WAVE', clock(left), 1 - left / span);
  else if (phase === 'held') strip('HOLD FOR', clock(left), 1 - left / span);
  else if (exit.phase === 'arriving') strip('TRANSMAT ARRIVES', clock(exit.clock), 1 - exit.clock / exit.span);
  else if (exit.phase === 'closing') strip('TRANSMAT LEAVES', clock(exit.clock), 1 - exit.clock / exit.span);
  else strip('PLACE HELD / CALL TRANSMAT', '', 1);
  // Its work done, neither the machine nor its gates matter any more.
  if (phase === 'done') return;
  const inner = all.filter((gate) => gate.inner),
    shut = inner.filter(({ bars }) => bars === 'shut').length,
    health = Math.ceil((core.hp / core.full) * 100);
  ctx.save();
  ctx.translate(384 + (edge.l + edge.r) * 0.5, edge.t + 55);
  rect(-98, 0, 196, 16, '#081320d9');
  text('MACHINE', -91, 11, 9, ice);
  text(health + '%', -34, 11, 9, health < 30 ? red : health < 65 ? gold : white, 'left', 'Space');
  text('GATES SHUT', 74, 11, 9, ice, 'right');
  text(shut + '/' + inner.length, 92, 11, 9, white, 'right', 'Space');
  ctx.restore();
}

const does = { open: 'Open gate', shut: 'Shut gate', call: 'Call transmat' } as const;

/** What to press here, as `hint` takes it. */
export function holdHint(run: Holding, use: string): [string, Pick<PromptLook, 'progress'>?] | undefined {
  if (!holding(run) || run.hold.outcome) return;
  const { use: offer, exit } = run.hold;
  if (offer) return [`${use}   Hold · ${does[offer.does]}`, { progress: offer.held / offer.seconds }];
  if (exit.phase === 'closing' && far(run, exit) > exit.radius) return ['Get inside the ring'];
  return;
}

/** The wrist's tasks. */
export function holdOrders(run: Holding, use: string): Orders {
  if (!holding(run)) return ['', [], '', ''];
  const { hold } = run,
    { attacked, open } = gates(run);
  const stop = (to: Place, title: string, hint: string, hostile = false): Stop => ({
    x: to.x,
    z: to.z,
    title,
    hint,
    done: false,
    path: [[to.x, to.z]],
    distance: far(run, to),
    ...(hostile && { hostile }),
  });
  if (hold.exit.phase !== 'locked') {
    const called = hold.exit.phase !== 'ready';
    return [
      'Get out',
      [stop(hold.exit, 'Transmat', called ? 'Called' : 'Ready to call')],
      called ? 'Be inside the ring when it leaves.' : `${use}   Call it from the pad`,
      called ? 'It leaves whether or not you are there.' : '',
    ];
  }
  const machine = stop(hold.core, 'Machine', Math.ceil((hold.core.hp / hold.core.full) * 100) + '% left');
  if (hold.phase === 'ready')
    return [
      'Set up',
      [...open.slice(0, 1).map((gate) => stop(gate, gate.inner ? 'Inner gate' : 'Outer gate', 'Open')), machine],
      `${use}   Hold at a gate to shut it`,
      'Bars stop bodies, not rounds.',
    ];
  return [
    'Protect the machine',
    [
      ...attacked.slice(0, 1).map((gate) => stop(gate, gate.inner ? 'Inner gate' : 'Outer gate', 'Under attack')),
      machine,
    ],
    'Fall back to the inner gates if the wall is lost.',
    '',
  ];
}
