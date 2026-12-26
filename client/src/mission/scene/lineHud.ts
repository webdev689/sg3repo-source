// One nearby incident can ask for help. Never replace the primary route, a squad revive or the exit countdown.
import { sideInk } from '../../platform/postMark.ts';
import type { FieldFront, FieldSite, WayOut } from '../../rules/operation.ts';
import type { Waypoint } from './compass.ts';
import { gold, ice, rect, text, white } from './draw.ts';
import { ctx } from './frame.ts';
import { stripPlate } from './strip.ts';
import { clock, far, type Prompt, type Seen } from './wayHud.ts';

const actions = { rescue: 'Stabilize soldier', intel: 'Recover intel', escort: 'Start escort' } as const;
export const symbols = { rescue: '+', intel: 'I', escort: 'E', post: 'P', recover: 'R', nest: 'N' } as const;
export const jobs = {
  rescue: 'WOUNDED',
  intel: 'INTEL',
  escort: 'ESCORT',
  post: 'DEFEND',
  recover: 'REPAIR',
  nest: 'NEST',
} as const;

export function lineHint({ use }: FieldFront<unknown>, key: string): Prompt | undefined {
  if (!use) return;
  return [`${key}   Hold · ${actions[use.does]}`, { progress: use.held / use.seconds }];
}

type On = Seen & { readonly front?: FieldFront<unknown> };

/** The pad has its own mark. A quiet patrol has no tape of side tasks to follow. */
function nearby(run: On) {
  const { front } = run;
  if (!front) return;
  let best: FieldSite | undefined,
    rank = Infinity;
  for (const site of front.sites) {
    if (site.state !== 'open' && site.state !== 'moving') continue;
    if (site.kind === 'recover' && site.hull === null) continue;
    const metres = far(run, site),
      rescue = site.kind === 'rescue',
      moving = site.state === 'moving',
      reach = front.phase === 'quiet' ? 12 : rescue ? 90 : site.alarm ? 65 : 34;
    if (!moving && metres > reach) continue;
    const urgency = metres - (moving ? 150 : rescue ? 35 : site.alarm ? 18 : 0);
    if (urgency < rank) [best, rank] = [site, urgency];
  }
  return best;
}

export function linePin(run: On, pad?: WayOut): Waypoint | undefined {
  const site = nearby(run);
  if (!site || (site.state !== 'moving' && run.front?.phase === 'quiet')) return;
  const target = site.state === 'moving' && pad && far(run, site) <= 18 ? pad : site;
  if (far(run, target) <= 6) return;
  // Dynamic contacts use their direct bearing. Recomputing a whole path to a moving soldier each tick would
  // evict routes to the actual mission jobs.
  return {
    id: 0,
    focus: false,
    side: 'ours',
    letter: symbols[site.kind],
    bearing: Math.atan2(target.x - run.p.x, run.p.z - target.z),
    distance: Math.ceil(far(run, target)),
  };
}

function message(label: string, detail: string, colour: string, progress = 0) {
  ctx.save();
  stripPlate(103, 73, 16);
  rect(-101, 4, 2, 8, colour);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '9.5px Space,sans-serif';
  ctx.fillStyle = white;
  ctx.fillText(label, -95, 11, detail ? 111 : 190);
  if (detail) text(detail, 95, 11, 9.5, colour, 'right');
  if (progress > 0) rect(-95, 13, 190 * progress, 1.5, colour);
  ctx.restore();
}

export function lineStrip(run: On, pad?: WayOut) {
  const { front } = run;
  if (!front) return;
  const { strike, radio } = front;
  if (strike && far(run, strike) < 60)
    return message('ALLIED STRIKE', strike.left.toFixed(1) + ' S', sideInk.ours, 1 - strike.left / 4.5);
  if (radio && radio.left > 0) return message(radio.text, '', sideInk.ours);
  const at = nearby(run);
  if (!at) return;
  const leading = at.state === 'moving' && pad && far(run, at) <= 18,
    distance = Math.ceil(far(run, leading ? pad : at)) + ' M',
    when = at.left > 0 ? ' · ' + clock(at.left) : '',
    label =
      at.state === 'moving'
        ? leading
          ? 'Escort to pad'
          : 'REGROUP'
        : at.kind === 'recover'
          ? 'COVER REPAIRS'
          : at.kind === 'post'
            ? `DEFEND · ${at.near} ${at.near === 1 ? 'ALLY' : 'ALLIES'}`
            : jobs[at.kind];
  message(label, distance + when, at.alarm || at.kind === 'rescue' ? gold : ice, at.progress);
}
