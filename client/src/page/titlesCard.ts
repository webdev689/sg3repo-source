// The Titles card: every seal beside the page of the one picked, with how far its tasks are and what wears its title.
import { type Title, noTitle, titleOf, titles } from '../../../shared/crew/titles.ts';
import { type TitleRecord, progressOf, taskDone, tasksDone } from '../../../shared/crew/titleTasks.ts';
import { full } from '../platform/quantity.ts';
import { inspect, showInspection } from './inspect.ts';
import { sealShield, showSeals } from './sealShield.ts';
import { inspectionTitle } from './starfarerCard.ts';
import { ribbon, titleCaption, type TitleList } from './titleBand.ts';

const NONE: TitleRecord = { earned: [], tasks: {} };
const sealIcon =
  '<svg class="sfIdIcon" viewBox="0 0 40 48" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M4 4H14L16 1H24L26 4H36L40 8V29C39 37 31 44 20 48C9 44 1 37 0 29V8ZM20 12 22.8 20.2H31L24.4 25.2 26.8 33.4 20 28.4 13.2 33.4 15.6 25.2 9 20.2H17.2Z"/></svg>';
const earnedOf = ({ record }: TitleList) => record?.earned ?? [];

const newMark = '<i class="tiNew" role="img" aria-label="New" title="New"></i>';

export const titleCount = (list: TitleList): string => (list.record ? `${earnedOf(list).length}/${titles.length}` : '');

/** The button that opens the card, with how many titles are theirs. */
export function titlesButton(list?: TitleList): string {
  if (!list) return '';
  const fresh = list.fresh.size ? newMark : '';
  return `<button class="foAction" id="tiOpen" type="button" aria-haspopup="dialog" aria-controls="tiCard">${sealIcon} Titles <b>${titleCount(list)}</b>${fresh}</button>`;
}

/** A bar with a piece for each of `shares`, filled by as much, read out as `have` of `all` where it has a `label`. */
const bar = (shares: readonly number[], have = 0, all = 1, label = '') =>
  `<div class="tiBar" ${label ? `role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="${all}" aria-valuenow="${have}"` : 'aria-hidden="true"'}>${shares.map((share) => `<i style="--share:${(100 * share).toFixed(1)}%"></i>`).join('')}</div>`;
/** How full each task of a title is. */
const sharesOf = ({ tasks }: Title, record: TitleRecord) => tasks.map((task) => progressOf(task, record) / task.target);

function seal(title: Title, list: TitleList, picked: number) {
  const { id, name, through, tasks } = title;
  const earned = earnedOf(list).includes(id) || list.current === id;
  const record = list.record ?? NONE;
  const state = list.current === id ? 'Equipped' : earned ? 'Earned' : through;
  return `<button type="button" data-seal="${id}" aria-pressed="${id === picked}"${earned ? ' data-earned' : ''}${list.current === id ? ' data-worn' : ''}>
 ${sealShield(title, earned)}<span><b>${name}</b><small>${state}<i>${tasksDone(title, record)}/${tasks.length}</i></small>${bar(sharesOf(title, record))}</span>${list.fresh.has(id) ? newMark : ''}</button>`;
}

function page(title: Title, list: TitleList, fresh = false) {
  const { id, name, through, ink, field, tasks } = title;
  const record = list.record ?? NONE;
  const worn = list.current === id;
  const earned = record.earned.includes(id) || worn;
  const done = tasksDone(title, record);
  const kept = earned && done < tasks.length;
  const note = !list.online
    ? 'Tasks count on missions flown online.'
    : !list.record
      ? 'Reopen the pause menu to load your record.'
      : kept
        ? 'Yours for the level you had reached.'
        : earned
          ? 'Every task complete.'
          : 'Complete every task to earn the title.';
  const wear =
    earned && list.record
      ? `<button type="button" class="foAction" data-title="${worn ? noTitle : id}">${worn ? 'Unequip' : 'Equip'}</button>`
      : '';
  const rows = tasks.map((task) => {
    const have = progressOf(task, record);
    const done = taskDone(task, record);
    return `<li${done ? ' data-done' : ''}><i class="tiMark" aria-hidden="true"></i><b>${task.name}</b><span>${done ? 'Done' : `${full(have)} / ${full(task.target)}`}</span>
 <p>${task.words}</p>${bar([have / task.target], have, task.target, task.name)}</li>`;
  });
  // The first time an earned title's page opens, gold runs down over the gunmetal it was.
  const shield = `${fresh ? sealShield(title, false) : ''}${sealShield(title, earned)}`;
  return `<div class="tiHero" style="--cloth:${field};--ribbon:${ink}"><div class="tiSeal">${shield}${earned ? '<i class="tiGlint"></i>' : ''}</div>
 <div class="tiAbout"><small>${through}</small><h3${ribbon(name)}>${name}</h3>
 <div class="tiTotal"><span>Tasks</span><b>${done} / ${tasks.length}</b></div>${bar(sharesOf(title, record), done, tasks.length, `${name} tasks`)}
 <p>${note}</p></div>${wear}</div>
 <ul class="tiTasks" aria-label="Tasks">${rows.join('')}</ul>`;
}

const contents = (list: TitleList, picked: Title, fresh = false) =>
  `<div class="tiSeals" role="group" aria-label="Titles">${titles.map((title) => seal(title, list, picked.id)).join('')}</div>
 <section class="tiPage">${page(picked, list, fresh)}</section>`;

export function titlesDialog(list?: TitleList): string {
  if (!list) return '';
  return `<dialog id="tiCard" aria-labelledby="tiTitle">${inspectionTitle('ti', 'Titles', sealIcon)}
 <div class="tiBody">${contents(list, titleOf(list.current) ?? titles[0]!)}</div></dialog>`;
}

/** Opens the card from each button that names it, turns its pages, and wears what is picked there. */
export function wireTitles(root: HTMLElement, list: TitleList): void {
  const openers = root.querySelectorAll<HTMLButtonElement>('[aria-controls="tiCard"]');
  let from = openers[0]!;
  const card = inspect(root, '#ti', undefined, () => from);
  const body = card.querySelector<HTMLElement>('.tiBody')!;
  let picked = titleOf(list.current) ?? titles[0]!;
  const show = (focus?: string) => {
    const fresh = list.fresh.has(picked.id);
    list.open(picked.id);
    body.innerHTML = contents(list, picked, fresh);
    showSeals(body);
    if (focus) body.querySelector<HTMLButtonElement>(focus)?.focus({ preventScroll: true });
    if (!list.fresh.size) for (const mark of root.querySelectorAll('#tiOpen .tiNew')) mark.remove();
  };
  for (const opener of openers)
    opener.onclick = () => {
      from = opener;
      show();
      showInspection(card);
    };
  body.onclick = (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-seal],[data-title]');
    if (!button) return;
    const { seal: id, title } = button.dataset;
    if (id !== undefined) {
      picked = titleOf(Number(id)) ?? picked;
      return show(`[data-seal="${picked.id}"]`);
    }
    list.select(Number(title));
    show('[data-title]');
    const name = titleOf(list.current)?.name;
    for (const shown of root.querySelectorAll('[data-value="title"]'))
      shown.outerHTML = `<b data-value="title"${ribbon(name)}>${name ?? 'No title'}</b>`;
    for (const shown of root.querySelectorAll('[data-commander-title]')) shown.outerHTML = titleCaption(list.current);
  };
}
