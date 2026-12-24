// The vessel's large screen as markup: its frame, its three lists and what each choice in them shows. What it sells
// and for how much is `platform/vesselModules.ts` and `platform/ordnance.ts`; the rules hold the same and decide.
import type { commandFunds } from '../../../shared/crew/commandRecord.ts';
import { artAt } from '../platform/art.ts';
import { liveryOf, patternOf } from '../platform/liveries.ts';
import { currencies, lootIcon, lootName } from '../platform/loot.ts';
import type { OperationsMenu } from '../platform/operations.ts';
import { type Ordnance, ordnance, ordnanceKinds, RANK_ALLOY, rankOf, type Rank } from '../platform/ordnance.ts';
import { LEVEL_ALLOY, LEVELS, levelsOf, modules } from '../platform/vesselModules.ts';
import { balance } from './commanderCard.ts';
import { registryFields } from './menuText.ts';
import { plainText } from './starfarerService.ts';

export const tabs = ['Vessel', 'Ordnance', 'Modules'] as const;

/** What the player has picked in the lists: a level of a module, and a piece of ordnance. */
export interface Picked {
  readonly module: number;
  readonly level: number;
  readonly ordnance: string;
}

/** What can be bought of what is picked: its price, or none where there is nothing more to buy; the button's words, or
 *  what it is instead; and, while it cannot be bought, the way there. */
export interface Offer {
  readonly price: number | null;
  readonly ready: boolean;
  readonly word: string;
  readonly said: string;
}

const levelName = (module: number, level: number): string => `${modules[module]!.name} ${LEVELS[level - 1]}`;

function priced(price: number, held: number, word: string): Offer {
  const short = price - held;
  if (short <= 0) return { price, ready: true, word, said: '' };
  return { price, ready: false, word: 'Not enough Alloy', said: `You need ${short} more Alloy from missions.` };
}

/** What `level` of `module` costs a commander who has `menu`. */
export function moduleOffer({ modules: fitted, bank }: OperationsMenu, module: number, level: number): Offer {
  const now = levelsOf(fitted)[module]!;
  if (level <= now) return { price: null, ready: false, word: 'Fitted', said: '' };
  const price = LEVEL_ALLOY[level - 1]!;
  if (level === now + 1) return priced(price, bank.alloy, 'Hold to upgrade');
  const before = levelName(module, level - 1);
  return { price, ready: false, word: `Needs ${before}`, said: `Fit ${before} first.` };
}

const moduleOf = (piece: Ordnance): number => ordnanceKinds.find(({ id }) => id === piece.kind)!.module;

/** What the next rank of `piece` costs a commander who has `menu`. */
export function ordnanceOffer({ modules: fitted, ordnance: bought, bank }: OperationsMenu, piece: Ordnance): Offer {
  if (!piece.ranks.length) return { price: null, ready: false, word: 'In development', said: '' };
  const rank = rankOf(piece, bought);
  const word = rank === 1 ? 'Rank 1' : 'Highest rank';
  if (rank === piece.ranks.length) return { price: null, ready: false, word, said: '' };
  const price = RANK_ALLOY[rank]!;
  const module = moduleOf(piece);
  if (levelsOf(fitted)[module]! >= rank) return priced(price, bank.alloy, rank ? 'Hold to upgrade' : 'Hold to unlock');
  const needs = levelName(module, rank);
  return { price, ready: false, word: `Needs ${needs}`, said: `Fit ${needs} in Modules first.` };
}

type Mark = 'done' | 'open' | 'locked' | 'work';
const icon = (id: string): string => `<canvas class="opIcon" width="18" height="16" data-icon="${id}"></canvas>`;

const row = (data: string, name: string, note: string, mark: Mark, picked: boolean, before = ''): string =>
  `<button type="button" class="opRow" ${data} data-mark="${mark}" aria-pressed="${picked}">${before}<b>${name}</b>` +
  `<small>${note}</small><i class="opMark" aria-hidden="true"></i>${mark === 'locked' ? '<span class="sr">Locked</span>' : ''}</button>`;

const section = (name: string, count: string, rows: string): string =>
  `<div class="opSect" role="group" aria-label="${name}"><div class="opHead"><h4>${name}</h4><small>${count}</small></div>${rows}</div>`;

/** The modules, each with its levels in the order they are bought. */
export function moduleList(menu: OperationsMenu, picked: Picked): string {
  const levels = levelsOf(menu.modules);
  return modules
    .map(({ id, name }, module) => {
      const rows = LEVELS.map((_level, index) => {
        const level = index + 1;
        const { price } = moduleOffer(menu, module, level);
        const mark = price === null ? 'done' : level === levels[module]! + 1 ? 'open' : 'locked';
        const data = `id="op-${id}-${level}" data-module="${module}" data-level="${level}"`;
        const note = price === null ? 'Fitted' : `${price} Alloy`;
        return row(data, levelName(module, level), note, mark, picked.module === module && picked.level === level);
      });
      return section(name, `${levels[module]} / ${LEVELS.length}`, rows.join(''));
    })
    .join('');
}

/** The ordnance, by kind, with the rank the commander has of each. */
export function ordnanceList(menu: OperationsMenu, picked: Picked): string {
  return ordnanceKinds
    .map(({ id: kind, name }) => {
      const pieces = ordnance.filter((piece) => piece.kind === kind);
      const has = pieces.filter((piece) => rankOf(piece, menu.ordnance) > 0).length;
      const rows = pieces.map((piece) => {
        const rank = rankOf(piece, menu.ordnance);
        const mark = !piece.ranks.length ? 'work' : rank ? 'done' : 'open';
        const place = menu.brought.indexOf(piece.id) + 1;
        const has = place ? `Brought, ${place}` : `Rank ${rank}`;
        const note = !piece.ranks.length ? 'In development' : rank ? has : `${RANK_ALLOY[0]} Alloy`;
        const data = `id="op-${piece.id}" data-ordnance="${piece.id}"`;
        return row(data, piece.name, note, mark, picked.ordnance === piece.id, icon(piece.id));
      });
      return section(name, `${has} / ${pieces.length}`, rows.join(''));
    })
    .join('');
}

/** The vessel's name and paint, to change. */
export const vesselForm = `<form id="registry" autocomplete="off" novalidate>${registryFields}</form>`;

const named = (over: string, name: string, about: string): string =>
  `<div class="opName"><h4>${over}</h4><h2>${name}</h2><p>${about}</p></div>`;
const box = (name: string, inside: string): string => `<section><h4>${name}</h4>${inside}</section>`;
const chips = (pieces: readonly Ordnance[], rank?: (piece: Ordnance) => string): string =>
  `<ul class="opChips">${pieces.map((piece) => `<li>${icon(piece.id)}<span>${piece.name}</span>${rank ? `<b>${rank(piece)}</b>` : ''}</li>`).join('')}</ul>`;

/** The foot of the screen's right half: the price and the button that pays it once it is held, or what there is
 *  instead. `key` is what works the button besides a press on it. */
function buying({ price, ready, word, said }: Offer, key: string): string {
  const status = `<p id="opSaid">${said}</p>`;
  if (price === null) return `${status}<div class="opBuy"><div><span>Status</span><b>${word}</b></div></div>`;
  return (
    `${status}<div class="opBuy"><div><span>Price</span><b>${lootIcon({ kind: 'alloy', tier: 0 })}${price} Alloy</b></div>` +
    `<button type="button" id="opBuy" aria-describedby="opSaid"${ready ? '' : ' aria-disabled="true"'}><i></i>${ready ? key : ''}<span>${word}</span></button></div>`
  );
}

/** What the screen is worked with. Its style shows the hints for that and hides the rest, so a hand that goes from one
 *  to another changes nothing under it. */
export const workedBy = ({ pad, touch }: OperationsMenu): string => (touch ? 'touch' : pad ? 'pad' : 'keys');
const keycap = (key: string, button: string): string => `<kbd><span>${key}</span><span>${button}</span></kbd>`;

export function moduleDetail(menu: OperationsMenu, { module, level }: Picked): string {
  const { opens, adds } = modules[module]!;
  const kinds = ordnanceKinds.filter((kind) => kind.module === module).map(({ id }) => id);
  const pieces = ordnance.filter(({ kind }) => kinds.includes(kind));
  const sold = pieces.some(({ ranks }) => ranks.length > level);
  const what = `Rank ${level + 1} of your ${opens}. ${sold ? 'Buy each rank in Ordnance.' : 'Those ranks are still in development.'}`;
  return (
    named('Vessel module', levelName(module, level), adds[level - 1]!) +
    `<div class="opTwo">${box('Opens', `<p>${what}</p>`)}${box('Ordnance it is for', chips(pieces))}</div>` +
    buying(moduleOffer(menu, module, level), keycap('Enter', 'A'))
  );
}

const lasts = (seconds: number): string => {
  const [minutes, over] = [Math.floor(seconds / 60), seconds % 60];
  return [minutes && `${minutes} min`, over && `${over} s`].filter(Boolean).join(' ');
};
const many = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : one === 'pass' ? 'es' : 's'}`;
const gives = ({ wait, calls, passes, rearm }: Rank): string => {
  if (passes !== undefined)
    return `${many(passes, 'pass')}, ${wait ? `${lasts(wait)} apart, ` : ''}then ${lasts(rearm!)} to rearm`;
  return [wait === undefined ? '' : `${lasts(wait)} wait`, calls === undefined ? '' : many(calls, 'call')]
    .filter(Boolean)
    .join(', ');
};

/** The four places the call menu keeps in a mission, and what is in each. A press puts `piece` there, and what it had
 *  goes where `piece` was. */
function places(menu: OperationsMenu, piece: Ordnance): string {
  const has = rankOf(piece, menu.ordnance) > 0;
  const each = menu.brought.map((id, place) => {
    const there = ordnance.find((one) => one.id === id)!;
    const here = id === piece.id;
    return (
      `<button type="button" class="opBring" id="opBring${place}" data-place="${place}" aria-pressed="${here}"` +
      `${has ? '' : ' aria-disabled="true"'} aria-label="Place ${place + 1}, ${there.name}${here ? '' : `. Put ${piece.name} here`}">` +
      `<b>${place + 1}</b>${icon(id)}<span>${there.name}</span></button>`
    );
  });
  const said = has ? 'Pick a place to bring this in' : 'Unlock it to bring it';
  return `<div class="opBrings" role="group" aria-label="Brought to a mission"><div class="opHead"><h4>Brought to a mission</h4><small>${said}</small></div>${each.join('')}</div>`;
}

export function ordnanceDetail(menu: OperationsMenu, piece: Ordnance): string {
  const { name, about, ranks } = piece;
  const kind = ordnanceKinds.find(({ id }) => id === piece.kind)!;
  const rank = rankOf(piece, menu.ordnance);
  const steps = ranks
    .map((each, index) => {
      const state = index < rank ? 'has' : index === rank ? 'next' : '';
      return `<li data-rank="${state}"${index === rank - 1 ? ' aria-current="true"' : ''}><b>${index + 1}</b><span>${gives(each)}</span></li>`;
    })
    .join('');
  const module = modules[kind.module];
  const next = !ranks.length
    ? `<p>Your ${module.name.toLowerCase()} will open its higher ranks.</p>`
    : rank < ranks.length
      ? `<p><b>${gives(ranks[rank]!)}</b></p>${needs(menu, kind.module, rank)}`
      : ranks.length === 1
        ? `<p>Higher ranks are still in development.</p>`
        : '<p>You have every rank.</p>';
  const now = ranks.length ? `<ol class="opRanks">${steps}</ol>` : '<p>It cannot be called down yet.</p>';
  return (
    named(kind.name, name, about) +
    `<div class="opTwo">${box(ranks.length ? 'Ranks' : 'In development', now)}${box(rank < ranks.length ? `Rank ${rank + 1}` : 'Next rank', next)}</div>` +
    places(menu, piece) +
    buying(ordnanceOffer(menu, piece), keycap('Enter', 'A'))
  );
}

/** The module level that opens the next rank, and whether the ship has it. */
function needs({ modules: fitted }: OperationsMenu, module: number, level: number): string {
  if (!level) return '';
  const has = levelsOf(fitted)[module]! >= level;
  return `<p class="opNeeds" data-has="${has}"><i aria-hidden="true"></i>${has ? 'Has' : 'Needs'} ${levelName(module, level)}</p>`;
}

/** The ship as it is being named and painted; `changed` while that is not saved. */
export function vesselDetail(menu: OperationsMenu, vessel: string, livery: number, changed: boolean): string {
  const levels = levelsOf(menu.modules);
  const fitted = modules
    .map(({ name }, module) => {
      const pips = LEVELS.map((_level, index) => `<i${index < levels[module]! ? ' data-on' : ''}></i>`).join('');
      return `<li><span>${name}</span><b>${levels[module] ? LEVELS[levels[module] - 1] : 'Basic'}</b><em aria-hidden="true">${pips}</em></li>`;
    })
    .join('');
  const ready = ordnance.filter((piece) => rankOf(piece, menu.ordnance) > 0);
  const paint = `${liveryOf(livery).name} paint, ${patternOf(livery).name} pattern.`;
  return (
    named(`${plainText(menu.planet)} orbit`, plainText(vessel || menu.name), paint) +
    `<div class="opTwo">${box('Modules', `<ul class="opLevels">${fitted}</ul>`)}${box(
      'Ordnance ready',
      chips(ready, (piece) => `Rank ${rankOf(piece, menu.ordnance)}`),
    )}</div>` +
    `<p id="opSaid"></p><div class="opBuy"><div><span>Name and paint</span><b>${changed ? 'Not saved' : 'Saved'}</b></div>` +
    `<button type="submit" form="registry" id="opSave"${changed ? '' : ' aria-disabled="true"'}><span>Save changes</span></button></div>`
  );
}

/** The picture of a piece of ordnance, large. */
export function ordnancePicture({ id, ranks }: Ordnance): string {
  if (id === 'gatling') return '<i class="pGun" style="--row:100%"></i>';
  const gun = ['flamethrower', 'lobber'].indexOf(id);
  if (gun >= 0)
    return `<i class="pGun" style="background:url(${artAt('mission/ordnance/icons')}) 0 ${gun * 100}% / 100% 200%"></i>`;
  if (id === 'supply')
    return `<i class="opCrate" style="background-image:url(${artAt('mission/utility/crate-icon')})"></i>`;
  if (ranks.length) return icon(id);
  return '<b class="opWork">In development</b>';
}

/** What the vessel is called and the commander's money, at the head of the screen. */
export function heading(menu: OperationsMenu, held: ReturnType<typeof commandFunds>): string {
  const money = currencies.map((kind) => {
    const one = { kind, tier: 0 };
    return `<span>${lootIcon(one)}<b>${balance(held[kind])}</b><small>${lootName(one)}</small></span>`;
  });
  return (
    `<h1 id="opTitle">${plainText(menu.name)}</h1><span class="pLocation">${plainText(menu.planet)} orbit</span>` +
    `<div class="opFunds">${money.join('')}</div>` +
    `<button type="button" id="opLeave">${keycap('Esc', 'B')}Leave</button>`
  );
}

const tabRow =
  keycap('Q', 'LB') +
  tabs
    .map(
      (name, index) =>
        `<button type="button" class="pTab" role="tab" id="opTab${index}" aria-controls="opView" aria-selected="false" tabindex="-1">${name}</button>`,
    )
    .join('') +
  keycap('E', 'RB');

/** The screen's frame. Its parts are filled as the player works it; the ship's window stays as it is throughout. */
export const operationsFrame = (menu: OperationsMenu, steady: boolean): string =>
  `<section id="pause" class="opScreen" data-by="${workedBy(menu)}" role="dialog" aria-modal="true" aria-labelledby="opTitle" tabindex="-1"${steady ? ' data-reduced-motion' : ''}>
 <header></header><nav role="tablist" aria-label="Operations">${tabRow}</nav><p id="opTold" class="sr" role="status"></p>
 <div id="opView" role="tabpanel"><div class="pPane" id="opList"></div>
 <div class="opMain"><div class="opArt"><canvas id="opShip" role="img" aria-label="Your vessel"></canvas><div id="opGear" hidden></div></div>
 <div id="opDetail"></div></div></div></section>`;
