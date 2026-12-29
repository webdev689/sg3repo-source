// The Titles card: every seal beside the page of the one picked, with how far its tasks are and what wears its title.
import { type Title, noTitle, titleOf, titles } from '../../../shared/crew/titles.ts';
import { type TitleRecord, progressOf, taskDone, tasksDone } from '../../../shared/crew/titleTasks.ts';
import { inspect, showInspection } from './inspect.ts';
import { sealShield } from './sealShield.ts';
import { inspectionTitle } from './starfarerCard.ts';
import { ribbon, titleCaption, type TitleList } from './titleBand.ts';

const NONE: TitleRecord = { earned: [], tasks: {} };
const sealIcon =
  '<svg class="sfIdIcon" viewBox="0 0 36 44" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M3 0H33L36 3V24C36 32 28 38.5 18 44C8 38.5 0 32 0 24V3ZM18 9 20.6 16.4H28L22 21 24.2 28.5 18 24 11.8 28.5 14 21 8 16.4H15.4Z"/></svg>';
const count = (value: number) => value.toLocaleString('en-US');
const earnedOf = ({ record }: TitleList) => record?.earned ?? [];

export const titleCount = (list: TitleList): string => (list.record ? `${earnedOf(list).length}/${titles.length}` : '');

/** The button that opens the card, with how many titles are theirs. */
export function titlesButton(list?: TitleList): string {
  if (!list) return '';
  const fresh = list.fresh.size ? '<i class="tiNew" title="New"></i>' : '';
  return `<button class="foAction" id="tiOpen" type="button" aria-haspopup="dialog" aria-controls="tiCard">${sealIcon} Titles <b>${titleCount(list)}</b>${fresh}</button>`;
}

const bar = (have: number, all: number, label: string) =>
  `<div class="tiBar" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="${all}" aria-valuenow="${have}"><i style="width:${(100 * have) / all}%"></i></div>`;

function seal(title: Title, list: TitleList, picked: number) {
  const { id, name, through, tasks } = title;
  const earned = earnedOf(list).includes(id) || list.current === id;
  const done = tasksDone(title, list.record ?? NONE);
  const state = list.current === id ? 'Equipped' : earned ? 'Earned' : through;
  return `<button type="button" data-seal="${id}" aria-pressed="${id === picked}"${earned ? ' data-earned' : ''}${list.current === id ? ' data-worn' : ''}>
 ${sealShield(title, earned)}<span><b>${name}</b><small>${state}</small>${bar(done, tasks.length, `${name} tasks`)}</span>${list.fresh.has(id) ? '<i class="tiNew" title="New"></i>' : ''}</button>`;
}

function page(title: Title, list: TitleList) {
  const { id, name, through, ink, field, tasks } = title;
  const record = list.record ?? NONE;
  const worn = list.current === id;
  const earned = record.earned.includes(id) || worn;
  const done = tasksDone(title, record);
  const kept = earned && done < tasks.length;
  const note = !list.online
    ? 'Tasks count on missions flown online.'
    : !list.record
      ? 'Waiting for your record. Open this again in a moment.'
      : kept
        ? 'Yours for the level you had reached.'
        : earned
          ? 'Every task complete.'
          : 'Complete every task to earn the title.';
  const wear =
    earned && list.record
      ? `<button type="button" class="foAction" data-title="${worn ? noTitle : id}" aria-pressed="false">${worn ? 'Unequip' : 'Equip'}</button>`
      : '';
  const rows = tasks.map((task) => {
    const have = progressOf(task, record);
    const full = taskDone(task, record);
    return `<li${full ? ' data-done' : ''}><i class="tiMark" aria-hidden="true"></i><b>${task.name}</b><span>${full ? 'Done' : `${count(have)} / ${count(task.target)}`}</span>
 <p>${task.words}</p>${bar(have, task.target, task.name)}</li>`;
  });
  return `<div class="tiHero" style="--cloth:${field};--ribbon:${ink}">${sealShield(title, earned)}
 <div class="tiAbout"><small>${through}</small><h3${ribbon(name)}>${name}</h3>
 <div class="tiTotal"><span>Tasks</span><b>${done} / ${tasks.length}</b></div>${bar(done, tasks.length, 'Title progress')}
 <p>${note}</p></div>${wear}</div>
 <ul class="tiTasks" aria-label="Tasks">${rows.join('')}</ul>`;
}

const contents = (list: TitleList, picked: Title) =>
  `<div class="tiSeals" role="group" aria-label="Titles">${titles.map((title) => seal(title, list, picked.id)).join('')}</div>
 <section class="tiPage">${page(picked, list)}</section>`;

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
    list.open(picked.id);
    body.innerHTML = contents(list, picked);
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
