// The vessel's large screen as markup: its frame, its three lists and what each choice in them shows. What it sells
// and for how much is `platform/vesselModules.ts` and `platform/ordnancePrices.ts`; the rules hold the same and decide.
import type { commandFunds } from '../../../shared/crew/commandRecord.ts';
import { EMBLEM_HEIGHT, EMBLEM_WIDTH } from '../platform/ordnanceEmblems.ts';
import { interiorOf } from '../platform/interiors.ts';
import { fieldKeys, orbitalHint, orbitalKey, type FieldControls } from '../platform/keyBindings.ts';
import { liveryOf, patternOf } from '../platform/liveries.ts';
import { currencies, lootIcon, lootName } from '../platform/loot.ts';
import type { OperationsMenu } from '../platform/operations.ts';
import { type Ordnance, ordnance, ordnanceKinds, rankOf, type Rank } from '../platform/ordnance.ts';
import { RANK_ALLOY, unlockAlloy } from '../platform/ordnancePrices.ts';
import { LEVEL_ALLOY, LEVELS, levelsOf, modules } from '../platform/vesselModules.ts';
import { balance } from './commanderCard.ts';
import { interiorFields, registryFields } from './menuText.ts';
import { heavyArt } from './pauseInventory.ts';
import type { Registered } from './registryForm.ts';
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

/** First Watch points to the actual prerequisite. Selecting it previews the hull without buying anything. */
export function requiredModule(menu: OperationsMenu, piece: Ordnance) {
  const rank = rankOf(piece, menu.ordnance);
  const module = moduleOf(piece);
  const fitted = levelsOf(menu.modules)[module]!;
  if (rank >= piece.ranks.length || fitted >= rank) return;
  return { module, level: fitted + 1 };
}

/** What the next rank of `piece` costs a commander who has `menu`. */
export function ordnanceOffer({ modules: fitted, ordnance: bought, bank }: OperationsMenu, piece: Ordnance): Offer {
  const rank = rankOf(piece, bought);
  if (rank === piece.ranks.length) return { price: null, ready: false, word: 'Highest rank', said: '' };
  const price = rank ? RANK_ALLOY[rank - 1]! : unlockAlloy(piece);
  const module = moduleOf(piece);
  if (levelsOf(fitted)[module]! >= rank) return priced(price, bank.alloy, rank ? 'Hold to upgrade' : 'Hold to unlock');
  const needs = levelName(module, rank);
  return { price, ready: false, word: `Needs ${needs}`, said: `Fit ${needs} in Modules first.` };
}

type Mark = 'done' | 'open' | 'locked';

export const ordnanceBadge = (id: string): string =>
  `<canvas class="opIcon" aria-hidden="true" width="${EMBLEM_WIDTH}" height="${EMBLEM_HEIGHT}" data-icon="${id}"></canvas>`;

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
        const mark = rank ? 'done' : 'open';
        const place = menu.brought.indexOf(piece.id) + 1;
        const has = place ? `Brought, ${place}` : `Rank ${rank}`;
        const note = rank ? has : `${unlockAlloy(piece)} Alloy`;
        const data = `id="op-${piece.id}" data-ordnance="${piece.id}"`;
        return row(data, piece.name, note, mark, picked.ordnance === piece.id, ordnanceBadge(piece.id));
      });
      return section(name, `${has} / ${pieces.length}`, rows.join(''));
    })
    .join('');
}

/** The vessel's name, its paint and the color and texture of its inside, to change. */
export const vesselForm = `<form id="registry" autocomplete="off" novalidate>${registryFields}${interiorFields}</form>`;

const named = (over: string, name: string, about: string, badge = ''): string =>
  `<div class="opName">${badge}<h4>${over}</h4><h2>${name}</h2><p>${about}</p></div>`;
const box = (name: string, inside: string): string => `<section><h4>${name}</h4>${inside}</section>`;
const chips = (pieces: readonly Ordnance[], rank?: (piece: Ordnance) => string): string =>
  `<ul class="opChips">${pieces.map((piece) => `<li>${ordnanceBadge(piece.id)}<span>${piece.name}</span>${rank ? `<b>${rank(piece)}</b>` : ''}</li>`).join('')}</ul>`;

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

// As with the tab keycaps, switch the visible instruction when the player changes input
// without rebuilding the focused button. The keyboard uses the player's field bindings.
const hands = (keys: string, pad: string, touch: string) =>
  `<span data-hand="keys">${plainText(keys)}</span><span data-hand="pad">${pad}</span><span data-hand="touch">${touch}</span>`;

function alloyLesson(menu: OperationsMenu, offer: Offer, prefs?: FieldControls) {
  if (!menu.reviewOrdnance && (offer.price === null || menu.bank.alloy >= offer.price)) return '';
  const keys = fieldKeys(prefs);
  const use = hands(keys.interact, 'A', 'Use');
  const map = hands(`Codex (${keys.codex})`, 'Codex (View)', 'Codex');
  const offline = menu.online ? '' : 'Offline missions pay no rewards. ';
  return `<p class="opLesson"><b>Alloy</b> · ${offline}In online missions, find silver hexagons in the ${map}. Hold ${use} to mine silver-veined rocks. When the grid opens, select Alloy, then <strong>To pack</strong>. Or choose <strong>Take what fits</strong>. Shared when anyone extracts.</p>`;
}

function fieldLesson(menu: OperationsMenu, piece: Ordnance, prefs?: FieldControls) {
  if (!menu.reviewOrdnance) return '';
  const place = menu.brought.indexOf(piece.id);
  let tip: string;
  if (place >= 0) {
    const call = hands(
      `${orbitalHint(prefs)} for Orbitals. Hold ${orbitalKey(place, false)} to aim.`,
      `Hold D-pad ↑ for Orbitals. Hold ${orbitalKey(place, true)} to aim.`,
      'Tap Orbitals. Hold the row and drag to aim.',
    );
    tip = `Slot ${place + 1} equipped. ${call} Release to throw.`;
  } else if (!rankOf(piece, menu.ordnance)) {
    tip = 'Unlock rank 1 with Alloy, then choose a numbered slot. Modules open higher ranks.';
  } else {
    const swap = packSwap(menu, piece.id);
    tip = swap ? `${swap.hint}. You can bring one pack.` : 'Choose a numbered slot to equip this. You keep both items.';
  }
  return `<p class="opLesson"><b>First Watch</b> · ${tip}</p>`;
}

export function operationsAdvice(menu: OperationsMenu, offer: Offer, piece: Ordnance | null, prefs?: FieldControls) {
  return (piece ? fieldLesson(menu, piece, prefs) : '') + alloyLesson(menu, offer, prefs);
}

export function moduleDetail(menu: OperationsMenu, { module, level }: Picked): string {
  const { opens, adds } = modules[module]!;
  const kinds = ordnanceKinds.filter((kind) => kind.module === module).map(({ id }) => id);
  const pieces = ordnance.filter(({ kind }) => kinds.includes(kind));
  const what = `Rank ${level + 1} of your ${opens}. Buy each rank in Ordnance.`;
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
/** Each thing a rank gives, in words. */
const parts = ({ wait, calls, passes, rearm, more = '' }: Rank): string[] =>
  [
    passes === undefined ? '' : many(passes, 'pass'),
    wait === undefined ? '' : `${lasts(wait)} ${passes ? 'apart' : 'wait'}`,
    calls === undefined ? '' : many(calls, 'call'),
    rearm === undefined ? '' : `${lasts(rearm)} rearm`,
    ...more.split(', '),
  ].filter(Boolean);
/** All a rank gives, or what it adds to the one `before` it. */
export const rankBenefits = (rank: Rank, before?: Rank): string => {
  const had = before ? parts(before) : [];
  const [first = '', ...rest] = parts(rank).filter((part) => !had.includes(part));
  return [first.charAt(0).toUpperCase() + first.slice(1), ...rest].join(', ');
};

/** A second backpack can only replace the first. The one already brought can still be moved freely. */
export function packSwap({ brought }: OperationsMenu, id: string) {
  const place = id === 'boost' ? brought.indexOf('pack') : id === 'pack' ? brought.indexOf('boost') : -1;
  return place < 0 ? null : { place, hint: `Swap packs in slot ${place + 1}` };
}

/** The four places the call menu keeps in a mission, and what is in each. A press puts `piece` there, and what it had
 *  goes where `piece` was. */
function places(menu: OperationsMenu, piece: Ordnance): string {
  const has = rankOf(piece, menu.ordnance) > 0;
  const swap = packSwap(menu, piece.id);
  const equipped = menu.brought.includes(piece.id);
  const said = has
    ? (swap?.hint ?? (equipped ? 'Choose a slot to swap' : 'Choose a slot to equip'))
    : 'Unlock it to bring it';
  const each = menu.brought.map((id, place) => {
    const there = ordnance.find((one) => one.id === id)!;
    const here = id === piece.id;
    const enabled = has && (!swap || swap.place === place);
    const action = here ? '' : enabled ? `. Put ${piece.name} here` : `. ${said}`;
    return (
      `<button type="button" class="opBring" id="opBring${place}" data-place="${place}" aria-pressed="${here}"` +
      `${enabled ? '' : ' aria-disabled="true"'} aria-label="Place ${place + 1}, ${there.name}${action}">` +
      `<b>${place + 1}</b>${ordnanceBadge(id)}<span>${there.name}</span></button>`
    );
  });
  return `<div class="opBrings" role="group" aria-label="Brought to a mission"><div class="opHead"><h4>Brought to a mission</h4><small>${said}</small></div>${each.join('')}</div>`;
}

export function ordnanceDetail(menu: OperationsMenu, piece: Ordnance): string {
  const { name, about, ranks } = piece;
  const kind = ordnanceKinds.find(({ id }) => id === piece.kind)!;
  const rank = rankOf(piece, menu.ordnance);
  const steps = ranks
    .map((each, index) => {
      const state = index < rank ? 'has' : index === rank ? 'next' : '';
      return `<li title="Rank ${index + 1} · ${rankBenefits(each)}" data-rank="${state}"${index === rank - 1 ? ' aria-current="true"' : ''}><b>${index + 1}</b><span>${rankBenefits(each, ranks[index - 1])}</span></li>`;
    })
    .join('');
  const next =
    rank < ranks.length
      ? `<p><b>${rankBenefits(ranks[rank]!)}</b></p>${needs(menu, kind.module, rank)}`
      : '<p>You have every rank.</p>';
  return (
    named(kind.name, name, about, ordnanceBadge(piece.id)) +
    `<div class="opTwo">${box('Ranks', `<ol class="opRanks">${steps}</ol>`)}${box(rank < ranks.length ? `Rank ${rank + 1}` : 'Next rank', next)}</div>` +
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
export function vesselDetail(
  menu: OperationsMenu,
  { name: vessel, livery, interior }: Registered,
  changed: boolean,
): string {
  const levels = levelsOf(menu.modules);
  const fitted = modules
    .map(({ name }, module) => {
      const pips = LEVELS.map((_level, index) => `<i${index < levels[module]! ? ' data-on' : ''}></i>`).join('');
      return `<li><span>${name}</span><b>${levels[module] ? LEVELS[levels[module] - 1] : 'Basic'}</b><em aria-hidden="true">${pips}</em></li>`;
    })
    .join('');
  const ready = ordnance.filter((piece) => rankOf(piece, menu.ordnance) > 0);
  const room = interiorOf(interior);
  const paint = `${liveryOf(livery).name} paint, ${patternOf(livery).name} pattern. ${room.name} inside, ${room.finish.name} texture.`;
  return (
    named(`${plainText(menu.planet)} orbit`, plainText(vessel || menu.name), paint) +
    `<div class="opTwo">${box('Modules', `<ul class="opLevels">${fitted}</ul>`)}${box(
      'Ordnance ready',
      chips(ready, (piece) => `Rank ${rankOf(piece, menu.ordnance)}`),
    )}</div>` +
    `<p id="opSaid"></p><div class="opBuy"><div><span>Name and colors</span><b>${changed ? 'Not saved' : 'Saved'}</b></div>` +
    `<button type="submit" form="registry" id="opSave"${changed ? '' : ' aria-disabled="true"'}><span>Save changes</span></button></div>`
  );
}

/** The picture of a piece of ordnance, large. */
export function ordnancePicture({ id, name }: Ordnance): string {
  return heavyArt(name) ?? ordnanceBadge(id);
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
 <div id="opView" role="tabpanel"><div class="pPane" id="opList"></div><div id="opAdvice"></div>
 <div class="opMain"><div class="opArt"><canvas id="opShip" role="img" aria-label="Your vessel"></canvas><div id="opGear" hidden></div></div>
 <div id="opDetail"></div></div></div></section>`;
