// Who stands on the four pads of a briefing: the player on the first, any of their crew on the others, picked from the
// row beneath. Whoever is on a pad goes down with the gun they carry aboard. In a Company each commander fills their
// own.
import type { ArmoryChoice } from '../../../shared/armory.ts';
import { FOUNDRY_MODELS } from '../../../shared/armory.ts';
import type { Muster, Mustered } from '../../../shared/crew/muster.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { toldOf } from '../../../shared/rooms/rally.ts';
import { weaponClass } from '../platform/armory.ts';
import type { BriefingMenu, Goer, MissionKind } from '../platform/briefing.ts';
import type { Perk } from '../../../shared/war/perks.ts';
import { difficulties, revives } from '../platform/difficulty.ts';
import { lootIcon } from '../platform/loot.ts';
import { own, type Spot } from './briefingCompany.ts';
import { button, heading, kinds, type Reading } from './briefingPanel.ts';
import { type Catalog, picture } from './fieldArmory.ts';
import { factionGlyph, fragArt } from './starfarerArt.ts';
import { plainText as text } from './starfarerService.ts';

/** What a faction's planets send its squads, by the land they are: the planet, and what it is good for
 *  (`crates/mission/src/supplies.rs`). */
export const sent: Readonly<Record<Perk, readonly [from: string, what: string]>> = {
  spore: ['Spore worlds', '1 more shared revive'],
  frost: ['Frost worlds', 'Orbital support 10% sooner'],
  ocean: ['Ocean worlds', '1 more Medpatch each'],
  desert: ['Desert worlds', 'Transmat 20% sooner'],
  cinder: ['Cinder worlds', '1 more frag each'],
  crystal: ['Crystal worlds', 'Map shows enemies to 90 m'],
  storm: ['Storm worlds', '1 more kinetic strike each'],
};
/** The orbital support a mission has, in the order it is called. */
const support = ['Gatling', 'Field supplies', 'Kinetic strike', 'Boost pack'];
const SPOTS = 4;

/** Who is on each pad, and the pad the next one picked goes to. */
export interface Pads {
  readonly on: readonly (string | null)[];
  readonly chosen: number;
}
const open = (pads: Pads['on'], otherwise: number) => (pads.includes(null) ? pads.indexOf(null) : otherwise);

/** The pads as `was` had them, or else as the crew's own squad stands. Nobody takes the place of one who cannot go. */
export function padsOf({ crew, squad }: Muster, was: Pads['on'] = squad): Pads {
  const fit = new Set(crew.filter(({ unfit }) => !unfit).map(({ person }) => person.id));
  const ids = Array.from({ length: SPOTS }, (_none, spot) => {
    const id = was[spot];
    return id && fit.has(id) ? id : null;
  });
  return { on: ids, chosen: open(ids, SPOTS - 1) };
}

/** Puts `id` on the pad chosen, whoever was there taking their place, or off it. */
export function put({ on, chosen }: Pads, id: string): Pads {
  const [next, from, was] = [[...on], on.indexOf(id), on[chosen]!];
  if (from === chosen) next[chosen] = null;
  else {
    if (from >= 0) next[from] = was;
    next[chosen] = id;
  }
  return { on: next, chosen: from === chosen || was ? chosen : open(next, chosen) };
}

/** The pads the player has of their own, which are fewer in a Company: who stands on the first `many` of theirs. */
export const within = ({ on, chosen }: Pads, many: number): Pads => ({
  on: on.slice(0, many),
  chosen: Math.min(chosen, many - 1),
});
/** `next` for the pads the player has now, with whoever stood on the others still there for when they have them. */
export const kept = ({ on, chosen }: Pads, { on: was }: Pads): Pads => ({
  on: [...on, ...was.slice(on.length).map((id) => (on.includes(id) ? null : id!))],
  chosen,
});

/** Those who go down, the player first. `own` is the gun as the player's file has it fitted. */
export function goersOf({ on }: Pads, { crew }: Muster, own?: ArmoryChoice): Goer[] {
  return on.flatMap((id, spot) => {
    const one = id && crew.find(({ person }) => person.id === id);
    if (!one || !one.gun) return [];
    const { gun, person } = one;
    const same = !spot && own?.foundry === gun.foundry && own.variant === gun.variant;
    return [{ record: person, gun: same ? own : gun }];
  });
}

/** What the squad's step says of who goes, and whether they can: `first` is the player's pad, and `others` how many go
 *  who are not theirs. */
export function squadWords(
  muster: Muster | null | undefined,
  pads: Pads,
  { first = 1, others = 0 } = {},
): [can: boolean, said: string] {
  if (muster === undefined) return [false, 'Checking the crew.'];
  if (!muster && !others) return [true, 'Recruit soldiers in Sol Court to fill the pads.'];
  if (muster && !pads.on[0]) return [false, `Put a soldier on pad ${first}. That one is you.`];
  const many = (muster ? pads.on.filter(Boolean).length : 1) + others;
  return [true, many > 1 ? `${many} soldiers go down.` : 'You go down alone.'];
}

const classes: Readonly<Record<string, string>> = {
  ...{ rifle: 'Rifle', lmg: 'LMG', sniper: 'Sniper', shotgun: 'Shotgun', handgun: 'Handgun' },
};
/** A weapon's name, its class and its picture: the one fitted, or else the player's plain one. Another commander's
 *  plain one is not told. */
function weapon(fit: ArmoryChoice | undefined, { gun }: BriefingMenu, book: Catalog | undefined, told: boolean) {
  if (!fit && told) return ['Field issue', '', ''] as const;
  if (!fit) return [gun.name, '', `<i class="brGun" style="--row:${(gun.icon * 100) / 16}%"></i>`] as const;
  const { foundry, variant, sight } = fit,
    made = FOUNDRY_MODELS[foundry][variant >> 1]!,
    shown = book ? picture(book, made, sight) : 'none';
  return [
    made,
    classes[weaponClass(variant)]!,
    `<i class="brGun brFitted" style="background-image:${shown}"></i>`,
  ] as const;
}

/** Whose a pad is, beside its number. */
const whose = ({ nth, mate }: Spot, shared: boolean) =>
  mate ? ` / ${text(mate.name)}` : nth ? (shared ? ' / Your crew' : '') : ' / You';

interface Shown {
  readonly menu: BriefingMenu;
  readonly title: string;
  readonly ready: boolean;
  readonly book: Catalog | undefined;
}
/** One soldier on a pad. The player's own has what the mission lends. */
function padOf(pad: number, spot: Spot, one: Stood, { menu, title, ready, book }: Shown) {
  const { record, name, call, gun } = one,
    [made, type, shown] = weapon(gun, menu, book, !!spot.mate),
    more = (perk: Perk) => Number(menu.war?.perks.includes(perk) ?? false),
    lent = `<div>${fragArt}<b>${menu.frags + more('cinder')}</b><small>Frags</small></div><div><i class="brLoot" aria-hidden="true">${lootIcon({ kind: 'medkit', tier: 0 })}</i><b>${menu.patches + more('ocean')}</b><small>Medpatches</small></div>`;
  return `<div class="brWho">${record ? `<span aria-hidden="true">${factionGlyph(record.faction)}</span>` : ''}<div><h4>${title}</h4><h2>${text(call)}</h2><small>${text(record ? `${record.rank}, ${name}` : name)}</small></div></div>
 <div class="brDock"><i class="brBeam"></i><canvas data-body="${pad}" role="img" aria-label="${text(name)}"></canvas><b class="brState">${ready ? 'Ready' : 'Not ready'}</b></div>
 <div class="brKit"><div class="brArm"><span><b>${text(made)}</b><small>${type}</small></span>${shown}</div>${spot.mate || spot.nth ? '' : lent}</div>`;
}
interface Stood {
  readonly record: Starfarer | null;
  readonly name: string;
  readonly call: string;
  readonly gun: ArmoryChoice | undefined;
}
/** Who stands on the pads the player has, by which of theirs it is: with no crew, the soldier of the player's file on
 *  the first. */
function standing(menu: BriefingMenu, muster: Muster | null | undefined, { on }: Pads): (Stood | undefined)[] {
  if (!muster) return muster === undefined ? [] : [{ ...menu.soldier, gun: menu.gun.fit }];
  const people = new Map(muster.crew.map((each) => [each.person.id, each]));
  return on.map((id, spot) => {
    const one = id ? people.get(id) : undefined;
    if (!one) return undefined;
    const [{ record, gun }] = goersOf({ on: spot ? [null, id] : [id], chosen: 0 }, muster, menu.gun.fit) as [Goer];
    return { record, gun, name: record.name, call: record.call };
  });
}
/** Everyone on a pad, by their pad, `pads` being the player's own. */
export function everyone(
  menu: BriefingMenu,
  muster: Muster | null | undefined,
  pads: Pads,
  spots: readonly Spot[] = own,
): (Stood | undefined)[] {
  const mine = standing(menu, muster, pads);
  return spots.map(({ nth, mate }) => {
    if (!mate) return mine[nth];
    const one = mate.squad[nth];
    return one && { record: toldOf(one), name: one.name, call: one.call, gun: one.gun ?? undefined };
  });
}

/** One of the crew, in the row beneath: where they stand, or why they cannot. `numbers` are the player's own pads. */
function tile({ person, unfit }: Mustered, { on, chosen }: Pads, numbers: readonly number[]) {
  const spot = on.indexOf(person.id),
    says = unfit ?? (spot < 0 ? person.rank : `Pad ${numbers[spot]!}`),
    does = unfit ? '' : spot === chosen ? '. Take off' : `. Put on pad ${numbers[chosen]!}`;
  return button(
    `who:${person.id}`,
    `<canvas data-face="${person.id}" aria-hidden="true"></canvas><span><b>${text(person.call)}</b><small>${says}</small></span>`,
    `class="brMate"${spot < 0 ? '' : ' data-on'}${unfit ? ' disabled' : ''} aria-label="${text(person.call)}, ${says}${does}"`,
  );
}

/** Whose each pad is, whether the player is ready, and the pictures of the weapons once they are there. */
export interface Company {
  readonly spots?: readonly Spot[];
  readonly shared?: boolean;
  readonly ready: boolean;
  readonly book?: Catalog | undefined;
}
/** The numbers of the pads the player has, their own first. */
export const numbersOf = (spots: readonly Spot[]) => spots.flatMap(({ mate }, pad) => (mate ? [] : [pad + 1]));

/** The four pads, and beneath them the crew to pick from, the support and the mission. */
export function squadPanel(
  menu: BriefingMenu,
  muster: Muster | null | undefined,
  pads: Pads,
  { spots = own, shared = false, ready, book }: Company,
): string {
  const stood = everyone(menu, muster, pads, spots),
    perks = menu.war?.perks ?? [],
    numbers = numbersOf(spots);
  const cards = spots.map((spot, pad) => {
    const one = stood[pad],
      { nth, mate } = spot,
      set = mate ? mate.ready : ready,
      chosen = !!muster && !mate && nth === pads.chosen,
      title = `<span>Pad </span>${pad + 1}${whose(spot, shared)}`;
    const pick =
      muster && !mate
        ? button(
            `pad:${nth}`,
            '',
            `class="brPick" aria-pressed="${chosen}" aria-label="Pad ${pad + 1}, ${text(one ? one.call : 'empty')}"`,
          )
        : '';
    const inside = one
      ? padOf(pad, spot, one, { menu, title, ready: set, book })
      : `<h4>${title}</h4><i aria-hidden="true"></i><b>Empty</b>`;
    const kind = `${one ? '' : ' brEmpty'}${mate || nth ? '' : ' brYou'}`;
    return `<article class="brPad${kind}"${one && set ? ' data-ready' : ''}${chosen ? ' data-chosen' : ''} aria-label="Pad ${pad + 1}">${inside}${pick}</article>`;
  });
  const others = stood.filter((one, pad) => one && spots[pad]!.mate).length;
  const crew = muster?.crew.length
    ? `<div class="brCrew" role="group" aria-label="Crew">${muster.crew.map((each) => tile(each, pads, numbers)).join('')}</div>`
    : `<p>${squadWords(muster, pads, { first: numbers[0]!, others })[1]}</p>`;
  return `<div class="brPads">${cards.join('')}</div>
 <aside><section class="brAboard">${heading('Crew')}${crew}</section>
 ${perks.length ? `<section>${heading('From your planets')}<ul class="brPerks">${perks.map((perk) => `<li><b>${sent[perk][0]}</b><small>${sent[perk][1]}</small></li>`).join('')}</ul></section>` : ''}
 <section>${heading('Orbital support')}<ul>${support.map((each) => `<li>${each}</li>`).join('')}</ul></section>
 <section id="brPlan"></section></aside>`;
}

/** The mission as the squad's step sums it up, for so many soldiers. */
export function planPanel(
  kind: MissionKind,
  level: number,
  read: Reading | undefined,
  many: number,
  perks: readonly Perk[] = [],
): string {
  const lives =
    many > 1 ? `${revives[kind][level]! + Number(perks.includes('spore'))} shared revives` : 'No revives alone';
  return `${heading('Mission')}<ul><li>${kinds[kind][0]}</li><li>${difficulties[level]!}</li><li>${lives}</li>${
    read ? `<li data-tone="${read.tone}">${read.title}</li>` : ''
  }</ul>`;
}
