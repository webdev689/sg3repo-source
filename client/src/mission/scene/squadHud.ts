import { unionSuffix } from '../../platform/unionTags.ts';
import { drawPilotGlyph } from '../../platform/pilotGlyph.ts';
import { fieldKeys } from '../../platform/keyBindings.ts';
import { aboveHull } from '../../rules/vehicles.ts';
// What the player is told of their squad on a mission: who is with them and how each is, the orders behind the
// Squad tab, who needs them and where, what use does for whoever lies in reach, and what a fallen player waits for.
// It keeps to the left edge under the player's own plate, as the vessel's calls keep to the right. The words are
// stand-ins.
import { CommanderLabels, type ProjectedCommander, squadTint } from '../commanderLabels.ts';
import { fieldMotion } from '../hudMotion.ts';
import { uiEnvelope } from '../../platform/uiMotion.ts';
import { memberIdentity } from '../../platform/fieldIdentity.ts';
import type { SquadLine, SquadOrder, SquadState } from '../../rules/squad.ts';
import { keycap, type InputMode } from '../arms/hud.ts';
import { C, clamp, type Signal } from '../arms/painter.ts';
import { pairedAction, reviveSeconds } from '../recovery.ts';
import type { Run } from '../run.ts';
import { activePilot, mateAt, stance } from '../squad.ts';
import { shotClearance } from './cameraClearance.ts';
import { companyMembers, ctx, edge, g, near, prefs, touchMode } from './frame.ts';
import { fieldPen } from './gear.ts';
import { relief } from './level.ts';
import { chevron } from './quickOrbitals.ts';
import type { Edges } from './screen.ts';
import { pin, type Prompt, type Seen } from './wayHud.ts';

export { squadTint };
/** The menu, touch targets and shortcuts share the same action order. */
export const squadChoices = [
  { act: 'follow', name: 'FOLLOW' },
  { act: 'holdPosition', name: 'HOLD POSITION' },
  { act: 'regroup', name: 'REGROUP' },
  { act: 'revive', name: 'REVIVE' },
  { act: 'moveHold', name: 'MOVE & HOLD' },
  { act: 'focusFire', name: 'FOCUS FIRE' },
  { act: 'requestSupport', name: 'SUPPORT' },
  { act: 'evacuate', name: 'CARRY' },
] as const;
const words: Record<SquadOrder, string> = { follow: 'FOLLOW', hold: 'HOLD', regroup: 'REGROUP' };
const barks: Record<SquadLine, string> = {
  follow: 'With you.',
  moving: 'Moving to your mark.',
  focus: 'Focusing fire.',
  support: 'Calling support.',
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

type Party = Pick<Run, 'squad' | 'members' | 'company' | 'returnToArea'> & {
  readonly conquest?: { readonly medics: readonly number[] } | undefined;
} & { readonly dead: number | boolean };
/** The soldiers beside the player, on a mission they were not sent on alone. */
const party = ({ squad, dead }: Party) => (squad?.mates.length && !dead ? squad : undefined);

type Mate = SquadState['mates'][number];
/** Whether another commander of the Company plays them now, or did until their page was gone. */
const commander = ({ seat }: Mate) => seat !== undefined;

const callsigns = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
// Keep only the current callsign per pad. Neither a clipped name nor its width carries any pilot identity.
const compactNames = new Map<number, { name: string; short: string }>();
const compactWidths = new Map<number, { words: string; width: number }>();

/** What the player calls a soldier: another commander by their own name, and a crew's by theirs. */
export const callOf = (run: Party, slot: number, compact = false, mate = mateAt(run, slot)) => {
  const { members, company } = run;
  const seat = mate?.seat;
  const pilot = mate && seat === undefined ? activePilot(company, mate) : undefined;
  const name = seat === undefined ? pilot?.name : company?.names[seat];
  if (name) {
    const known = seat === undefined ? pilot?.tag : company?.tags?.[seat];
    const tag = known === undefined ? unionSuffix(name) : /^[A-Z]{4}$/u.test(known) ? ' [' + known + ']' : '';
    if (tag && compact && name.length > 8) {
      const cached = compactNames.get(slot);
      if (cached?.name === name) return cached.short + tag;
      const letters = Array.from(callsigns.segment(name), (letter) => letter.segment);
      const short = letters.length > 8 ? letters.slice(0, 7).join('') + '…' : name;
      compactNames.set(slot, { name, short });
      return short + tag;
    }
    return name + tag;
  }
  const member = members?.[slot];
  return member ? memberIdentity(member).call : 'Pad ' + (slot + 1);
};

// The field pixel font has no brackets. Use the same face as squad radio for a tagged callsign.
function callsign(
  run: Party,
  slot: number,
  x: number,
  y: number,
  color: string,
  text: ReturnType<typeof fieldPen>['text'],
  to = false,
) {
  const mate = mateAt(run, slot);
  const label = callOf(run, slot, true, mate);
  const prefix = to ? 'TO ' : '';
  const ai = mate && activePilot(run.company, mate);
  // Keep the icon clear of the health bar and the order shortcut, including on a tagged name.
  if (!/ \[[A-Z]{4}\]$/u.test(label) && (!ai || label.length <= (to ? 4 : 9))) {
    const shown = prefix + label.slice(0, to ? 8 : 11);
    text(shown, x, y, color);
    if (ai) drawPilotGlyph(ctx, x + shown.length * 6 + 1, y - 3, 12);
    return;
  }
  ctx.save();
  ctx.font = '10px Barlow, sans-serif';
  [ctx.textAlign, ctx.textBaseline, ctx.fillStyle] = ['left', 'alphabetic', color];
  const width = (to ? 60 : 69) - (ai ? 14 : 0);
  const words = prefix + label;
  ctx.fillText(words, x, y + 7, width);
  if (ai) {
    let cached = compactWidths.get(slot);
    if (cached?.words !== words) {
      cached = { words, width: Math.ceil(ctx.measureText(words).width) };
      compactWidths.set(slot, cached);
    }
    drawPilotGlyph(ctx, x + Math.min(width, cached.width) + 2, y - 3, 12);
  }
  ctx.restore();
}

/** A visitor can deploy on our pad without a commander seat. Only our own recruits take orders. */
export function obeys(company: Party['company'], mate: Mate) {
  if (commander(mate)) return false;
  if (!company) return true;
  const { slot } = mate;
  return company.owners[slot] === company.seat && !company.relief?.includes(slot) && !company.airRoster?.[slot];
}

/** With no revive left and their own soldier down, whom the player can go on as. */
export function successors(squad: SquadState | undefined) {
  if (!squad?.fall || squad.charges) return [];
  // A standing human keeps the mission in the rescue phase, even with no charges.
  if (squad.mates.some((mate) => !mate.fall && commander(mate) && !mate.away)) return [];
  return squad.mates.filter((mate) => !mate.fall && !mate.out && !mate.restricted);
}

/** Whether the player has anybody to give an order to, and the breath to give it. */
export const commands = (run: Party) =>
  !!party(run) &&
  !run.squad!.fall &&
  run.squad!.mates.some((mate) => !mate.out && !mate.fall && obeys(run.company, mate));

const row = 15,
  wide = 210;
/** Where each part of the squad's block sits. */
export function squadLayout(e: Edges, touch: boolean, mates: number, returning = false) {
  const left = 13 + e.l,
    top = 76 + e.t,
    tab = top + mates * row + 2,
    height = touch ? 29 : 23,
    stride = touch ? 31 : 25;
  const list = Math.max(tab + height + 2, touch && returning ? 162 + e.y : 0);
  return { left, top, tab, height, list, stride, half: (wide - 2) / 2, width: wide };
}

/** Keep the two extra touch columns above the movement stick and just clear of the reticle. */
export function orderCell(layout: ReturnType<typeof squadLayout>, touch: boolean, index: number) {
  const extra = touch && index >= 4;
  const width = touch ? 74 : layout.half;
  const x = layout.left + ((extra ? 2 : 0) + (index % 2)) * (width + 2);
  const y = layout.list + ((extra ? index - 4 : index) >> 1) * layout.stride;
  return { x, y, width, height: layout.stride - 2 };
}

/** Where Last Stand begins, over its title. */
export const standTop = 198;

/** Where a fallen player chooses whom to go on as. */
function choice(e: Edges, touch: boolean) {
  const width = 232,
    stride = touch ? 34 : 26;
  return { left: Math.round(384 + e.x - width / 2), top: standTop + 50 + e.y, width, stride };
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
  const layout = squadLayout(e, touch, squad.mates.length, !!run.returnToArea);
  const { left, tab, height, half } = layout;
  if (y >= tab && y < tab + height && x >= left && x < left + half) return 'tab';
  if (open) {
    for (let i = 0; i < squadChoices.length; i++) {
      const cell = orderCell(layout, touch, i);
      if (x >= cell.x && x < cell.x + cell.width && y >= cell.y && y < cell.y + cell.height)
        return i === 7 && !squad.charges ? null : i;
    }
  }
  return null;
}

/** How one of them is, in a word or two; how far they are, of one who is not the player's to order. */
export function squadStatus(run: Run, mate: Mate) {
  const { fall, order, errand = null, mending = null, patch = null, repairing, out, away, aboard, p } = mate;
  if (out) return 'SAFE';
  if (fall) return fall.state === 'down' || fall.state === 'revive' ? 'DOWN' : 'CARRIED';
  if (mate.device) return mate.device === 'ammoCrate' ? 'RESUPPLY' : 'LAUNCH';
  if (mending !== null || patch !== null) return 'HEALING';
  if (repairing) return 'REPAIRING';
  if (away && !mate.automated) return 'AWAY';
  if (errand !== null) return mate.evacuate || !run.squad?.charges ? 'CARRY' : 'TO AID';
  if (mate.focus !== undefined && (mate.focusUntil ?? 0) > run.t) return 'FOCUS';
  if (mate.holdAt && Math.hypot(p.x - mate.holdAt[0], p.z - mate.holdAt[2]) > 1.5) return 'MOVING';
  if (aboard !== undefined && obeys(run.company, mate)) return 'ABOARD';
  return obeys(run.company, mate) ? words[order] : `${Math.round(near(p.x, p.z))} M`;
}

const emblem = ['.##...##.', '.##...##.', '.........', '####.####', '####.####', '####.####'];
const rank = ['..#..', '.###.', '##.##', '#...#', '..#..', '.###.'];
const cross = ['.##.', '.##.', '####', '####', '.##.', '.##.'];

// A solo Conquest still has the army's revive pool. Showing it must never open a squad menu.
export const revivePanel = (run: Party) =>
  !run.dead && (run.conquest || run.squad?.mates.length) ? run.squad : undefined;
export const aidOrder = (charges: number) => (charges ? 'REVIVE' : 'CARRY');

/** The squad's rows, the tab and its orders. */
export function drawSquad(signal: Signal, run: Run, mode: InputMode, open: boolean) {
  const squad = revivePanel(run);
  if (!squad) return;
  const touch = mode === 'touch',
    pen = fieldPen(ctx, signal),
    { box, text, bevel, mask } = pen,
    at = squadLayout(edge, touch, squad.mates.length, !!run.returnToArea);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const { said } = squad;
  const led = commands(run);
  const mixed = led && open && squad.mates.some((mate) => !obeys(run.company, mate));
  const { left, tab, height, half } = at;
  fieldMotion.draw(ctx, 'squad', () => {
    squad.mates.forEach((mate, i) => {
      const y = at.top + i * row,
        { slot, p, fall } = mate;
      const tint = fall ? C.blood : squadTint,
        pointed = squad.pointed === slot && !squad.fall;
      bevel(at.left, y, wide, row - 1, 3, pointed ? C.ice : C.ink, C.glass);
      // A commander has a mark of rank by their name, and a crew's soldier a plain bar.
      if (commander(mate) || activePilot(run.company, mate)) mask(at.left + 1, y + 4, rank, tint);
      else box(at.left + 2, y + 3, 2, row - 7, tint);
      callsign(run, slot, at.left + 8, y + 4, pointed ? C.hot : C.ice, text);
      if (said?.slot === slot && run.t - said.born < says) {
        const age = run.t - said.born;
        ctx.save();
        ctx.globalAlpha *= uiEnvelope(age, says - age, prefs.steady);
        ctx.font = '9px Space, sans-serif';
        [ctx.textAlign, ctx.textBaseline, ctx.fillStyle] = ['left', 'alphabetic', C.hot];
        ctx.fillText(barks[said.what], at.left + 80, y + 10, wide - 86);
        ctx.restore();
        return;
      }
      const helped = fall?.state === 'revive';
      box(at.left + 80, y + 5, 72, 4, '#3a2a2c');
      box(
        at.left + 80,
        y + 5,
        72 * clamp(helped ? fall.age / reviveSeconds : p.hp / p.most),
        4,
        helped ? C.teal : C.blood,
      );
      text(squadStatus(run, mate), at.left + wide - 5, y + 4, fall ? C.warn : C.cloud, 1, 1);
    });
    // The revives are everyone's together, so they stand beside the tab and by nobody's name.
    const beside = led ? left + half + 2 : left,
      mid = tab + Math.floor(height / 2);
    bevel(beside, tab, half, height, 4, C.ink, C.glass, true);
    mask(beside + 8, mid - 3, cross, squad.charges ? C.teal : C.warn);
    text('REVIVES', beside + 17, mid - 3, C.cloud);
    text(String(squad.charges), beside + half - 7, mid - 3, squad.charges ? C.ice : C.warn, 1, 1);
    if (led) {
      bevel(left, tab, half, height, 4, C.ink, open ? '#112733f5' : C.glass, true);
      box(left + 6, tab + 1, 25, 1, squadTint);
      mask(left + 7, mid - 3, emblem, squadTint);
      if (open && squad.pointed !== null) callsign(run, squad.pointed, left + 21, mid - 3, C.ice, text, true);
      else text(mixed ? 'MY CREW' : open ? 'TO ALL' : 'SQUAD', left + 21, mid - 3, C.ice);
      if (touch) mask(left + half - 17, mid - 1, chevron(open), squadTint);
      else keycap(pen, mode === 'pad' ? '↓' : fieldKeys(prefs).orders, left + half - 19, mid - 5, squadTint);
    }
  });
  if (led && open)
    fieldMotion.draw(ctx, 'squadOrders', () =>
      squadChoices.forEach(({ name, act }, i) => {
        if (act === 'evacuate' && !squad.charges) return;
        const { x, y, width, height: tall } = orderCell(at, touch, i);
        const line = y + Math.floor(tall / 2);
        const rescue = act === 'revive' || act === 'evacuate';
        const able = !rescue || squad.mates.some(({ fall, out }) => fall?.by === null && !out);
        const extra = i >= 4;
        const key = mode === 'pad' ? (extra ? 'RB+' : '') + buttons[i % 4]! : String(i + 1);
        const cap = key.length > 1 ? 29 : 13;
        bevel(x, y, width, tall, 3, C.ink, '#091420f5');
        box(x + 1, y + 4, 1, tall - 8, able ? (extra ? C.gold : squadTint) : C.blue);
        if (!touch) keycap(pen, key, x + 4, line - 5, able ? C.ice : C.blue, cap);
        let title: string = act === 'revive' ? aidOrder(squad.charges) : name;
        if (touch && act === 'holdPosition') title = 'HOLD HERE';
        if (squad.pointed !== null && act === 'moveHold') title = mixed ? 'MOVE CREW' : 'MOVE ALL';
        if (squad.pointed !== null && act === 'focusFire') title = mixed ? 'CREW FOCUS' : 'ALL FOCUS';
        text(title, x + (touch ? 6 : cap + 8), line - 3, able ? C.ice : C.blue);
      }),
    );
  ctx.restore();
}

type Seats = Pick<Run, 'squad' | 'ride' | 'conquest' | 'front'>;
type Occupant = Pick<Mate, 'slot' | 'aboard'>;

/** Army gunners can be assigned directly, without a called-vehicle seat. */
function vehicleOf(run: Seats, { slot, aboard }: Occupant) {
  return aboard ?? (run.conquest?.armour?.crews ?? run.front?.crews)?.find(({ pad }) => pad === slot)?.id;
}

/** How far above their head a soldier's name stands, for those who share a vehicle; none for those in the player's. */
export function nameRow(run: Seats, mate: Occupant) {
  const aboard = vehicleOf(run, mate);
  if (aboard === undefined) return 0;
  if (aboard === run.ride?.id) return null;
  return 11 * run.squad!.mates.filter((other) => other.slot < mate.slot && vehicleOf(run, other) === aboard).length;
}

const plates = new CommanderLabels();
/** How wide each callsign without a plate is drawn, measured once. */
const widths = new Map<string, number>();

/** Each of them named over their head, and whoever is down marked wherever the player looks. */
export function drawMates(run: Run, mark: (x: number, y: number, z: number, color: string) => void) {
  const squad = party(run);
  if (!squad || squad.fall) return;
  const people: ProjectedCommander[] = [];
  const avoid: { x: number; y: number; w: number; h: number }[] = [];
  const company = run.company;
  for (const mate of squad.mates) {
    if (mate.slot === squad.me || (mate.seat !== undefined && mate.seat === company?.seat)) continue;
    const { slot, seat, p, fall, out } = mate,
      above = nameRow(run, mate);
    if (above === null || out || fall?.by === squad.me || pairedAction(fall?.state)) continue;
    const feet = p.motion?.height,
      land = relief(p.x, p.z, feet),
      ground = Math.max(land, feet ?? land);
    if (fall?.by === null) mark(p.x, ground + 0.9, p.z, C.warn);
    const id = vehicleOf(run, mate);
    const car = id === undefined ? undefined : run.vehicles?.find((car) => car.id === id);
    const {
      x,
      y: head,
      depth,
    } = car ? g.project(car.x, aboveHull(car), car.z) : g.project(p.x, ground + (fall ? 1.25 : 2.06), p.z);
    if (depth <= 0.4 || x < edge.l || x > 768 + edge.r || head < edge.t - 90 || head > 432 + edge.b) continue;
    const distance = near(car?.x ?? p.x, car?.z ?? p.z);
    const opacity = clamp(1.25 - distance / 90, 0.45, 1);
    // A commander can change soldiers in Last Stand. The seat follows control, not the owner of the pad.
    // An AI commander assigned to one player's squad has a pad and no seat.
    const pilot = activePilot(company, mate);
    const badge = seat === undefined ? pilot : (company?.badges?.[seat] ?? pilot);
    if (badge) {
      const point = car
        ? { x: car.x, y: aboveHull(car), z: car.z }
        : { x: p.x, y: ground + (fall ? 0.7 : 1.6), z: p.z };
      if (shotClearance(run, g.cam, point) < 0.9999) continue;
      const name = seat === undefined ? pilot?.name : company?.names[seat];
      const tag = seat === undefined ? pilot?.tag : company?.tags?.[seat];
      people.push({
        person: {
          ...badge,
          id: seat === undefined ? 'pad-' + slot : 'seat-' + seat,
          name: name ?? callOf(run, slot, false, mate),
          ...(pilot && { ai: true }),
          ...(tag !== undefined && { tag }),
          squad: true,
        },
        ...(car && { vehicle: car.id }),
        x,
        y: head - (car ? 14 : 0),
        distance,
        opacity,
      });
      continue;
    }
    // Recruits and older room snapshots only have a callsign.
    const call = callOf(run, slot, false, mate);
    // Clear of the compass and the clock under it, however near they stand.
    const stack = car ? 11 * (squad.mates.filter((other) => vehicleOf(run, other) === id).length - 1) : 0;
    const y = Math.max(head - (car ? 14 : 0), edge.t + (Math.abs(x - 384 - edge.x) < 130 ? 84 : 12) + stack) - above;
    ctx.save();
    const room = Math.min(x - edge.l, 768 + edge.r - x, head - edge.t + 90, 432 + edge.b - head);
    ctx.globalAlpha *= fieldMotion.marker('mate-' + slot, true, room) * opacity;
    ctx.font = '9px Space, sans-serif';
    [ctx.textAlign, ctx.textBaseline] = ['center', 'alphabetic'];
    [ctx.lineJoin, ctx.lineWidth, ctx.strokeStyle, ctx.fillStyle] = [
      'round',
      3,
      '#050911c9',
      fall ? C.warn : squadTint,
    ];
    ctx.strokeText(call, x, y);
    ctx.fillText(call, x, y);
    if (company?.badges) {
      const w = widths.get(call) ?? ctx.measureText(call).width + 4;
      widths.set(call, w);
      avoid.push({ x: x - w / 2, y: y - 10, w, h: 13 });
    }
    ctx.restore();
  }
  if (!people.length) return;
  // Use the same logical coordinates as the field camera. Leave the compass, squad and reticle free.
  const at = squadLayout(edge, touchMode, squad.mates.length, !!run.returnToArea);
  const center = 384 + edge.x;
  avoid.push(
    { x: center - 130, y: edge.t, w: 260, h: 80 },
    { x: edge.l, y: edge.t, w: at.left - edge.l + at.width, h: at.list - edge.t },
    { x: center - 10, y: 206 + edge.y, w: 20, h: 20 },
  );
  plates.draw(ctx, edge.w, edge.h, people, run.t, {
    companyMembers,
    safe: [edge.t, edge.w - 768 - edge.r, edge.h - 432 - edge.b, edge.l],
    avoid,
    steady: prefs.steady,
    touch: touchMode,
  });
}

/** Whoever is down and in nobody's hands, on the compass. */
export const squadPins = (run: Party & Seen) =>
  (party(run)?.mates ?? [])
    .filter(({ fall, out }) => fall && !out && fall.by === null)
    .map(({ p }) => pin(run, p, false, { aid: true }));

const does = { revive: 'Revive', carry: 'Carry', lower: 'Set down' } as const;

function rescuePrompt(
  run: Party,
  mate: Mate | undefined,
  line: Prompt,
  part: 'action' | 'detail' = 'action',
  end?: number,
): Prompt {
  if (!mate || !activePilot(run.company, mate)) return line;
  return [line[0], { ...line[1], pilot: { part, ...(end !== undefined && { end }) } }];
}

/** What use does for whoever lies in reach; or, for a fallen player, who is coming. */
export function squadHint(run: Party, use: string, mode: InputMode = 'keys'): Prompt | undefined {
  // Somebody alone is only told of what the army beside them does for them.
  const squad = party(run) ?? (run.squad?.fall ? run.squad : undefined);
  if (!squad) return;
  const { fall, aid, mates } = squad;
  if (fall) {
    if (successors(squad).length) return;
    const helper = mates.find(({ slot }) => slot === fall.by),
      coming = mates.find(({ errand, fall: theirs }) => errand === squad.me && !theirs);
    if (helper && fall.state === 'revive')
      return rescuePrompt(run, helper, [
        callOf(run, helper.slot) + ' · Reviving you',
        { progress: clamp(fall.age / reviveSeconds) },
      ]);
    if (helper) return rescuePrompt(run, helper, [callOf(run, helper.slot) + ' · Carrying you']);
    if (fall.state === 'revive') return ['An ally is reviving you', { progress: clamp(fall.age / reviveSeconds) }];
    if (coming) {
      const whose = callOf(run, coming.slot);
      return rescuePrompt(run, coming, [`You are down · ${whose} is coming`], 'detail', whose.length);
    }
    return [run.conquest?.medics.includes(squad.me) ? 'You are down · An ally is coming' : 'You are down'];
  }
  if (!aid) return;
  const patient = callOf(run, aid.slot);
  const mate = mateAt(run, aid.slot);
  const phase = mate?.fall?.state;
  if (phase === 'lift') return rescuePrompt(run, mate, ['Lifting ' + patient]);
  if (phase === 'lower') return rescuePrompt(run, mate, ['Setting down ' + patient]);
  if (aid.does === 'revive' && !aid.held) {
    if (mode === 'touch') return rescuePrompt(run, mate, [`${patient} · Hold Use to revive or tap Carry`]);
    const lift = mode === 'pad' ? 'LT + A' : 'RMB + ' + use;
    return rescuePrompt(run, mate, [`${use}   Hold to revive · ${patient}     ${lift}   Carry`], 'detail');
  }
  const what = does[aid.does] + ' ' + patient;
  return aid.seconds
    ? rescuePrompt(run, mate, [`${use}   Hold · ${what}`, { progress: aid.held / aid.seconds }], 'detail')
    : rescuePrompt(run, mate, [`${use}   ${what}`]);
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
  fieldMotion.draw(
    ctx,
    'successors',
    () => {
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
      heirs.forEach(({ slot, p, armory, held }, i) => {
        const y = top + i * stride,
          tall = stride - 2,
          mid = y + Math.floor(tall / 2);
        bevel(left, y, width, tall, 4, C.ink, '#091420f5', true);
        box(left + 6, y + 1, 25, 1, squadTint);
        if (!touch) keycap(pen, mode === 'pad' ? buttons[i]! : String(i + 1), left + 7, mid - 5, held ? C.blue : C.ice);
        const x = left + (touch ? 12 : 28);
        callsign(run, slot, x, mid - 7, held ? C.cloud : C.ice, text);
        // Another commander's own soldier is theirs to choose first.
        text(held ? `Free in ${Math.ceil(held)} s` : armory.weapon.slice(0, 18), x, mid + 2, held ? C.warn : C.blue);
        box(left + width - 77, mid - 2, 70, 4, '#3a2a2c');
        box(left + width - 77, mid - 2, 70 * clamp(p.hp / p.most), 4, C.blood);
      });
      ctx.restore();
    },
    0,
  );
}
