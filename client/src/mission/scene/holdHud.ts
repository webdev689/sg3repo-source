// What the player is told of a mission to hold a place: its clock, the machine and the gates, where to go, and what
// use does here.
import type { MotorState } from '../../rules/vehicles.ts';
import type { HoldGate, HoldState } from '../../rules/operation.ts';
import type { Waypoint } from './compass.ts';
import { C } from '../arms/painter.ts';
import { gold, ice, rect, red, text, white } from './draw.ts';
import { foundLine, takes } from './finds.ts';
import { strip, stripRow } from './strip.ts';
import type { Orders } from './watchOrders.ts';
import { clock, far, pin, stop, wayHint, wayOrders, wayStrip, type Place, type Prompt } from './wayHud.ts';

/** What of a run is read here: the page's own, or the rules' as it comes. */
type Holding = Pick<MotorState, 'ride'> & { readonly p: Place; readonly hold?: HoldState | undefined };
type Held = Holding & { readonly hold: HoldState };

/** Seconds a gate a wave was called at stays marked. */
const marked = 12;
/** How near the machine a player no longer needs to be pointed at it, metres. */
const beside = 9;

/** Whether something was at the machine a moment ago. */
export const struck = ({ struck: at }: HoldState['core'], t: number) => at !== null && t - at < 3;

const holding = (run: Holding): run is Held => !!run.hold;
export const pressed = ({ t }: HoldState, { called, struck: at, bars }: HoldGate) =>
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
  const { hold } = run,
    { attacked, open } = gates(run);
  const pins = attacked.slice(0, 2).map((gate) => pin(run, gate, false, { threat: 'contact' }));
  if (hold.exit.phase !== 'locked') pins.push(pin(run, hold.exit, true));
  else {
    if (open[0] && !pins.length) pins.push(pin(run, open[0], false));
    if (far(run, hold.core) > beside) pins.push(pin(run, hold.core, !!hold.fort?.outage || struck(hold.core, hold.t)));
  }
  return pins;
}

const healthOf = (core: HoldState['core']) => Math.ceil((core.hp / core.full) * 100);

/** The clock under the compass, and below it how the machine and the inner gates stand. */
export function holdStrips(run: Holding) {
  if (!holding(run) || run.hold.outcome) return;
  const { phase, clock: left, span, exit, core, gates: all, t } = run.hold;
  if (phase === 'done') return wayStrip(run, exit, 'DEFENSE DONE');
  const fort = run.hold.fort;
  const label = fort?.outage
    ? 'POWER LOST'
    : phase === 'ready'
      ? fort?.power === 'standby'
        ? 'ROUTE POWER'
        : 'SET UP / FIRST WAVE'
      : 'HOLD FOR';
  strip(
    label,
    clock(left),
    1 - left / span,
    fort?.outage
      ? { position: 'RESET ' + clock(fort.outage), tone: red }
      : fort
        ? { position: fort.kits + (fort.kits === 1 ? ' KIT' : ' KITS') }
        : {},
  );
  const inner = all.filter((gate) => gate.inner),
    shut = inner.filter(({ bars }) => bars === 'shut').length,
    hit = struck(core, t),
    health = healthOf(core),
    tone = hit || health < 30 ? red : health < 65 ? gold : ice;
  stripRow(98, 55, 16, () => {
    rect(0, 3, 1, 10, C.lip);
    text(hit ? 'MACHINE HIT' : 'MACHINE', -90, 10.5, 8.5, hit ? red : C.cloud, 'left', 'Space');
    text(health + '%', -6, 10.5, 9.5, tone, 'right');
    rect(-90, 12.5, 84, 2, C.steel);
    rect(-90, 12.5, 84 * (core.hp / core.full), 2, tone);
    text('GATES SHUT', 7, 10.5, 8.5, C.cloud, 'left', 'Space');
    text(shut + '/' + inner.length, 91, 10.5, 9.5, white, 'right');
    for (let n = 0; n < inner.length; n++) {
      const stride = 86 / inner.length;
      rect(7 + stride * n, 12.5, stride - 2, 2, n < shut ? ice : C.steel);
    }
  });
}

const does = {
  open: 'Open gate',
  shut: 'Shut gate',
  call: 'Call transmat',
  shield: 'Power machine shield · gates off',
  grid: 'Power all gates · shield off',
  brace: 'Reinforce gate · 1 kit',
  repair: 'Repair gate · 1 kit',
  rebuild: 'Rebuild open gate · 1 kit',
  patch: 'Repair machine · 1 kit',
  reset: 'Reset breaker · no kit needed',
} as const;

function powerLine({ fort }: HoldState) {
  if (!fort) return '';
  if (fort.outage) return 'Repairs offline · machine takes 30% more damage';
  const power = {
    standby: 'Shield at machine or power at gate ends.',
    machine: 'Machine shield on',
    gates: 'Gate grid on',
    both: 'Expedition power · both circuits on',
  };
  if (fort.power === 'standby') return power.standby;
  return power[fort.power] + ' · ' + fort.kits + (fort.kits === 1 ? ' kit' : ' kits');
}

/** What to press here, as `hint` takes it. */
export function holdHint(run: Holding, use: string): Prompt | undefined {
  if (!holding(run) || run.hold.outcome) return;
  const { use: offer, exit, finds } = run.hold;
  if (offer) {
    const what = offer.does === 'take' ? takes(run.p, finds) : does[offer.does];
    return [`${use}   Hold · ${what}`, { progress: offer.held / offer.seconds }];
  }
  return wayHint(run, exit);
}

/** The wrist's tasks. */
export function holdOrders(run: Holding, use: string): Orders {
  if (!holding(run)) return ['', [], '', ''];
  const { hold } = run,
    { attacked, open } = gates(run),
    found = foundLine(hold);
  if (hold.exit.phase !== 'locked') return wayOrders(run, hold.exit, use);
  const machine = stop(run, hold.core, 'Machine', healthOf(hold.core) + '% left');
  if (hold.fort?.outage)
    return [
      'Power lost · ' + clock(hold.fort.outage),
      [machine],
      run.ride ? 'Get out to reset the breaker.' : `${use}   Reset the breaker at the machine`,
      powerLine(hold),
    ];
  if (hold.phase === 'ready')
    return [
      'Set up',
      [...open.slice(0, 1).map((gate) => stop(run, gate, gate.inner ? 'Inner gate' : 'Outer gate', 'Open')), machine],
      run.ride
        ? 'Get out to shut a gate.'
        : hold.fort
          ? `${use}   Center to shut · ends to reinforce`
          : `${use}   Hold at a gate to shut it`,
      found || powerLine(hold) || 'Gates stop enemies, not shots.',
    ];
  return [
    'Protect the machine',
    [
      ...attacked.slice(0, 1).map((gate) => stop(run, gate, gate.inner ? 'Inner gate' : 'Outer gate', 'Under attack')),
      machine,
    ],
    hold.fort?.kits && !run.ride
      ? `${use}   Repair at gate ends or the machine`
      : 'Fall back to the inner gates if the wall is lost.',
    found || powerLine(hold),
  ];
}
