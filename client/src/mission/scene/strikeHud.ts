// The readout of the strikes a commander calls: a strip that says what each is doing and shows the vessel it comes
// from, marks over who it can reach, a tag on the spot, the way out of it, and what it did.
import { fieldMotion } from '../hudMotion.ts';
import { fleetImpact } from './battleOrders.ts';
import { exposed } from '../ordnance/observer.ts';
import { PIECE, strikes } from '../ordnance/clock.ts';
import { C } from '../arms/painter.ts';
import { vesselName } from '../../platform/vesselName.ts';
import type { StrikeWork } from '../../rules/ordnance.ts';
import { REACH } from '../ordnance/warnings.ts';
import { vesselOver } from '../ordnance/sky.ts';
import { bracketSize } from '../mount.ts';
import type { VehicleState } from '../../rules/vehicles.ts';
import type { Host } from '../run.ts';
import { white, rect, text } from './draw.ts';
import { ctx, edge, field, g, near, prefs, profile, run } from './frame.ts';
import { callPlate, drawDeployment } from './deploymentHud.ts';
import { atan2, clamp, max, min, sin } from './shared.ts';
import { soil } from './level.ts';
import { biggest, fireMission, strikeCue, strikeResult, wayOut, within } from './strikeCue.ts';
import { bodyOf, vesselPicture } from './strikeScene.ts';

const { gold, warn: red, teal: ice, ink } = C;

/** Whether the caller has a strike to show, from targeting through its result. */
export const strikesRead = (): boolean =>
  strikes(run.support?.flight?.slot ?? 0) ||
  strikes(run.support?.selected ?? 0) ||
  !!run.works?.some(({ anothers }) => !anothers);
/** The strikes the player called, and not another of the Company. */
const own = (): readonly StrikeWork[] => (run.works ?? []).filter(({ anothers }) => !anothers);

/** The vessel is shown for what comes from it, and the piece's own mark for what the jet flies. */
function strip(): void {
  const works = own();
  const cue = strikeCue(run.support ? { support: run.support, works } : { works });
  if (!cue) return;
  drawDeployment({
    ...cue,
    tone: cue.tone === 'red' ? red : gold,
    vessel: cue.slot >= PIECE.beam ? vesselPicture() : null,
  });
}

/** A gold mark over the head of each enemy in reach; corners round the one it is after. */
function mark(e: Host | VehicleState, after: boolean): void {
  const { y, high } = 'frame' in e ? { y: e.y, high: bracketSize(e)[0] } : bodyOf(e);
  const top = g.project(e.x, y + high + 0.35, e.z);
  if (top.depth <= 0 || top.x < 8 || top.x > 760 + edge.r || top.y < 14 || top.y > 420 + edge.b) return;
  const s = clamp(98 / top.depth, 3.4, 8);
  const wedge = (grow: number, colour: string) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(top.x - s * 0.72 - grow, top.y - s - grow);
    ctx.lineTo(top.x + s * 0.72 + grow, top.y - s - grow);
    ctx.lineTo(top.x, top.y + grow * 1.6);
    ctx.fill();
  };
  if (!after) {
    wedge(1.5, ink);
    wedge(0, gold);
    return;
  }
  const foot = g.project(e.x, y, e.z);
  const tall = max(9, foot.y - top.y);
  const wide = 'frame' in e ? (tall * bracketSize(e)[1]) / high : tall * 0.42;
  const middle = top.y + tall / 2;
  const arm = min(6, wide * 0.5);
  for (const [colour, width] of [
    [ink, 3.2],
    [red, 1.6],
  ] as const) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        const [x, at] = [top.x + i * wide, middle + j * tall * 0.56];
        ctx.moveTo(x - i * arm, at);
        ctx.lineTo(x, at);
        ctx.lineTo(x, at - j * arm);
      }
    ctx.stroke();
  }
}

function marks(): void {
  const { selected = 0, target, flight } = run.support ?? {};
  if (!flight && target && (selected === PIECE.beam || selected === PIECE.railcannon)) {
    const reach = target.reach ?? REACH[selected]![1];
    const pick = selected === PIECE.railcannon ? biggest(run.host, target, reach, run.vehicles) : null;
    for (const foe of run.host) if (within(foe, target, reach)) mark(foe, foe === pick);
    if (pick && 'frame' in pick) mark(pick, true);
  }
  for (const { slot, target: id, foot, rounds } of run.works ?? []) {
    if (id === undefined || (slot === PIECE.railcannon ? !rounds?.length : !foot)) continue;
    const foe = run.host.find((one) => one.id === id && one.hp > 0);
    if (foe) mark(foe, true);
    else if (slot === PIECE.railcannon) {
      const car = run.vehicles?.find((one) => one.id === id && one.hostile && one.wrecked === null && one.hp > 0);
      if (car) mark(car, true);
    }
  }
}

/** How far off the spot is, over it; for the beam, whether something stands over it. */
function tag(open: boolean): void {
  const { selected = 0, target, flight } = run.support ?? {};
  const spot = flight && strikes(flight.slot) ? flight : strikes(selected) ? target : null;
  if (!spot) return;
  const at = g.project(spot.x, soil(spot.x, spot.z) + 0.4, spot.z);
  if (at.depth <= 0) return;
  const covered = 'covered' in spot;
  const said = covered ? 'COVER OVERHEAD' : Math.ceil(near(spot.x, spot.z)) + ' M';
  const wide = covered ? 92 : 44;
  const x = clamp(at.x, 60 + edge.l + wide / 2, 708 + edge.r - wide / 2);
  const y = clamp(at.y - 22, 88 + edge.t, 300 + edge.b);
  const tone = covered ? red : gold;
  const alpha = fieldMotion.marker('strike', !open && run.aim <= 0.5);
  if (!alpha) return;
  ctx.save();
  if (!covered) ctx.globalAlpha *= alpha;
  callPlate(x - wide / 2, y - 16, wide, 15, tone);
  text(said, x, y - 5.2, 9.5, white, 'center', covered ? 'Space' : 'DM');
  rect(x - 0.75, y, 1.5, 6, tone);
  ctx.restore();
}

/** The name of the vessel the squad came down from, under it, when the player looks up at it. */
function name(): void {
  const vessel = vesselPicture();
  if (!vessel || !g.strikes) return;
  const { keel } = vesselOver(g.strikes.view.eye);
  const at = g.project(...keel);
  const said = vesselName((field?.home ?? profile).intro).toUpperCase();
  const wide = said.length * 6.4 + 14;
  if (at.depth <= 0 || at.x < wide / 2 + 4 || at.x > 764 + edge.r - wide / 2 || at.y < 76 || at.y > 370 + edge.b)
    return;
  const room = min(at.x - wide / 2 - 4, 764 + edge.r - wide / 2 - at.x, at.y - 76, 370 + edge.b - at.y);
  ctx.save();
  ctx.globalAlpha *= fieldMotion.marker('vessel', true, room);
  callPlate(at.x - wide / 2, at.y, wide, 14, white);
  text(said, at.x + 1, at.y + 10.3, 9, white, 'center', 'Space');
  ctx.restore();
}

const plate = (said: string, y: number, tone: string) => {
  const wide = said.length * 7.6 + 24;
  callPlate(384 + edge.x - wide / 2, y, wide, 20, tone);
  text(said, 385 + edge.x, y + 14, 11.5, tone, 'center', 'Space');
};

/** Which way is out, while there is still time to take it. */
export function strikeDanger() {
  let out: [number, number] | null = null;
  const player = exposed(run);
  const crash = fleetImpact(run.conquest, player);
  let risk: { left: number; label: string } | undefined;
  if (crash?.danger) {
    risk = crash;
    out = [player.x - crash.x, player.z - crash.z];
    if (!out[0] && !out[1]) out = [sin(run.p.yaw), -Math.cos(run.p.yaw)];
  }
  for (const work of run.works ?? []) {
    const bearing = wayOut(work, player);
    if (!bearing) continue;
    const call = fireMission(work, player);
    if (risk && (!call || call.left >= risk.left)) continue;
    out = bearing;
    risk = call;
  }
  return out ? { heading: atan2(out[0], -out[1]) - run.p.yaw, risk } : undefined;
}

function escape(y: number): boolean {
  const danger = strikeDanger();
  if (!danger) return false;
  const { heading, risk } = danger;
  fieldMotion.forget('result');
  if (!risk && !prefs.steady && sin(run.t * 20) < -0.6) return true;
  plate(risk ? `GET CLEAR    ${risk.label}` : 'GET CLEAR', y, red);
  ctx.save();
  ctx.translate(384 + edge.x, y + 42);
  ctx.rotate(heading);
  for (const [colour, grow] of [
    [ink, 1.3],
    [red, 1],
  ] as const) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    for (const [x, at] of [
      [0, -12],
      [10, 6],
      [3.6, 6],
      [3.6, 13],
      [-3.6, 13],
      [-3.6, 6],
      [-10, 6],
    ] as const)
      ctx.lineTo(x * grow, at * grow);
    ctx.fill();
  }
  ctx.restore();
  return true;
}

/** What the player reads of a strike anyone called, over whatever else the strip says: who it is after, how far off the
 *  spot of their own is where theirs is `read`, and the way out of it. Says whether it tells them to get clear. */
export function strikeWarnings(read = false, open = false): boolean {
  marks();
  if (read) tag(open);
  name();
  return escape(high());
}
/** Under the lowest strip that hangs from the compass, which is drawn later and would cover it. The warning to turn
 *  back comes under this in its turn. */
const high = () => Math.min(98 + edge.t, run.returnToArea ? 109 + edge.y : Infinity);
// The escape arrow rotates 42 px below the plate's top, with an 18 px outline radius.
export const strikeBottom = () => high() + 42 + 18;

export function strikeHud(open: boolean, showStrip: boolean, warned: boolean): void {
  if (!warned && !open) {
    const result = strikeResult(own());
    if (result) fieldMotion.draw(ctx, 'result', () => plate(result.said, high(), result.hit ? gold : ice), -4);
  }
  if (showStrip) strip();
}
