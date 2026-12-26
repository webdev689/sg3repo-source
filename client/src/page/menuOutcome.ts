// The results of a mission, in the planning screen's own frame: how it ended, each thing it asked, what it paid, what
// it did for its front, and what became of everyone who went.
import { artAt } from '../platform/art.ts';
import { difficulties } from '../platform/difficulty.ts';
import { lootIcon, lootName, partsIcon } from '../platform/loot.ts';
import type { MenuSaid } from '../platform/messages.ts';
import { type Asked, homecomings, type Outcome, type Returned } from '../platform/outcome.ts';
import { letters } from '../platform/postMark.ts';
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

/** The button the screen has the focus on: one a room ran has no other, as the next is chosen at the galaxy map. */
export const outcomeFirst = ({ shared }: Outcome) => (shared ? 'finish' : 'retry');

const kindOf = (outcome: Outcome) => ('jobs' in outcome ? 'open' : 'posts' in outcome ? 'conquest' : 'hold');
const way = (id: 'finish' | 'retry', label: string, first = false) =>
  `<button type="button" id="${id}"${first ? ' class="ouFirst"' : ''}>${label}</button>`;
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;
const facts = (rows: readonly (readonly [string, string])[]) =>
  `<dl>${rows.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>`;

/** One thing the mission asked, with a mark for whether it was done beside the words for it. */
const goal = (done: boolean, asks: string, said = done ? 'Done' : 'Not done') =>
  `<li${done ? ' data-done' : ''}><i aria-hidden="true"></i><b>${asks}</b><small>${said}</small></li>`;
function job(asked: Asked) {
  if (asked.task === 'carry') return goal(asked.done, 'Load the power cell');
  if (asked.task === 'machine')
    return goal(asked.done, 'Run the machine', asked.done ? 'Done' : asked.started ? 'Not finished' : 'Not started');
  const { done, left, nests } = asked;
  return goal(done, nests === 1 ? 'Break the nest' : `Break ${nests} nests`, done ? 'Done' : `${left} left`);
}
const holders = { ours: 'yours', theirs: 'the enemy’s', none: 'nobody’s' } as const;

function goals(outcome: Outcome): string {
  const { how } = outcome,
    extract = goal(how === 'out', 'Extract');
  if ('jobs' in outcome) {
    const { jobs } = outcome,
      done = jobs.filter((asked) => asked.done).length + Number(how === 'out');
    return `${heading(`Objectives ${done} / ${jobs.length + 1}`)}<ol>${jobs.map(job).join('')}${extract}</ol>`;
  }
  if ('machine' in outcome) {
    const { machine } = outcome,
      said = machine > 0 ? `${machine}% health left` : 'Destroyed';
    return `${heading('Objectives')}<ol>${goal(how === 'out' || how === 'left', 'Protect the machine', said)}${extract}</ol>`;
  }
  const { posts, armies } = outcome,
    ours = posts.filter((holder) => holder === 'ours').length,
    side = (name: string, whose: string, { left, full }: (typeof armies)[number]) =>
      `<div data-side="${whose}"><span><b>${name}</b><small>${left} of ${full} left</small></span><i style="--got:${full ? (100 * left) / full : 0}%"></i></div>`;
  return `${heading('Objectives')}<ol>${goal(how === 'out' || how === 'left', 'Break the enemy army')}${extract}</ol>
 <div class="ouPosts" role="img" aria-label="${posts.map((holder, n) => `Post ${letters[n]!} is ${holders[holder ?? 'none']}`).join('. ')}."><small>You hold ${ours} of ${posts.length} posts</small>${posts
   .map((holder, n) => `<span class="brPost"${holder ? ` data-holder="${holder}"` : ''}><b>${letters[n]!}</b></span>`)
   .join('')}</div>
 <div class="ouArmies">${side('Your reinforcements', 'ours', armies[0])}${side('Enemy reinforcements', 'theirs', armies[1])}</div>`;
}

function pay(paid: NonNullable<Outcome['paid']>, recovery: Outcome['recovery']): string {
  const rows = (['credits', 'alloy', 'shards', 'weapon'] as const).flatMap((kind) => {
    const count = paid[kind],
      item = { kind, tier: 0 };
    return count
      ? [
          `<li>${lootIcon(item)}<span><b>${count.toLocaleString('en-US')}</b><small>${lootName(item)}</small></span></li>`,
        ]
      : [];
  });
  if (recovery) {
    const supply = (count: number, label: string, art: string) => {
      if (count)
        rows.push(`<li>${art}<span><b>${count.toLocaleString('en-US')}</b><small>${label}</small></span></li>`);
    };
    supply(recovery.parts, 'Parts', partsIcon);
    supply(recovery.medkit, 'Medpatch', lootIcon({ kind: 'medkit', tier: 0 }));
    supply(recovery.frag, 'Frag', lootIcon({ kind: 'frag', tier: 0 }));
    supply(recovery.repairTool, 'Repair Tool', lootIcon({ kind: 'repair', tier: 0 }));
  }
  const lost = recovery?.lost ?? 0;
  return `<section class="ouPaid">${heading('Paid')}${
    rows.length ? `<ul>${rows.join('')}</ul>` : '<p>No pay for work left undone.</p>'
  }${lost ? `<p>${lost} packed ${lost === 1 ? 'stack' : 'stacks'} lost on extraction.</p>` : ''}</section>`;
}

const kills = (count: number) => `${count.toLocaleString('en-US')} ${count === 1 ? 'kill' : 'kills'}`;
const one = ({ record, name, call, kills: count, status, you, of }: Returned, pad: number) =>
  `<li data-status="${status}"${you ? ' data-you' : ''}><canvas data-pad="${pad}" aria-hidden="true"${record ? '' : ' hidden'}></canvas>
 <span><b>${text(call)}${you ? '<em>You</em>' : of ? `<em>${text(of)}</em>` : ''}</b><small>${text(record ? `${record.rank}, ${name}` : name)}</small></span>
 <span class="ouFate"><b>${homecomings[status]}</b><small>${kills(count)}</small></span></li>`;

export function outcomeCard(outcome: Outcome, steady = false): string {
  const { how, seconds, shared, paid, level, world, site, team, revives } = outcome,
    kind = kindOf(outcome),
    own = kind === 'open' ? open : kind === 'conquest' ? fought : held,
    [title, line] = (team.length > 1 && together[how]) || own[how] || held[how],
    total = team.reduce((sum, each) => sum + each.kills, 0);
  return `<section id="outcome" role="dialog" aria-modal="true" aria-labelledby="dialogTitle" aria-describedby="ouLine" tabindex="-1" data-how="${how}"${steady ? ' data-reduced-motion' : ''}>
 <div class="brFrame"><header><img src="${artAt('pause/logo')}" alt="Stargrim"><h1>${text(world || 'Results')}</h1><span class="brWhere">${text(site)}</span></header>
 <div class="ouBody pScroll" tabindex="0" role="group" aria-label="Results">
 <section class="ouEnd"><i aria-hidden="true"></i><div><h2 id="dialogTitle">${title}</h2><p id="ouLine">${line}</p></div>${facts(
   [
     ['Mission', missionNames[kind]],
     ['Difficulty', difficulties[level]!],
     ['Time', clock(seconds)],
     ['Kills', total.toLocaleString('en-US')],
     ...(revives ? [['Revives left', `${revives[0]} of ${revives[1]}`] as const] : []),
   ],
 )}</section>
 <div class="ouDid"><section class="ouGoals">${goals(outcome)}</section>${paid ? pay(paid, outcome.recovery) : ''}${shared ? '<section id="outcomeFront" role="status"></section>' : ''}</div>
 <section class="ouTeam">${heading(team.length > 1 ? 'Squad' : 'Soldier')}<ol>${team.map(one).join('')}</ol></section>
 </div>
 <footer>${shared ? way('finish', 'Return to vessel', true) : way('finish', 'Leave') + way('retry', 'Go again', true)}</footer></div></section>`;
}

/** What the mission did in the war, once it is counted, a moment after the screen opens: false where none is up. */
export function outcomeFront(panel: ParentNode, { text: words, front }: Extract<MenuSaid, { kind: 'news' }>): boolean {
  const part = front && panel.querySelector('#outcomeFront');
  if (!part) return false;
  const [was, now] = (front.share ?? []).map((share) => `${(share * 100).toFixed(1)}%`),
    bar = now ? `<div class="ouFront" style="--was:${was};--now:${now}" aria-hidden="true"></div>` : '';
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
