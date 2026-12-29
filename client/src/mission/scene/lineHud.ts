// One nearby incident can ask for help. Never replace the primary route, a squad revive or the exit countdown.
import { sideInk } from '../../platform/postMark.ts';
import type { FieldFront, FieldSite, WayOut } from '../../rules/operation.ts';
import type { Waypoint } from './compass.ts';
import { gold, ice, rect, red, text, white } from './draw.ts';
import { ctx } from './frame.ts';
import { nearbyDuty } from './lineOrders.ts';
import { stripRow } from './strip.ts';
import { clock, far, type Prompt, type Seen } from './wayHud.ts';

const actions = { rescue: 'Stabilize soldier', intel: 'Recover intel', escort: 'Start escort' } as const;
export const symbols = {
  recorder: 'F',
  rescue: '+',
  intel: 'I',
  escort: 'E',
  post: 'P',
  recover: 'R',
  nest: 'N',
} as const;
export const jobs = {
  recorder: 'FLIGHT DATA',
  rescue: 'WOUNDED',
  intel: 'INTEL',
  escort: 'ESCORT',
  post: 'DEFEND',
  recover: 'REPAIR',
  nest: 'NEST',
} as const;

export function lineHint({ use, after }: FieldFront<unknown>, key: string): Prompt | undefined {
  if (!use) return;
  const job = use.recorder
    ? 'Recover Fletcher data'
    : after !== undefined && use.does === 'rescue'
      ? 'Stabilize engineer'
      : actions[use.does];
  return [`${key}   Hold · ${job}`, { progress: use.held / use.seconds }];
}

type On = Seen & { readonly front?: FieldFront<unknown>; readonly ride?: unknown };

// Earlier recordings can omit both the site number and the call. An absent call never marks a site.
export const distressAt = (call: FieldFront<unknown>['distress'], site: FieldSite) =>
  call && call.site === site.id ? call : undefined;

/** The same locations are actionable on the ground and in the wrist projection. */
export function reported(site: FieldSite) {
  if (site.state === 'held') return site.kind === 'post' && site.alarm;
  if (site.state === 'lost') return false;
  if (site.recorder) return site.left > 0;
  if (site.kind === 'recover') return site.hull !== null;
  if (site.kind === 'rescue' || site.kind === 'intel' || site.kind === 'escort') return site.actor !== null;
  return true;
}

/** How near the rules have a commander be, metres: to hold a post, to have a vehicle mended, to lead a survivor and to
 *  start a job by hand. */
export const near = { holds: 14, mends: 7, leads: 19, starts: 3.2 } as const;
/** Seconds from an observer's call to the strike it brings. */
export const called = 4.5;

/** The room owns completion. Use the same circle for wayfinding and the ground ring. */
export const coverRadius = (site: FieldSite) =>
  site.kind === 'post' ? near.holds : site.kind === 'recover' && site.hull !== null ? near.mends : 0;

// A survivor waits outside this distance. Another commander can be the one guiding them.
const together = (run: Seen, at: FieldSite) =>
  at.state === 'moving' && at.escorted !== false && far(run, at) < near.leads;
const priority = (run: On, site: FieldSite, metres: number) =>
  (run.front?.use?.does === site.kind && metres <= near.starts) || metres < coverRadius(site);

/** The pad has its own mark. A quiet patrol has no tape of side tasks to follow. */
function nearby(run: On, numbered?: FieldSite) {
  const { front } = run;
  if (!front || front.phase === 'evac') return;
  let best: FieldSite | undefined,
    rank = Infinity;
  for (const site of front.sites) {
    if (site === numbered || !reported(site)) continue;
    const metres = far(run, site),
      rescue = site.kind === 'rescue',
      call = distressAt(front.distress, site),
      moving = site.state === 'moving',
      reach =
        call || site.recorder
          ? 125
          : front.phase === 'quiet'
            ? Math.max(12, coverRadius(site))
            : rescue
              ? 90
              : site.alarm
                ? 65
                : 34;
    if (moving ? site.escorted && !together(run, site) : metres > reach) continue;
    // A stranded crew can be standing on its own post. Show the smaller repair circle throughout
    // its reach, then return to the post. A hold in the player's hands always comes first.
    let urgency = metres - (moving ? 180 : call ? 145 : site.recorder ? 120 : rescue ? 35 : site.alarm ? 18 : 0);
    if (priority(run, site, metres)) {
      const bonus = site.kind === 'post' ? 200 : site.kind === 'recover' ? 220 : 240;
      urgency = metres - bonus;
    }
    if (urgency < rank) [best, rank] = [site, urgency];
  }
  return best;
}

export function linePin(run: On, pad?: WayOut, numbered?: FieldSite): Waypoint | undefined {
  const site = nearby(run, numbered);
  const approach = run.front?.approach;
  const quiet =
    site &&
    !site.recorder &&
    site.state !== 'moving' &&
    run.front?.phase === 'quiet' &&
    !distressAt(run.front.distress, site);
  if ((!site || quiet) && approach && approach.left > 0 && run.front?.phase !== 'evac') {
    return {
      id: 0,
      focus: false,
      threat: 'contact',
      bearing: Math.atan2(approach.x - run.p.x, run.p.z - approach.z),
      distance: Math.ceil(far(run, approach)),
    };
  }
  if (!site || quiet) return;
  const target = pad && together(run, site) ? pad : site;
  if ((target === pad && pad?.phase !== 'locked') || far(run, target) <= 6) return;
  // Dynamic contacts use their direct bearing. Recomputing a whole path to a moving soldier each tick would
  // evict routes to the actual mission jobs.
  return {
    id: 0,
    focus: false,
    side: 'ours',
    letter: symbols[site.recorder ? 'recorder' : site.kind],
    bearing: Math.atan2(target.x - run.p.x, run.p.z - target.z),
    distance: Math.ceil(far(run, target)),
  };
}

function message(label: string, detail: string, colour: string, progress = 0) {
  stripRow(103, 73, 16, () => {
    rect(-101, 4, 2, 8, colour);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '9.5px Space,sans-serif';
    ctx.fillStyle = white;
    ctx.fillText(label, -95, 11, detail ? 111 : 190);
    if (detail) text(detail, 95, 11, 9.5, colour, 'right');
    if (progress > 0) rect(-95, 13, 190 * progress, 1.5, colour);
  });
}

export function lineStrip(run: On, pad?: WayOut) {
  const { front } = run;
  if (!front) return;
  const { strike, radio } = front;
  if (strike && far(run, strike) < 70)
    return message('ALLIED STRIKE', strike.left.toFixed(1) + ' S', sideInk.ours, 1 - strike.left / called);
  const at = nearby(run);
  if (radio && radio.left > 0 && (!at || !priority(run, at, far(run, at))))
    return message(radio.text, '', sideInk.ours);
  if (!at) {
    const order = nearbyDuty(front, run.p);
    if (order) message(order.label, order.activity, order.contact ? gold : sideInk.ours);
    return;
  }
  const leading = pad && together(run, at),
    metres = far(run, at),
    distance = Math.ceil(leading ? far(run, pad) : metres) + ' M',
    when = at.left > 0 ? ' · ' + clock(at.left) : '';
  if (at.recorder) return message('Fletcher data', distance + when, at.left < 15 ? red : gold, at.left / 90);
  if (at.state === 'moving') return message(leading ? 'Escort to pad' : 'REGROUP', distance, leading ? ice : gold);
  const left = distressAt(front.distress, at)?.left ?? 0;
  if (left > 0 && !priority(run, at, metres)) {
    const task = at.kind === 'rescue' ? 'Aid bonus' : at.kind === 'recover' ? 'Repair bonus' : 'Last stand';
    return message(task, distance + ' · ' + clock(left), left < 10 ? red : gold, left / 45);
  }
  const radius = coverRadius(at);
  if (radius > 0) {
    const repair = at.kind === 'recover',
      progress = Math.min(99, Math.floor(at.progress * 100)) + '%',
      inside = metres < radius,
      detail =
        left > 0 ? clock(left) + ' · ' + progress : inside || at.progress > 0 ? distance + ' · ' + progress : distance;
    if (at.state === 'held') return message('Reinforce post', distance, gold);
    if (at.contested) return message(repair ? 'Clear the vehicle' : 'Clear the post', detail, red, at.progress);
    if (inside && at.covered === false) {
      const move = repair ? (run.ride ? 'Get out to help' : 'Get in sight') : 'Reach ground level';
      return message(move, detail, gold, at.progress);
    }
    if (inside || at.progress > 0) return message(repair ? 'Cover repairs' : 'Secure post', detail, ice, at.progress);
    const label = repair ? 'Guard on foot' : 'Defend post';
    return message(label + ' · ' + radius + ' m', distance, at.alarm ? gold : ice);
  }
  message(jobs[at.kind], distance + when, at.alarm || at.kind === 'rescue' ? gold : ice, at.progress);
}
