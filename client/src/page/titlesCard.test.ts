import assert from 'node:assert/strict';
import { test } from 'node:test';
import { noTitle, titles } from '../../../shared/crew/titles.ts';
import type { TitleRecord } from '../../../shared/crew/titleTasks.ts';
import { commanderLook } from './commanderLook.ts';
import { commanderStorage, forgetCommander } from './commanderStorage.ts';
import { dressingRoom } from './commanderWardrobe.ts';
import { openPage, settled } from './deskPageForTests.ts';
import { cardPad } from './inspect.ts';
import type { RecruitStore } from '../../../shared/crew/recruitSave.ts';
import { titleCaption, titleList } from './titleBand.ts';
import { titlesButton, titlesDialog, wireTitles } from './titlesCard.ts';

const record: TitleRecord = {
  earned: [9, 12],
  tasks: { operations: 100, 'operation-regions': ['a/one', 'a/two'], 'defense-kills': 1240, stands: 25 },
};
function browser() {
  const data = new Map<string, string>();
  const storage = () => ({
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  });
  return { data, storage };
}
const online = { alias: 'Kestrel', online: true };

test('every title is shown with how far it is, and only the page of an earned one offers to equip it', () => {
  const html = titlesDialog(titleList({ ...online, record, worn: 12 }));
  assert.equal(html.match(/data-seal=/g)?.length, titles.length);
  assert.match(
    html,
    /data-seal="12" aria-pressed="true" data-earned data-worn>[\s\S]*?Pathfinder<\/b><small>Equipped<i>1\/5/,
  );
  // A piece of the bar for each task, as full as the task is.
  assert.match(
    html,
    /aria-label="Pathfinder tasks"[^>]*aria-valuenow="1"><i style="--share:100.0%"><\/i><i style="--share:8.0%">/,
  );
  assert.match(html, /data-seal="9" aria-pressed="false" data-earned>[\s\S]*?Signal Keeper<\/b><small>Earned/);
  assert.match(html, /data-seal="15" aria-pressed="false">[\s\S]*?Dust Walker<\/b><small>Expeditions/);
  assert.match(html, /<li data-done>[\s\S]*?Open Country[\s\S]*?<span>Done/);
  assert.match(html, /New Ground<\/b><span>2 \/ 25<[\s\S]*?aria-valuemax="25" aria-valuenow="2"/);
  assert.match(html, /data-title="0">Unequip/);
  assert.match(html, /Yours for the level you had reached\./, 'held from before the tasks');
  assert.doesNotMatch(titlesDialog(titleList({ ...online, record: { earned: [], tasks: {} } })), /data-title=/);
  assert.match(titlesButton(titleList({ ...online, record })), /Titles <b>2\/6<\/b>/);
});

test('a title is worn only once it is theirs, and the one worn still shows while the accounts have not said', () => {
  const worn: number[] = [];
  const list = titleList({ ...online, record }, (title) => worn.push(title));
  for (const id of [8, 1, 15, noTitle, 12, 12]) list.select(id);
  assert.deepEqual([list.current, worn], [12, [12]]);
  assert.equal(titleList({ ...online, record, worn: 24 }).current, noTitle, 'chosen, and not theirs');
  assert.equal(titleList({ ...online, record: { ...record, earned: [8] }, worn: 8 }).current, noTitle, 'retired');
  const unsaid = titleList({ ...online, worn: 24 }, (title) => worn.push(title));
  assert.equal(unsaid.current, 24);
  unsaid.select(noTitle);
  assert.deepEqual([unsaid.current, worn.length], [24, 1]);
  assert.match(titlesDialog(unsaid), /Reopen the pause menu to load your record/);
  assert.equal(titleList({ alias: 'Kestrel', worn: 9 }).current, noTitle, 'alone, none was ever earned');
  assert.match(titlesDialog(titleList({ alias: 'Kestrel' })), /Tasks count on missions flown online/);
});

test('the band keeps a title’s own case in the heading face, on the card, the ID and over the name alike', () => {
  assert.match(titleCaption(24), /ccRibbon[^>]*>Warden of Raum</);
  assert.doesNotMatch(titleCaption(8), /ccRibbon/);
  const list = titleList({ ...online, record, worn: 9 });
  const wardrobe = dressingRoom({}, true, { outfit: [4], headset: [0] }, list);
  assert.match(
    wardrobe,
    /aria-controls="tiCard"><small>Title<i>2\/6<\/i><\/small><b data-value="title" class="ccRibbon"/,
  );
  assert.match(commanderLook, /#pause \.ccRibbon,[^{]+\{[^}]*var\(--title\)[^}]*text-transform:none/);
});

test('a title is marked new from when it is earned until its page is opened, for that commander alone', () => {
  const { storage } = browser();
  const fresh = (earned: number[], kept: () => RecruitStore = storage) =>
    titleList({ ...online, record: { earned, tasks: {} } }, undefined, kept);
  assert.deepEqual([...fresh([9]).fresh], [], 'what they had already is not new');
  const list = fresh([9, 12, 15]);
  assert.deepEqual([...list.fresh], [12, 15]);
  assert.match(titlesButton(list), /tiNew/);
  list.open(12);
  assert.deepEqual([...fresh([9, 12, 15]).fresh], [15]);
  assert.deepEqual([...fresh([12, 18], commanderStorage(storage, 1)).fresh], [], 'another slot’s commander');
  forgetCommander(storage, online.alias, true);
  assert.deepEqual([...fresh([12]).fresh], [], 'and one who takes the slot');
  const refused = () => {
    throw Error('refused');
  };
  assert.deepEqual([...fresh([9], refused).fresh], []);
});

test('the card turns to a seal’s page, wears its title everywhere at once, and gives the focus back', async () => {
  const page = openPage();
  const shown: unknown[] = [];
  Object.assign(globalThis, {
    devicePixelRatio: 1,
    ResizeObserver: class {
      observe = (canvas: unknown) => shown.push(canvas);
      unobserve = () => undefined;
    },
    ImageData: class {},
    OffscreenCanvas: class {
      getContext = () => ({ putImageData: () => undefined });
    },
  });
  const worn: number[] = [];
  const list = titleList({ ...online, record }, (title) => worn.push(title));
  page.body.innerHTML = `${titleCaption(list.current)}${titlesButton(list)}<b data-value="title">No title</b>${titlesDialog(list)}`;
  wireTitles(page.body as unknown as HTMLElement, list);
  page.find('#tiOpen').click();
  assert.ok(page.find('#tiCard').open);
  const seals = page.querySelectorAll('canvas[data-shield]');
  assert.equal(seals.length, titles.length + 1, 'every title’s seal, and the open page’s');
  assert.ok(seals.every((seal, index) => shown[index] === seal));
  page.find('[data-seal="9"]').click();
  assert.match(page.find('.tiPage').textContent, /Still Transmitting/);
  assert.ok(page.activeElement.matches('[data-seal="9"]'));
  page.find('.tiPage [data-title]').click();
  assert.deepEqual([worn, page.find('.tiPage [data-title]').textContent], [[9], 'Unequip']);
  for (const shown of ['[data-commander-title]', '[data-value="title"]'])
    assert.equal(page.find(shown).textContent, 'Signal Keeper');
  page.find('.tiPage [data-title]').click();
  assert.deepEqual([worn, page.find('[data-commander-title]').textContent], [[9, noTitle], 'Commander']);
  cardPad(page.find('#tiCard') as unknown as HTMLDialogElement, (asked) => asked === 13);
  assert.ok(page.find('#tiCard').open && !page.activeElement.matches('[data-title]'), 'the pad walks its buttons');
  page.find('#tiClose').click();
  await settled();
  assert.ok(page.activeElement === page.find('#tiOpen'));
});
