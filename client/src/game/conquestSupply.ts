// The selected region's forward post, in the same scroll as its front. The report may name a different
// post that gives the squad a flank landing. Neither the holder nor the deployment changes on inspection.
import { POST_LOADS, supplyAt } from '../../../shared/war/supply.ts';
import { emblem } from './conquestFronts.ts';
import { named } from './conquestLog.ts';
import { heading, kit, metal } from './conquestSurface.ts';
import type { ChartState, Paint } from './conquestTypes.ts';
import { fightAt } from './conquestWar.ts';
import { holderColor, sideOf, timeLeft } from './frontWords.ts';

/** The same lines set the panel height and appear on the chart, including when a new report cuts a route. */
export function supplyCard(state: ChartState, tight: boolean, small: boolean) {
  const { theater } = state;
  const region = state.level === 3 && state.world.regions[state.site]?.id;
  if (!region || !theater) return null;
  const { war, pledge, hour } = theater;
  const post = supplyAt(war, region, pledge);
  if (!post) return null;
  const { owner, status, source, hours, staged, support, loads } = post;
  const threatened = status === 'linked' && source && !!fightAt(theater, source);
  const fight = fightAt(theater, region);
  const watching = war.orbits?.find((one) => one.region === region && one.front === fight?.front.opened);
  const winner = watching?.winner;
  const involved = pledge && fight && sideOf(fight.front, pledge);
  const denied = involved && winner && winner !== pledge;
  const escorted = winner === owner && loads === POST_LOADS && fight?.front.defender === owner;
  const ready = (status === 'linked' || status === 'orbital') && !threatened;
  const cut = status === 'cut';
  const condition =
    denied && owner === pledge
      ? 'Blockaded'
      : escorted
        ? 'Escorted'
        : {
            linked: threatened ? 'Route at risk' : 'Supplied',
            orbital: 'Orbital supply',
            cut: source ? 'Route cut' : 'Isolated',
            building: loads ? 'Building' : 'Unbuilt',
            staged: 'Awaiting capture',
          }[status];
  const lines = [];
  if (source) {
    const lead = cut ? 'Lost ' : threatened && pledge === owner ? 'Defend ' : 'From ';
    lines.push(lead + named(state, source));
  }
  if (cut) lines.push('Route restored in ' + timeLeft(war.hour + hours - hour));
  if (watching && involved && winner) {
    const end = Math.min(watching.until, fight?.front.ends ?? Infinity);
    const time = hour < end ? timeLeft(end - hour) : 'Updating';
    lines.push(winner + ' controls orbit · ' + time);
    if (denied) lines.push('Flank blocked. Other pads are open.');
    else if (escorted && cut) lines.push('The fleet keeps it supplied.');
  }
  if (pledge && fight && involved) {
    if (owner !== pledge) lines.push(`Your loads on capture  ${staged}/${POST_LOADS}`);
    if (support) lines.push(support === region ? 'Check for a flank landing.' : 'Flank via ' + named(state, support));
    else if ((owner === pledge ? loads : staged) < POST_LOADS) {
      lines.push('Win and extract for one load.');
      if (fight.clash !== 'contest') lines.push('Your whole squad must share a faction.');
    } else if (status === 'staged' || owner !== pledge) lines.push('Take the region to build the post.');
  }
  const field = war.battlefields?.[region];
  if (field && (!fight || fight.clash === 'contest')) {
    const { sites, crossing } = field;
    const forts = new Set(sites.map(({ owner }) => owner));
    for (const side of forts)
      if (side) lines.push(side + ' defenses · ' + sites.filter(({ owner }) => owner === side).length);
    const repairs = sites.filter(({ owner }) => !owner);
    if (repairs.length) {
      const next = Math.min(...repairs.map(({ until }) => until));
      lines.push('Post repairs · ' + timeLeft(next - hour));
    }
    if (crossing !== undefined && crossing > war.hour) lines.push('Bridge reopens in ' + timeLeft(crossing - hour));
  }
  const step = tight ? 14 : small ? 16 : 20;
  return {
    owner,
    loads,
    lines,
    condition,
    cut: !!denied || (cut && !escorted),
    ready: !!escorted || ready,
    step,
    height: step * (3 + lines.length),
  };
}

export function drawSupply(
  paint: Paint,
  card: NonNullable<ReturnType<typeof supplyCard>>,
  x: number,
  y: number,
  w: number,
) {
  const { owner, loads, lines, condition, cut, ready, step, height } = card;
  const left = x + 7,
    right = x + w - 7,
    span = right - left;
  const size = Math.round(step * 0.72);
  const color = cut ? '#ff998a' : ready ? kit.ice : kit.gold;
  metal(paint, x, y, w, height - 4, 'socket');
  const total = `${loads}/${POST_LOADS} loads`;
  const title = y + Math.round(step * 0.72);
  heading(paint, 'FORWARD POST', left, title, step, span - paint.width(total, size, 'mono') - 8);
  paint.text(total, right, title, size, color, 'mono', 'right');
  const width = (span + 4) / POST_LOADS;
  for (let i = 0; i < POST_LOADS; i++)
    paint.rect(left + width * i, y + Math.round(step * 1.3), width - 4, step * 0.2, i < loads ? color : kit.line);
  const mid = y + step * 2.16;
  emblem(paint, owner, left + step / 2, mid, step);
  paint.text(owner, left + step + 4, mid, size + 1, holderColor(owner));
  const room = span - step - 10 - paint.width(owner, size + 1);
  paint.text(condition, right, mid, size, color, 'signal', 'right', room);
  lines.forEach((line, i) => paint.text(line, left, mid + step * (i + 1), size, kit.text, 'signal', 'left', span));
}
