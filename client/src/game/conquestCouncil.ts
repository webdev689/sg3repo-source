// The report follows the proposal under inspection. It has no navigation or landing controls.
import { planetKinds } from '../platform/warWords.ts';
import { ballot, type Candidate, launched, target } from './conquestBallot.ts';
import { chartAction, clamp, mast } from './conquestBars.ts';
import { emblem, holdingsBar } from './conquestFronts.ts';
import { named } from './conquestLog.ts';
import { targetPortrait } from './conquestOrbit.ts';
import { heading, kit, metal, rim } from './conquestSurface.ts';
import { allegiance, type Bounds, type ChartState, type Paint } from './conquestTypes.ts';
import { standing } from './conquestWar.ts';
import { holderColor, timeLeft } from './frontWords.ts';

type Ballot = NonNullable<ReturnType<typeof ballot>>;
const { round, min, max } = Math;
const { text, gold, ice, muted } = kit;

function consequence({ order, legal, world }: Candidate) {
  if (!legal) return 'Target unavailable';
  const { aim, defender } = order;
  switch (aim) {
    case 'control':
      return 'Win control of ' + world.name;
    case 'contest':
      return 'End ' + defender + ' control';
    case 'breach':
      return 'Break ' + defender + ' domination';
    case 'foothold':
      return 'Take ground from ' + defender;
  }
}

function report(ui: Paint, state: ChartState, vote: Ballot, { x, y, w, h }: Bounds) {
  const {
    preview,
    round: { previous, reserve },
  } = vote;
  const small = h < 380 || w < 415;
  const pad = small ? 10 : 22;
  const left = x + pad,
    right = x + w - pad,
    span = right - left;
  const size = small ? 11 : 15,
    head = small ? 32 : 52,
    foot = small ? 41 : 74;
  const result = small ? 34 : 43;
  const base = y + h - foot - result * (Number(!!previous) + Number(!!reserve));
  ui.clip({ x, y, w, h });
  const display = preview ?? (previous?.region && target(state, previous.region));
  if (display) {
    const { world, name } = display;
    const known = standing(state.theater, world.id);
    const owner = known?.regions[display.site] ?? null;
    targetPortrait(ui, state, world, display.site, { x, y: y + head, w, h: base - y - head });
    ui.gradient(x, y, w, head, ...kit.nav);
    const label = !preview ? 'LAST ORDER' : preview.legal ? 'PROPOSED ATTACK' : 'UNAVAILABLE';
    const against = owner ? owner + ' holds ' + name : name;
    const title = small ? name : label;
    ui.text(title, left, y + head / 2, small ? 14 : 20, gold, 'display', 'left', span * 0.46);
    ui.text(
      small ? (owner ?? 'Unheld') : against,
      right,
      y + head / 2,
      size,
      holderColor(owner),
      'signal',
      'right',
      span * 0.51,
    );
    ui.gradient(x, base, w, foot, ...kit.nav);
    const titleY = base + foot * 0.38;
    const titleSize = small ? 16 : 25;
    ui.text(world.name.toUpperCase(), left, titleY, titleSize, text, 'display', 'left', span * 0.34);
    if (!small && known) {
      const start = left + min(ui.width(world.name.toUpperCase(), titleSize, 'display'), span * 0.34) + 14;
      ui.text(
        planetKinds[known.terrain].toUpperCase(),
        start,
        titleY,
        13,
        muted,
        'mono',
        'left',
        left + span * 0.5 - start,
      );
    }
    const labelRight = allegiance(state, world);
    ui.text(
      labelRight,
      right,
      titleY,
      size,
      known?.holder ? holderColor(known.holder) : text,
      'signal',
      'right',
      span * (small ? 0.63 : 0.48),
    );
    if (known) holdingsBar(ui, known, { x: left, y: base + foot * 0.73, w: span, h: small ? 5 : 8 });
    if (preview?.legal && !small) {
      const words = 'If captured / ' + consequence(preview);
      const wide = min(span, ui.width(words, size) + 28);
      ui.rect(left, base - 46, wide, 33, '#071320ed');
      ui.text(words, left + 14, base - 30, size, gold, 'signal', 'left', wide - 28);
    }
  } else {
    const line = vote.choices.length ? 'Choose a proposal to inspect it' : 'No targets this round';
    ui.text(line, x + w / 2, y + h / 2, small ? 15 : 23, muted, 'signal', 'center', span);
  }
  for (const [index, order] of [previous, reserve].entries()) {
    if (!order) continue;
    const { status, region, votes, total } = order;
    const active = launched(state.theater, index === 1);
    const verdict = { launched: 'Launched', lapsed: 'Lapsed', queued: 'Queued', abstained: 'No votes cast' }[status];
    const resultName = region ? named(state, region) + ' / ' + votes + ' of ' + total : '';
    const line =
      index === 1
        ? 'Reserve / ' + verdict
        : status === 'queued'
          ? small
            ? 'Queued'
            : 'Queued for next eligible attack'
          : 'Last order / ' + verdict;
    const top = base + foot + result * index;
    const button = active ? min(span * 0.37, small ? 96 : 160) : 0;
    metal(ui, x, top, w, result, 'socket');
    if (active) {
      const id = 'dir-order-' + active;
      ui.hit(id, x, top, w, result);
      const marker = right - button;
      ui.rect(marker, top + 4, button, result - 8, state.hover === id ? '#28605e' : '#184647');
      ui.text(
        state.touched ? 'View front' : index === 1 ? 'R / View front' : 'F / View front',
        marker + button / 2,
        top + result / 2,
        size,
        ice,
        'signal',
        'center',
        button - 10,
      );
    }
    ui.text(
      active && small ? resultName : resultName ? line + ' / ' + resultName : line,
      left,
      top + result / 2,
      size,
      status === 'launched' ? ice : status === 'queued' ? gold : muted,
      'signal',
      'left',
      span - (button ? button + 8 : 0),
    );
  }
  ui.clip(null);
}

function card(ui: Paint, state: ChartState, vote: Ballot, item: Candidate, { x, y, w, h }: Bounds) {
  const { order, world, id, legal, name } = item;
  const selected = item === vote.preview,
    hot = state.hover === id;
  const large = h >= 90 && w >= 340,
    short = h < 66;
  const side = large ? 15 : 8;
  const image = w >= 250 && h >= 50;
  const radius = min(large ? 32 : 20, h * 0.28);
  const left = x + side + (image ? radius * 2 + side : 0),
    right = x + w - side;
  const span = right - left;
  const mid = y + h / 2;
  const size = large ? 15 : 11;
  const shade = !legal ? muted : selected || hot ? gold : text;
  const ratio = vote.total ? order.votes / vote.total : 0;
  const percent = round(ratio * 100) + '%';
  const count = order.votes + (order.votes === 1 ? ' vote' : ' votes');
  const mine = vote.mine?.faction === vote.pledge && vote.mine.region === order.region;
  ui.hit(id, x, y, w, h);
  metal(ui, x, y, w, h, selected ? 'slot' : 'plate', hot);
  if (image) {
    const center = x + side + radius;
    ui.planet(world, center, mid, world.ring ? radius * 0.75 : radius, world.seed % 7, 0.2, state.time);
    if (legal) emblem(ui, order.defender, center + radius * 0.78, mid + radius * 0.7, radius * 0.91);
  }
  const titleY = y + h * (short ? 0.3 : 0.21);
  const number = short ? count + ' / ' + percent : percent;
  const digits = large ? 20 : short ? 10 : 13;
  const cap = min(ui.width(number, digits, 'mono'), span * (short ? 0.46 : 0.32));
  ui.text(name, left, titleY, large ? 21 : 13, shade, 'signal', 'left', span - cap - 7);
  ui.text(number, right, titleY, digits, shade, 'mono', 'right', cap);
  const note = consequence(item);
  const badge = mine ? (vote.mine!.counted ? ' / VOTED' : ' / BACKED') : '';
  const place = world.name.toUpperCase() + badge;
  if (short) {
    ui.text(place + ' / ' + note, left, y + h * 0.65, size, mine ? ice : text, 'signal', 'left', span);
  } else {
    const row = y + h * 0.46;
    ui.text(place, left, row, size - 1, mine ? ice : muted, 'mono', 'left', span * 0.6);
    ui.text(count, right, row, size - 1, muted, 'mono', 'right', span * 0.37);
    ui.text(note, left, y + h * 0.71, size, legal ? text : gold, 'signal', 'left', span);
  }
  const strip = round(y + h * 0.89);
  ui.rect(left, strip, span, large ? 5 : 3, kit.hard);
  if (ratio)
    ui.rect(left, strip, max(1, round(span * ratio)), large ? 5 : 3, selected ? gold : holderColor(vote.pledge));
}

function orders(ui: Paint, state: ChartState, vote: Ballot, { x, y, w, h }: Bounds) {
  const { preview, blocked, mine, pledge, action } = vote;
  const small = h < 110,
    tiny = h < 77;
  const size = h < 60 ? 10 : tiny ? 11 : small ? 12 : 15;
  const error = state.theater?.council?.error;
  const label = mine
    ? (mine.counted ? 'Counted' : 'Backed') + ' / ' + mine.faction + ' / ' + named(state, mine.region)
    : 'One vote per account each day';
  const warning = error || (vote.invalid ? 'Your target is unavailable. Choose again.' : '');
  const tie = 'Ties favor the first listed target.';
  const faction = mine && !vote.invalid ? mine.faction : pledge;
  const first =
    mine && !vote.invalid
      ? 'Fly any active front for ' + faction + '.'
      : 'Pick a target, then fly any front for ' + faction + '.';
  const lines = mine?.counted
    ? ['One vote per account each day.', 'The top eligible target gets the next attack.', tie]
    : [
        first,
        'Play at least half the mission.',
        small ? 'Finish the primary and extract.' : 'Finish the primary. Extract or be carried out.',
      ];
  if (!small) {
    heading(ui, 'FIELD ORDER', x, y + 15, 19, w);
    if (!mine?.counted) lines.push('Top eligible target wins. Ties favor the first listed.');
  }
  const step = (h - (small ? 0 : 32)) / (lines.length + 1);
  const top = y + (small ? 0 : 32) + step * 0.5;
  ui.text(warning || label, x, top, size, warning ? gold : ice, 'signal', 'left', w);
  lines.forEach((line, i) =>
    ui.text(line, x, top + step * (i + 1), i === 3 ? size - 1 : size, i === 3 ? muted : text, 'signal', 'left', w),
  );
  const title =
    blocked || (mine && mine.faction !== pledge ? 'Switch to ' + pledge + ' / ' : 'Support ') + preview?.name;
  return { title, action };
}

function panel(ui: Paint, state: ChartState, vote: Ballot, { x, y, w, h }: Bounds) {
  const tight = h < 335,
    small = h < 510 || w < 370;
  const short = h < 245;
  const pad = short ? 4 : tight ? 7 : small ? 12 : 20;
  const left = x + pad,
    span = w - pad * 2;
  const gap = short ? 2 : tight ? 4 : small ? 7 : 11;
  const head = short ? 24 : tight ? 28 : small ? 49 : 86;
  const actionHeight = tight ? 36 : small ? 43 : 54;
  const actionY = y + h - pad - actionHeight;
  const footer = tight ? 50 : small ? 68 : 137;
  const top = y + head;
  const bottom = actionY - gap - footer;
  const clock = vote.expired ? 'Closed' : timeLeft(vote.round.ends - state.theater!.hour) + ' left';
  const size = tight ? 11 : small ? 12 : 15;
  const wide = min(span * 0.43, ui.width(clock, size, 'mono'));
  const mid = y + (tight ? 14 : small ? 17 : 30);
  heading(ui, 'NEXT OFFENSIVE', left, mid, tight ? 14 : small ? 18 : 24, span - wide - 9);
  ui.text(clock, left + span, mid, size, gold, 'mono', 'right', wide);
  if (!tight)
    ui.text(
      'Which front should ' + vote.pledge + ' open next?',
      left,
      y + head * 0.71,
      size + 1,
      text,
      'signal',
      'left',
      span,
    );
  const pitch = min(174, (bottom - top) / max(3, vote.choices.length));
  vote.choices.forEach((item, i) =>
    card(ui, state, vote, item, { x: left, y: top + pitch * i, w: span, h: pitch - gap }),
  );
  if (!vote.choices.length) ui.text('No targets available', left, top + pitch, size, muted, 'signal', 'left', span);
  const { title, action } = orders(ui, state, vote, { x: left, y: bottom, w: span, h: footer });
  if (action) ui.hit(action, left, actionY, span, actionHeight);
  chartAction(
    ui,
    { x: left, y: actionY, w: span, h: actionHeight },
    title,
    action ? 'icon-team' : 'icon-lock',
    clamp(size + 3, 13, 20),
    state.hover === action,
    !action,
  );
}

export function drawCouncil(ui: Paint, state: ChartState, width: number, height: number, stage: Bounds, brief: Bounds) {
  const vote = ballot(state);
  mast(ui, state, width, stage.y);
  ui.gradient(brief.x, brief.y, brief.w, brief.h, '#192c3f', '#0a1422');
  if (vote) {
    report(ui, state, vote, stage);
    panel(ui, state, vote, brief);
  } else {
    const message =
      state.theater && !state.theater.pledge
        ? 'Join a faction to attend its War Council.'
        : 'Waiting for the War Council report.';
    const mid = stage.y + (height - stage.y) / 2;
    ui.rect(0, mid - 34, width, 68, kit.hard);
    ui.text(message, width / 2, mid, 18, text, 'signal', 'center', width - 30);
  }
  rim(ui, width, height);
}
