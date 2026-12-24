// What the player is told of their squad on a mission: who is with them and how each is, the four orders behind the
// Squad tab, who needs them and where, what use does for whoever lies in reach, and what a fallen player waits for.
// It keeps to the left edge under the player's own plate, as the vessel's calls keep to the right. The words are
// stand-ins.
import { memberIdentity } from '../../platform/fieldIdentity.ts';
import type { Fall, SquadLine, SquadOrder, SquadState } from '../../rules/squad.ts';
import { keycap, type InputMode } from '../arms/hud.ts';
import { C, clamp, type Signal } from '../arms/painter.ts';
import { pairedAction, reviveSeconds } from '../recovery.ts';
import type { Run } from '../run.ts';
import { stance } from '../squad.ts';
import { ctx, edge, g, near } from './frame.ts';
import { fieldPen } from './gear.ts';
import { relief } from './level.ts';
import { chevron } from './quickOrbitals.ts';
import type { Edges } from './screen.ts';
import { pin, type Prompt, type Seen } from './wayHud.ts';

export const squadTint = '#86d8cc';
export const orders = ['FOLLOW', 'HOLD POSITION', 'REGROUP', 'REVIVE'] as const;
const words: Record<SquadOrder, string> = { follow: 'FOLLOW', hold: 'HOLD', regroup: 'REGROUP' };
const barks: Record<SquadLine, string> = {
  follow: 'With you.',
  hold: 'Holding here.',
  regroup: 'Coming to you.',
  reviving: 'Hold on, I have you.',
  carrying: 'I have them. Moving.',
  up: 'Back on my feet.',
  down: 'I am down!',
};
/** Seconds a line one of them says is shown, as the rules keep it. */
const says = 2.4;
const buttons = ['A', 'B', 'X', 'Y'];

type Party = Pick<Run, 'squad' | 'members'> & { readonly dead: number | boolean };
/** The soldiers beside the player, on a mission they were not sent on alone. */
const party = ({ squad, dead }: Party) => (squad?.mates.length && !dead ? squad : undefined);

export const callOf = ({ members }: Party, slot: number) => {
  const member = members?.[slot];
  return member ? memberIdentity(member).call : 'Pad ' + (slot + 1);
};

/** With no revive left and their own soldier down, whom the player can go on as. */
export function successors(squad: SquadState | undefined) {
  return squad?.fall && !squad.charges ? squad.mates.filter(({ fall, out }) => !fall && !out) : [];
}

/** Whether the player has anybody to give an order to, and the breath to give it. */
export const commands = (run: Party) => !!party(run) && !run.squad!.fall;

const row = 15,
  wide = 210;
/** Where each part of the squad's block sits. */
export function squadLayout(e: Edges, touch: boolean, mates: number) {
  const left = 13 + e.l,
    top = 76 + e.t,
    tab = top + mates * row + 2,
    height = touch ? 29 : 23,
    stride = touch ? 31 : 25;
  return { left, top, tab, height, list: tab + height + 2, stride, half: (wide - 2) / 2, width: wide };
}

/** Where a fallen player chooses whom to go on as. */
function choice(e: Edges, touch: boolean) {
  const width = 232,
    stride = touch ? 34 : 26;
  return { left: Math.round(384 + e.x - width / 2), top: 248 + e.y, width, stride };
}

/** What a press at a place is for: the tab, or the place in the list of the order or the soldier under it. */
export function squadHit(
  run: Party,
  e: Edges,
  x: number,
  y: number,
  touch: boolean,
  open: boolean,
): number | 'tab' | null {
  const squad = party(run);
  if (!squad) return null;
  const heirs = successors(squad);
  if (heirs.length) {
    const { left, top, width, stride } = choice(e, touch),
      at = Math.floor((y - top) / stride);
    return x >= left && x < left + width && heirs[at] ? at : null;
  }
  if (!commands(run)) return null;
  const { left, tab, height, list, stride, half } = squadLayout(e, touch, squad.mates.length);
  if (x < left || x >= left + wide) return null;
  if (y >= tab && y < tab + height) return x < left + half ? 'tab' : null;
  const at = Math.floor((y - list) / stride) * 2 + Number(x >= left + half + 1);
  return open && y >= list && y < list + 2 * stride ? at : null;
}

/** How one of them is, in a word or two. */
function state(fall: Fall | null, { order, errand, mending, out }: SquadState['mates'][number]) {
  if (out) return 'SAFE';
  if (fall) return fall.state === 'down' || fall.state === 'revive' ? 'DOWN' : 'CARRIED';
  if (errand !== null) return 'TO AID';
  return mending === null ? words[order] : 'HEALING';
}

const emblem = ['.##...##.', '.##...##.', '.........', '####.####', '####.####', '####.####'];
const cross = ['.##.', '.##.', '####', '####', '.##.', '.##.'];

/** The squad's rows, the tab and its orders. */
export function drawSquad(signal: Signal, run: Run, mode: InputMode, open: boolean) {
  const squad = party(run);
  if (!squad) return;
  const touch = mode === 'touch',
    pen = fieldPen(ctx, signal),
    { box, text, bevel, mask } = pen,
    at = squadLayout(edge, touch, squad.mates.length);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const { said } = squad;
  squad.mates.forEach((mate, i) => {
    const y = at.top + i * row,
      { slot, p, fall } = mate;
    const tint = fall ? C.blood : squadTint,
      pointed = squad.pointed === slot && !squad.fall;
    bevel(at.left, y, wide, row - 1, 3, pointed ? C.ice : C.ink, C.glass);
    box(at.left + 2, y + 3, 2, row - 7, tint);
    text(callOf(run, slot).slice(0, 11), at.left + 8, y + 4, pointed ? C.hot : C.ice);
    if (said?.slot === slot && run.t - said.born < says) {
      ctx.font = '9px Space, sans-serif';
      [ctx.textAlign, ctx.textBaseline, ctx.fillStyle] = ['left', 'alphabetic', C.hot];
      ctx.fillText(barks[said.what], at.left + 80, y + 10, wide - 86);
      return;
    }
    const helped = fall?.state === 'revive';
    box(at.left + 80, y + 5, 72, 4, '#3a2a2c');
    box(at.left + 80, y + 5, 72 * clamp(helped ? fall.age / reviveSeconds : p.hp / 100), 4, helped ? C.teal : C.blood);
    text(state(fall, mate), at.left + wide - 5, y + 4, fall ? C.warn : C.cloud, 1, 1);
  });
  // The revives are everyone's together, so they stand beside the tab and by nobody's name.
  const { left, tab, height, half } = at,
    beside = left + half + 2,
    mid = tab + Math.floor(height / 2);
  bevel(beside, tab, half, height, 4, C.ink, C.glass, true);
  mask(beside + 8, mid - 3, cross, squad.charges ? C.teal : C.warn);
  text('REVIVES', beside + 17, mid - 3, C.cloud);
  text(String(squad.charges), beside + half - 7, mid - 3, squad.charges ? C.ice : C.warn, 1, 1);
  if (!squad.fall) {
    const whom = squad.pointed === null ? 'TO ALL' : 'TO ' + callOf(run, squad.pointed).slice(0, 8);
    bevel(left, tab, half, height, 4, C.ink, open ? '#112733f5' : C.glass, true);
    box(left + 6, tab + 1, 25, 1, squadTint);
    mask(left + 7, mid - 3, emblem, squadTint);
    text(open ? whom : 'SQUAD', left + 21, mid - 3, C.ice);
    if (touch) mask(left + half - 17, mid - 1, chevron(open), squadTint);
    else keycap(pen, mode === 'pad' ? '↓' : 'T', left + half - 19, mid - 5, squadTint);
    if (open)
      orders.forEach((name, i) => {
        const x = left + (i % 2) * (half + 2),
          y = at.list + (i >> 1) * at.stride,
          tall = at.stride - 2,
          line = y + Math.floor(tall / 2);
        const able = i < 3 || squad.mates.some(({ fall }) => fall);
        bevel(x, y, half, tall, 3, C.ink, '#091420f5');
        box(x + 1, y + 4, 1, tall - 8, able ? squadTint : C.blue);
        if (!touch)
          keycap(pen, mode === 'pad' ? buttons[i]! : String(i + 1), x + 4, line - 5, able ? C.ice : C.blue, 13);
        text(name, x + (touch ? 9 : 21), line - 3, able ? C.ice : C.blue);
      });
  }
  ctx.restore();
}

/** Each of them named over their head, and whoever is down marked wherever the player looks. */
export function drawMates(run: Run, mark: (x: number, y: number, z: number, color: string) => void) {
  const squad = party(run);
  if (!squad || squad.fall) return;
  for (const { slot, p, fall, out } of squad.mates) {
    if (out || fall?.by === squad.me || pairedAction(fall?.state)) continue;
    const land = relief(p.x, p.z),
      ground = Math.max(land, p.motion?.height ?? land);
    if (fall?.by === null) mark(p.x, ground + 0.9, p.z, C.warn);
    const { x, y: head, depth } = g.project(p.x, ground + (fall ? 1.25 : 2.06), p.z);
    if (depth <= 0.4 || x < edge.l || x > 768 + edge.r || head < edge.t - 90 || head > 432 + edge.b) continue;
    // Clear of the compass and the clock under it, however near they stand.
    const y = Math.max(head, edge.t + (Math.abs(x - 384 - edge.x) < 130 ? 84 : 12));
    ctx.save();
    ctx.globalAlpha *= clamp(1.25 - near(p.x, p.z) / 90, 0.45, 1);
    ctx.font = '9px Space, sans-serif';
    [ctx.textAlign, ctx.textBaseline] = ['center', 'alphabetic'];
    [ctx.lineJoin, ctx.lineWidth, ctx.strokeStyle, ctx.fillStyle] = [
      'round',
      3,
      '#050911c9',
      fall ? C.warn : squadTint,
    ];
    const call = callOf(run, slot);
    ctx.strokeText(call, x, y);
    ctx.fillText(call, x, y);
    ctx.restore();
  }
}

/** Whoever is down and in nobody's hands, on the compass. */
export const squadPins = (run: Party & Seen) =>
  (party(run)?.mates ?? [])
    .filter(({ fall, out }) => fall && !out && fall.by === null)
    .map(({ p }) => pin(run, p, false, { aid: true }));

const does = { revive: 'Revive', carry: 'Carry', lower: 'Set down' } as const;

/** What use does for whoever lies in reach; or, for a fallen player, who is coming. */
export function squadHint(run: Party, use: string): Prompt | undefined {
  const squad = party(run);
  if (!squad) return;
  const { fall, aid, mates } = squad;
  if (fall) {
    if (successors(squad).length) return;
    const helper = mates.find(({ slot }) => slot === fall.by),
      coming = mates.find(({ errand, fall: theirs }) => errand === squad.me && !theirs);
    if (helper && fall.state === 'revive')
      return [callOf(run, helper.slot) + ' · Reviving you', { progress: clamp(fall.age / reviveSeconds) }];
    if (helper) return [callOf(run, helper.slot) + ' · Carrying you'];
    return [coming ? 'You are down · ' + callOf(run, coming.slot) + ' is coming' : 'You are down'];
  }
  if (!aid) return;
  const what = does[aid.does] + ' ' + callOf(run, aid.slot);
  return aid.seconds ? [`${use}   Hold · ${what}`, { progress: aid.held / aid.seconds }] : [`${use}   ${what}`];
}

/** Last Stand: the soldiers still standing, for the player to go on as one of them. */
export function drawSuccessors(signal: Signal, run: Run, mode: InputMode) {
  const heirs = successors(party(run));
  if (stance(run) !== 'down' || !heirs.length) return;
  const touch = mode === 'touch',
    pen = fieldPen(ctx, signal),
    { box, text, bevel } = pen,
    { left, top, width, stride } = choice(edge, touch),
    center = left + width / 2;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  [ctx.textAlign, ctx.textBaseline, ctx.lineJoin, ctx.lineWidth] = ['center', 'alphabetic', 'round', 4];
  ctx.strokeStyle = '#050911c9';
  for (const [line, font, y, ink] of [
    ['LAST STAND', '26px Barlow, sans-serif', top - 25, C.hot],
    ['Choose who fights on.', '12px Space, sans-serif', top - 9, C.ice],
  ] as const) {
    [ctx.font, ctx.fillStyle] = [font, ink];
    ctx.strokeText(line, center, y);
    ctx.fillText(line, center, y);
  }
  heirs.forEach(({ slot, p, armory }, i) => {
    const y = top + i * stride,
      tall = stride - 2,
      mid = y + Math.floor(tall / 2);
    bevel(left, y, width, tall, 4, C.ink, '#091420f5', true);
    box(left + 6, y + 1, 25, 1, squadTint);
    if (!touch) keycap(pen, mode === 'pad' ? buttons[i]! : String(i + 1), left + 7, mid - 5, C.ice);
    const x = left + (touch ? 12 : 28);
    text(callOf(run, slot).slice(0, 11), x, mid - 7, C.ice);
    text(armory.weapon.slice(0, 18), x, mid + 2, C.blue);
    box(left + width - 77, mid - 2, 70, 4, '#3a2a2c');
    box(left + width - 77, mid - 2, 70 * clamp(p.hp / 100), 4, C.blood);
  });
  ctx.restore();
}
