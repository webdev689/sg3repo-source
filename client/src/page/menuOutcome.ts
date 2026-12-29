// The results of a mission, in the planning screen's own frame: how it ended, each thing it asked, what it paid, what
// it did for its front, and what became of everyone who went.
import { throwables } from '../../../shared/crew/supplies.ts';
import type { FieldAction } from '../../../shared/war/cause.ts';
import { artAt } from '../platform/art.ts';
import { difficulties } from '../platform/difficulty.ts';
import { contractAction, contractNames } from '../platform/expeditionNames.ts';
import { currencies, lootColor, lootIcon, lootName, lootTier } from '../platform/loot.ts';
import { isPart, itemName } from '../../../shared/crew/cargo.ts';
import { cargoIcon } from './cargoIcon.ts';
import type { MenuSaid } from '../platform/messages.ts';
import { type Asked, frontPercent, homecomings, type Outcome, type Returned } from '../platform/outcome.ts';
import { letters } from '../platform/postMark.ts';
import { operations } from '../platform/operationOrders.ts';
import { missionNames } from '../platform/warWords.ts';
import { heading } from './briefingPanel.ts';
import type { Menus } from './menu.ts';
import { drawStarfarer } from './starfarerArt.ts';
import { plainText as text } from './starfarerService.ts';

type Ends = Readonly<Record<Outcome['how'], readonly [title: string, line: string]>>;
const held: Ends = {
  out: ['Defense complete', 'The machine finished and you extracted.'],
  left: ['Left behind', 'The machine finished, but the transmat left without you.'],
  lost: ['Machine destroyed', 'The mission cannot go on without it.'],
  down: ['Soldier down', 'No one was left to bring you back.'],
};
/** An Expedition can end before the power returns, before the roll is copied or on the way home. */
const recovered: Partial<Ends> = {
  out: ['The Last Shift', 'You brought the crew roll home.'],
  left: ['Left behind', 'Stay in the ring until the transmat leaves.'],
  lost: ['Expedition failed', 'Return to the entry pad after copying the crew roll.'],
};
// The original recovery remains available between contract charts.
const completed = [
  '',
  'You secured the freight and extracted.',
  'You sealed the sump and extracted.',
  'You brought the core sample home.',
  'You restored the air supply and extracted.',
  'You traced the signal to its source and extracted.',
  'You matched the field tag to the patrol records.',
  'You sealed the openings and started quarantine.',
  'You brought a sample back from the shaft.',
];
function expeditionEnds(outcome: Outcome): Partial<Ends> {
  const job = 'expedition' in outcome && outcome.expedition.contract;
  if (!job) return recovered;
  return {
    out: [contractNames[job.kind] ?? 'Expedition', completed[job.kind] ?? 'You completed the contract and extracted.'],
    left: recovered.left!,
    lost: ['Expedition failed', 'Finish the contract and return to the entry pad.'],
  };
}
/** An open mission's, where they are not the same. */
const open: Partial<Ends> = {
  out: ['Mission complete', 'Every job is done and you extracted.'],
  left: ['Left behind', 'Every job is done, but the transmat left without you.'],
};
/** A fight's for posts. */
const fought: Partial<Ends> = {
  out: ['Conquest won', 'The enemy army broke and you extracted.'],
  left: ['Left behind', 'You won the Conquest, but the transmat left without you.'],
  lost: ['Conquest lost', 'Your side has no reinforcements left.'],
};
/** A squad's, the same way. */
const together: Partial<Ends> = { down: ['Squad down', 'Nobody was left standing.'] };

// Holding every post for the full sweep wins even if the other side still has reinforcements.
const swept = (outcome: Outcome) => outcome.primary && 'armies' in outcome && outcome.armies[1].left > 0;

// The transmat can take the squad without the player. Only their own row says how they came home.
function summaryLine(outcome: Outcome, line: string): string {
  const { how, team } = outcome;
  if (how === 'lost' && 'armies' in outcome && outcome.armies[0].left > 0) return 'The enemy held every command post.';
  if ('expedition' in outcome && (how === 'down' || (how === 'lost' && outcome.expedition.contract))) {
    const { job, circuit, copied, contract } = outcome.expedition;
    if (contract) {
      if (outcome.primary) return 'Call the transmat and hold the entry pad until it leaves.';
      if (contract.action === 3) return 'Stay near the carriage while the winch runs.';
      if (contract.action === 5) return 'Choose a drain before reversing the pumps.';
      if (contract.action === 12) return 'Send power to the armory or the pad.';
      if (contract.kind === 5 && contract.action !== 19) return 'Tune all three aerials in any order.';
      if (contract.kind === 7 && contract.action !== 26) return 'Seal all three openings before the growth spreads.';
      return contract.action ? contractAction(contract.action) + '.' : 'Finish the contract to unlock the transmat.';
    }
    if (job === 1 && !circuit) return 'Use the circuit box to open freight.';
    if (job === 1 && !copied) return 'Copy the crew roll before starting the relay.';
    if (job === 2 && !circuit) return 'Close the breaker at the first junction.';
    if (job === 3 && copied && !outcome.primary) return 'Send the names from freight or the relay.';
    if (!outcome.expedition.powered) return 'Stay inside the relay ring until power returns.';
    if (!outcome.primary) return 'Copy the crew roll to unlock the transmat.';
    return 'Call the transmat and hold the entry pad until it leaves.';
  }
  if (how !== 'out') return line;
  const own = team.find(({ you }) => you);
  if (!own) return 'Your squad extracted.';
  if (own.status === 'left')
    return 'expedition' in outcome
      ? 'Join your squad in the ring before the transmat leaves.'
      : 'Your squad extracted. You were left behind.';
  if (own.status === 'carried') return 'Your squad carried you out.';
  if (swept(outcome)) return 'Your side held every command post and you extracted.';
  return line;
}

/** The button the screen has the focus on: one a room ran has no other, as the next is chosen at the galaxy map. */
export const outcomeFirst = ({ shared }: Outcome) => (shared ? 'finish' : 'retry');

const kindOf = (outcome: Outcome) =>
  'expedition' in outcome ? 'expedition' : 'jobs' in outcome ? 'open' : 'posts' in outcome ? 'conquest' : 'hold';
const way = (id: 'finish' | 'retry', label: string, first = false) =>
  `<button type="button" id="${id}"${first ? ' class="ouFirst"' : ''}>${label}</button>`;
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;
const facts = (rows: readonly (readonly [string, string])[]) =>
  `<dl>${rows.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>`;

/** One thing the mission asked, with a mark for whether it was done beside the words for it. */
const goal = (done: boolean, asks: string, said = done ? 'Done' : 'Not done') =>
  `<li${done ? ' data-done' : ''}><i aria-hidden="true"></i><b>${asks}</b><small>${said}</small></li>`;
function job(asked: Asked) {
  if (asked.task === 'order') return goal(asked.done, text(asked.title));
  if (asked.task === 'carry') return goal(asked.done, 'Load the power cell');
  if (asked.task === 'machine')
    return goal(asked.done, 'Run the machine', asked.done ? 'Done' : asked.started ? 'Not finished' : 'Not started');
  const { done, left, nests } = asked;
  return goal(done, nests === 1 ? 'Break the nest' : `Break ${nests} nests`, done ? 'Done' : `${left} left`);
}
const holders = { ours: 'yours', theirs: 'the enemy’s', none: 'nobody’s' } as const;

function goals(outcome: Outcome): string {
  const { how, primary } = outcome,
    extracted = how === 'out',
    extract = goal(extracted, outcome.team.length > 1 ? 'Squad extraction' : 'Extract'),
    objectives = (done: number, count: number) => heading(`Objectives ${done + Number(extracted)} / ${count + 1}`);
  if ('expedition' in outcome) {
    const { powered, opened, shortcut, job, circuit, copied } = outcome.expedition;
    const jobState = outcome.expedition.contract;
    if (jobState) {
      const lower =
        jobState.kind === 8
          ? goal(jobState.depth >= 2, 'Second sample') + goal(jobState.depth === 3, 'Recover drill head')
          : '';
      const route =
        jobState.power === 1 ? goal(true, 'Armory supplied') : jobState.power === 2 ? goal(true, 'Pad secured') : '';
      return (
        objectives(Number(primary), 1) +
        '<ol>' +
        goal(primary, contractNames[jobState.kind] ?? 'Expedition') +
        extract +
        '</ol>' +
        heading('Optional') +
        '<ol>' +
        lower +
        route +
        goal(jobState.survivor, 'Evacuate survivor') +
        goal(opened, 'Open weapon case') +
        goal(shortcut, 'Open freight door') +
        '</ol>'
      );
    }
    const names = goal(copied ?? primary, 'Copy the crew roll');
    const power = goal(powered, 'Restore power');
    const extra = job === 1 || job === 2 || job === 3;
    const step = job === 3 ? primary : !!circuit;
    const route =
      job === 1
        ? goal(step, 'Power freight') + names + power
        : job === 2
          ? goal(step, 'Close the breaker') + power + names
          : power + names + (job === 3 ? goal(step, 'Send the names') : '');
    return (
      objectives(Number(powered) + Number(copied ?? primary) + Number(extra && step), extra ? 3 : 2) +
      '<ol>' +
      route +
      extract +
      '</ol>' +
      heading('Optional') +
      '<ol>' +
      goal(opened, 'Recorder', opened ? 'Played' : 'Not played') +
      (job === 1 ? '' : goal(shortcut, 'Freight door', shortcut ? 'Open' : 'Closed')) +
      '</ol>'
    );
  }
  if ('jobs' in outcome) {
    const { jobs } = outcome,
      done = jobs.filter((asked) => asked.done).length;
    return `${objectives(done, jobs.length)}<ol>${jobs.map(job).join('')}${extract}</ol>`;
  }
  const summary = objectives(Number(primary), 1);
  if ('machine' in outcome) {
    const { machine } = outcome,
      health = `${machine}% health left`,
      said = machine <= 0 ? 'Destroyed' : primary ? health : `Not finished, ${health}`;
    return `${summary}<ol>${goal(primary, 'Protect the machine', said)}${extract}</ol>`;
  }
  const { posts, armies } = outcome,
    ours = posts.filter((holder) => holder === 'ours').length,
    side = (name: string, whose: string, { left, full }: (typeof armies)[number]) =>
      `<div data-side="${whose}"><span><b>${name}</b><small>${left} of ${full} left</small></span><i style="--got:${full ? (100 * left) / full : 0}%"></i></div>`;
  return `${summary}<ol>${goal(primary, swept(outcome) ? 'Hold every command post' : 'Break the enemy army')}${extract}</ol>
 <div class="ouPosts" role="img" aria-label="${posts.map((holder, n) => `Post ${letters[n]!} is ${holders[holder ?? 'none']}`).join('. ')}."><small>You hold ${ours} of ${posts.length} posts</small>${posts
   .map((holder, n) => `<span class="brPost"${holder ? ` data-holder="${holder}"` : ''}><b>${letters[n]!}</b></span>`)
   .join('')}</div>
 <div class="ouArmies">${side('Your reinforcements', 'ours', armies[0])}${side('Enemy reinforcements', 'theirs', armies[1])}</div>`;
}

const actions: Record<FieldAction['kind'], readonly [name: string, done: string]> = {
  post: ['Outposts', 'secured'],
  rescue: ['Rescues', 'saved'],
  escort: ['Escorts', 'delivered'],
  intel: ['Patrol reports', 'retrieved'],
  recover: ['Vehicles', 'recovered'],
  nest: ['Satellite nests', 'destroyed'],
};

/** Side actions can turn out differently from the mission itself. Group repeated tasks by their actual fate. */
function fieldReport(field: Outcome['field'], required: boolean): string {
  if (!field?.sites.length) return '';
  const tasks = new Set(field.sites.map(({ kind }) => kind));
  const rows = [...tasks].map((kind) => {
    const [name, done] = actions[kind],
      sites = field.sites.filter((site) => site.kind === kind),
      count = (state: FieldAction['state']) => sites.filter((site) => site.state === state).length;
    const report = [
      [count('held'), done],
      [count('lost'), kind === 'intel' ? 'expired' : 'lost'],
      [count('moving'), 'en route'],
      [count('open'), 'open'],
    ]
      .filter(([n]) => n)
      .map(([n, word]) => `${n} ${word}`)
      .join(' · ');
    return goal(count('held') === sites.length, name, report);
  });
  return `<section class="ouGoals">${heading(`${text(field.ours)} garrison${required ? '' : ' · Optional'}`)}<ol>${rows.join('')}</ol></section>`;
}

function pay(paid: NonNullable<Outcome['paid']>, recovery: Outcome['recovery']): string {
  const rows = ([...currencies, 'weapon'] as const).flatMap((kind) => {
    const count = paid[kind],
      item = { kind, tier: 0 };
    return count
      ? [
          `<li style="--loot:${lootColor(item)}">${lootIcon(item)}<span><b>${count.toLocaleString('en-US')}</b><small>${lootName(item)}</small></span></li>`,
        ]
      : [];
  });
  if (recovery) {
    const supply = (count: number, label: string, art: string) => {
      if (count)
        rows.push(`<li>${art}<span><b>${count.toLocaleString('en-US')}</b><small>${label}</small></span></li>`);
    };
    for (const { item, tier, count } of recovery.goods)
      supply(count, (isPart(item) ? lootTier(tier) + ' ' : '') + itemName(item), `<i>${cargoIcon(item, tier)}</i>`);
    supply(recovery.medkit, 'Medpatch', lootIcon({ kind: 'medkit', tier: 0 }));
    for (const kind of ['frag', 'inferno', 'vortex'] as const)
      supply(recovery[kind], throwables[kind], lootIcon({ kind, tier: 0 }));
    supply(recovery.repairTool, 'Repair Tool', lootIcon({ kind: 'repair', tier: 0 }));
  }
  const lost = recovery?.lost ?? 0;
  return `<section class="ouPaid">${heading('Paid')}${
    rows.length ? `<ul>${rows.join('')}</ul>` : '<p>No pay for work left undone.</p>'
  }${lost ? `<p>${lost} packed ${lost === 1 ? 'stack' : 'stacks'} lost on extraction.</p>` : ''}</section>`;
}

const kills = (count: number) => `${count.toLocaleString('en-US')} ${count === 1 ? 'kill' : 'kills'}`;
// In Last Stand the player may take over a soldier from another commander's crew.
const badge = (you: boolean, commander: string) => {
  if (you && commander) return `<em>You · ${text(commander)}’s crew</em>`;
  return you ? '<em>You</em>' : commander ? `<em>${text(commander)}</em>` : '';
};
const one = ({ record, name, call, kills: count, status, you, of }: Returned, pad: number) =>
  `<li data-status="${status}"${you ? ' data-you' : ''}><canvas data-pad="${pad}" aria-hidden="true"${record ? '' : ' hidden'}></canvas>
 <span><b>${text(call)}${badge(you, of)}</b><small>${text(record ? `${record.rank}, ${name}` : name)}</small></span>
 <span class="ouFate"><b>${homecomings[status]}</b><small>${kills(count)}</small></span></li>`;

function squad(team: Outcome['team']): string {
  const out = team.filter(({ status }) => status !== 'left').length,
    title = team.length > 1 ? `Squad · ${out} of ${team.length} extracted` : 'Soldier';
  return `<section class="ouTeam">${heading(title)}<ol>${team.map(one).join('')}</ol></section>`;
}

export function outcomeCard(outcome: Outcome, steady = false): string {
  const { seconds, shared, paid, level, world, site, team, revives } = outcome,
    how = outcome.how === 'out' && team.some((one) => one.you && one.status === 'left') ? 'left' : outcome.how,
    kind = kindOf(outcome),
    own =
      kind === 'expedition' ? expeditionEnds(outcome) : kind === 'open' ? open : kind === 'conquest' ? fought : held,
    [title, line] = (team.length > 1 && together[how]) || own[how] || held[how],
    total = team.reduce((sum, each) => sum + each.kills, 0),
    // A short squad leaves room beside the primary objectives for the local force's report.
    order = 'jobs' in outcome ? outcome.order : undefined,
    field = fieldReport(outcome.field, order === 2 || order === 6),
    beside = team.length <= 2;
  return `<section id="outcome" role="dialog" aria-modal="true" aria-labelledby="dialogTitle" aria-describedby="ouLine" tabindex="-1" data-how="${how}"${kind === 'expedition' ? ' data-expedition' : ''}${steady ? ' data-reduced-motion' : ''}>
 <div class="brFrame"><header><img src="${artAt('pause/logo')}" alt="Stargrim"><h1>${text(world || 'Results')}</h1><span class="brWhere">${text(site)}</span></header>
 <div class="ouBody pScroll" tabindex="0" role="group" aria-label="Results">
 <section class="ouEnd"><i aria-hidden="true"></i><div><h2 id="dialogTitle">${title}</h2><p id="ouLine">${summaryLine(outcome, line)}</p></div>${facts(
   [
     ['Mission', (order && operations[order]?.title) || missionNames[kind]],
     ['Difficulty', difficulties[level]!],
     ['Time', clock(seconds)],
     ['Kills', total.toLocaleString('en-US')],
     ...(revives ? [['Revives left', `${revives[0]} of ${revives[1]}`] as const] : []),
   ],
 )}</section>
 <div class="ouDid"><section class="ouGoals">${goals(outcome)}</section>${paid ? pay(paid, outcome.recovery) : ''}${beside ? '' : field}${shared ? '<section id="outcomeFront" role="status"></section>' : ''}</div>
 <div class="ouDid">${squad(team)}${beside ? field : ''}</div>
 </div>
 <footer>${shared ? way('finish', 'Return to vessel', true) : way('finish', 'Leave') + way('retry', 'Go again', true)}</footer></div></section>`;
}

/** What the mission did in the war, once it is counted, a moment after the screen opens: false where none is up. */
export function outcomeFront(panel: ParentNode, { text: words, front }: Extract<MenuSaid, { kind: 'news' }>): boolean {
  const part = front && panel.querySelector('#outcomeFront');
  if (!part) return false;
  const width = (share: number) => `${(share * 100).toFixed(3)}%`;
  let bar = '';
  if (front.share) {
    const [was, now] = front.share;
    bar = `<div class="ouFront" style="--was:${width(was)};--now:${width(now)}"><small>Before ${frontPercent(was, true)}</small><i aria-hidden="true"></i><small>Now ${frontPercent(now, true)}</small></div>`;
  }
  part.innerHTML = `${heading(`Front at ${text(front.site)}`)}${bar}<p>${text(words)}</p>`;
  return true;
}

export function openOutcome(menus: Menus, menu: Outcome): void {
  const { panel } = menus;
  panel.classList.add('view-paused');
  panel.innerHTML = outcomeCard(menu, menus.prefs.steady);
  for (const canvas of panel.querySelectorAll<HTMLCanvasElement>('[data-pad]')) {
    const { record } = menu.team[Number(canvas.dataset['pad'])]!;
    if (record) void drawStarfarer(canvas, record, 'portrait').catch(() => (canvas.hidden = true));
  }
  if (!menu.shared) menus.click('retry', () => menus.choose({ kind: 'retry' }));
  menus.click('finish', () => menus.choose({ kind: 'finish' }));
}
