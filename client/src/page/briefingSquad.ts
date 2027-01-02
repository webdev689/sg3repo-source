import { isPilotId, pilotName } from '../platform/pilotGlyph.ts';
import { unionName } from '../platform/unionTags.ts';
// Who goes down on the four pads: the player on the first, any of their crew on the others, picked from the
// row beneath. Whoever is on a pad goes down with the gun they carry aboard. In a Company each commander fills their
// own.
import { lootTier } from '../../../shared/loot.ts';
import { weaponLabel } from '../../../shared/crew/weaponNames.ts';
import { occupied, type CargoGrid } from '../../../shared/cargo.ts';
import { protectionSummary } from '../../../shared/crew/protection.ts';
import { storageLimit } from '../../../shared/crew/storage.ts';
import type { ArmoryChoice } from '../../../shared/armory.ts';
import { archetypeName, archetypeOf, FOUNDRY_MODELS } from '../../../shared/armory.ts';
import { going, type Muster, type Mustered } from '../../../shared/crew/muster.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import {
  issuedThrow,
  issueOf,
  suppliesOf,
  type Supplies,
  throwables,
  issuedUtility,
  utilityCount,
  utilities,
} from '../../../shared/crew/supplies.ts';
import { nextRelief, type Soldier, toldOf } from '../../../shared/rooms/rally.ts';
import { weaponClass } from '../platform/armory.ts';
import type { BriefingMenu, Goer, MissionKind } from '../platform/briefing.ts';
import type { Perk } from '../../../shared/war/perks.ts';
import { difficulties, revives } from '../platform/difficulty.ts';
import { itemFacts } from '../platform/itemFacts.ts';
import { type ItemArt, lootIcon } from '../platform/loot.ts';
import { sent } from '../platform/warWords.ts';
import { own, type Spot } from './briefingCompany.ts';
import { button, heading, kinds, type Reading } from './briefingPanel.ts';
import type { Catalog } from './fieldArmory.ts';
import { mountedPicture } from './fittedArt.ts';
import { ordnance } from '../platform/ordnance.ts';
import { ordnanceBadge } from './operationsPanel.ts';
import { rarityFrame } from './rarityFrame.ts';
import { factionGlyph } from './starfarerArt.ts';
import { plainText as text } from './starfarerService.ts';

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
    return id && fit.has(id) && was.indexOf(id) === spot ? id : null;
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

/** Those who go down, the player first. */
export const goersOf = ({ on }: Pads, muster: Muster): Goer[] =>
  going(muster, on).map(({ person, gun, pack }) => ({ record: person, gun, ...(pack && { pack }) }));

/** What the squad's step says of who goes, and whether they can: `first` is the player's pad, and `others` how many go
 *  who are not theirs. */
export function squadWords(
  muster: Muster | null | undefined,
  pads: Pads,
  { first = 1, others = 0 } = {},
): [can: boolean, said: string] {
  if (muster === undefined) return [false, 'Checking the crew.'];
  if (!muster && !others) return [true, 'Recruit soldiers in Sol Court to fill the pads.'];
  if (muster?.crew.some(({ unfit }) => unfit === 'Clear storage'))
    return [false, `Sell or dismantle spares to reach ${storageLimit} gear items or fewer.`];
  if (muster?.crew.every(({ unfit }) => unfit)) return [false, 'Nobody in your crew can go now.'];
  if (muster && !pads.on[0]) return [false, `Put a soldier on pad ${first}. That one is you.`];
  const many = (muster ? pads.on.filter(Boolean).length : 1) + others;
  return [true, many > 1 ? `${many} soldiers go down.` : 'You go down alone.'];
}

const classes: Readonly<Record<string, string>> = {
  ...{ rifle: 'Carbine', lmg: 'Heavy Carbine', sniper: 'Sniper', shotgun: 'Shotgun', handgun: 'Handgun' },
};
/** A weapon's name, its class and its picture: the one fitted, or else the player's plain one. Another commander's
 *  plain one is not told. */
function weapon(fit: ArmoryChoice | undefined, { gun }: BriefingMenu, book: Catalog | undefined, told: boolean) {
  if (!fit && told) return ['Field issue', '', ''] as const;
  if (!fit) return [gun.name, '', `<i class="brGun" style="--row:${(gun.icon * 100) / 16}%"></i>`] as const;
  const { foundry, variant } = fit,
    made = FOUNDRY_MODELS[foundry][variant >> 1]!,
    shown = book ? mountedPicture(book, made, fit) : 'none',
    family = classes[weaponClass(variant)]!,
    cadence = archetypeName(fit.archetype ?? archetypeOf(variant));
  return [
    made,
    fit.tuning ? family + ' · ' + cadence : family,
    `<i class="brGun brFitted" style="background-image:${shown}"></i>`,
  ] as const;
}

/** Whose a pad is, beside its number. */
const whose = ({ nth, mate }: Spot, shared: boolean) =>
  mate ? ` / ${text(unionName(mate.name, mate.tag))}` : nth ? (shared ? ' / Your crew' : '') : ' / You';

interface Shown {
  readonly menu: BriefingMenu;
  readonly title: string;
  readonly book: Catalog | undefined;
  readonly supplies: Supplies;
}
/** One soldier on a pad. The player's own has what the mission lends. */
function padOf(pad: number, spot: Spot, one: Stood, { menu, title, book, supplies }: Shown) {
  const { record, name, call, gun, grade, pack } = one,
    space = pack
      ? `<small title="Pack · ${pack.width}×${pack.height}">Pack ${occupied(pack)}/${pack.width * pack.height}</small>`
      : '',
    protection = record?.protection
      ? `<small title="Armor and headgear">${text(protectionSummary(record.protection))}</small>`
      : '',
    [made, type, shown] = weapon(gun, menu, book, !!spot.mate),
    second = record?.secondary && weapon(record.secondary, menu, book, !!spot.mate)[0],
    { frags, patches } = issueOf(supplies),
    more = (perk: Perk) => Number(menu.war?.perks.includes(perk) ?? false),
    issued = (kind: ItemArt, tier: number, count: number, name: string) =>
      `<div><i class="brLoot" aria-hidden="true">${lootIcon({ kind, tier })}</i><b>${count}</b><small>${name}</small></div>`,
    utility = record && issuedUtility(record, spot.mate ? undefined : supplies),
    facts = utility && itemFacts(utility.kind, utility.tier),
    slot =
      utility?.kind === 'none'
        ? `<div><small>${utilities.none}</small></div>`
        : utility && facts && utility.kind !== 'medkit'
          ? issued(facts.art, utility.tier, utilityCount(utility.kind, utility.tier), facts.name)
          : issued('medkit', supplies.patch, patches + more('ocean'), 'Medpatches'),
    // Another commander's own supplies are not told here, so theirs shows the grade it was brought at.
    thrown = record ? issuedThrow(record, spot.mate ? { ...supplies, inferno: 0, vortex: 0 } : supplies) : null,
    grenades = thrown?.kind ?? 'frag',
    lent =
      issued(
        grenades,
        thrown?.tier ?? 0,
        frags + more('cinder'),
        grenades === 'frag' ? 'Frags' : throwables[grenades],
      ) + slot,
    // The rate alone, as the gun's picture has only the room these words leave it. The hover text has all of its name.
    label = (
      grade && gun?.tuning
        ? grade.rarity + ' · ' + archetypeName(gun.archetype ?? archetypeOf(gun.variant))
        : (grade?.rarity ?? type)
    ).replace(' fire rate', ''),
    names = second ? made + ' + ' + second : made,
    reading = second ? '−25% reserves' : label,
    primary = weaponLabel(made, grade),
    description = second
      ? [primary + ' + ' + second, type, label, reading].filter(Boolean).join(' · ')
      : primary === made
        ? type
        : [primary, type].filter(Boolean).join(' · ');
  return `<div class="brWho">${record ? `<span aria-hidden="true">${factionGlyph(record.faction)}</span>` : ''}<div><h4>${title}</h4><h2>${text(call)}</h2><small>${text(record ? `${record.rank}, ${name}` : name)}</small></div></div>
 <div class="brDock"><i class="brBeam"></i><canvas data-body="${pad}" role="img" aria-label="${text(name)}"></canvas></div>
 <div class="brKit"><div class="brArm" title="${text(description)}">${rarityFrame(grade?.tier)}<span><b>${text(names)}</b><small>${text(reading)}</small>${space}${protection}</span>${shown}</div>${spot.mate || spot.nth ? '' : lent}</div>`;
}
interface Stood {
  /** The AI commander who sent them. */
  readonly sender?: Soldier['relief'];
  readonly record: Starfarer | null;
  readonly pack?: CargoGrid;
  readonly name: string;
  readonly call: string;
  readonly gun: ArmoryChoice | undefined;
  readonly grade?: Mustered['grade'];
}
/** Who stands on the pads the player has, by which of theirs it is: with no crew, the soldier of the player's file on
 *  the first. */
function standing(menu: BriefingMenu, muster: Muster | null | undefined, { on }: Pads): (Stood | undefined)[] {
  if (!muster) return muster === undefined ? [] : [{ ...menu.soldier, gun: menu.gun.fit }];
  const people = new Map(muster.crew.map((each) => [each.person.id, each]));
  return on.map((id, pad) => {
    const one = id ? people.get(id) : undefined;
    if (!one || on.indexOf(id) !== pad) return undefined;
    const goer = goersOf({ on: [id], chosen: 0 }, muster)[0];
    if (!goer) return undefined;
    const { record, gun } = goer;
    return { record, gun, grade: one.grade, name: record.name, call: record.call, ...(one.pack && { pack: one.pack }) };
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
  const used = new Set<string>();
  return spots.map(({ nth, mate, reserves }) => {
    if (!mate && mine[nth]) return mine[nth];
    const one = mate?.squad[nth] ?? (nth && muster !== undefined ? nextRelief(reserves, used) : undefined);
    if (!one) return;
    const { name, call, gun, relief } = one;
    const tier = relief?.kit;
    return {
      record: toldOf(one),
      name,
      call,
      gun: gun ?? undefined,
      ...(relief && { sender: relief }),
      ...(tier !== undefined && { grade: { tier, rarity: lootTier(tier) } }),
    };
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

/** Whose each pad is, and the pictures of the weapons once they are there. */
export interface Company {
  readonly spots?: readonly Spot[];
  readonly shared?: boolean;
  readonly book?: Catalog | undefined;
}
/** The numbers of the pads the player has, their own first. */
export const numbersOf = (spots: readonly Spot[]) => spots.flatMap(({ mate }, pad) => (mate ? [] : [pad + 1]));

/** The four pads, and beneath them the crew to pick from, the support and the mission. */
export function squadPanel(
  menu: BriefingMenu,
  muster: Muster | null | undefined,
  pads: Pads,
  { spots = own, shared = false, book }: Company = {},
): string {
  const stood = everyone(menu, muster, pads, spots),
    perks = menu.war?.perks ?? [],
    numbers = numbersOf(spots);
  const cards = spots.map((spot, pad) => {
    const one = stood[pad],
      { nth, mate } = spot,
      chosen = !!muster && !mate && nth === pads.chosen,
      sender = one?.sender,
      name = sender && text(unionName(sender.name, sender.tag)),
      label = name ? ` / ${isPilotId(sender?.id) ? pilotName(name) : name}` : whose(spot, shared),
      title = `<span>Pad </span>${pad + 1}${label}`;
    const pick =
      muster && !mate
        ? button(
            `pad:${nth}`,
            '',
            `class="brPick" aria-pressed="${chosen}" aria-label="Pad ${pad + 1}, ${text(one ? one.call : 'empty')}"`,
          )
        : '';
    const inside = one
      ? padOf(pad, spot, one, { menu, title, book, supplies: muster?.supplies ?? suppliesOf() })
      : `<h4>${title}</h4><i aria-hidden="true"></i><b>Empty</b>${chosen ? '<small>Choose crew</small>' : ''}`;
    const kind = `${one ? '' : ' brEmpty'}${mate || nth ? '' : ' brYou'}`;
    return `<article class="brPad${kind}"${chosen ? ' data-chosen' : ''} aria-label="Pad ${pad + 1}">${inside}${pick}</article>`;
  });
  const others = stood.filter((one, pad) => one && (one.sender || spots[pad]!.mate)).length;
  const crew = muster?.crew.length
    ? `<div class="brCrew" role="group" aria-label="Crew">${muster.crew.map((each) => tile(each, pads, numbers)).join('')}</div>`
    : `<p>${squadWords(muster, pads, { first: numbers[0]!, others })[1]}</p>`;
  const support = menu.support.map((name) => {
    const piece = ordnance.find((one) => one.name === name);
    return `<li>${piece ? ordnanceBadge(piece.id) : ''}<span>${text(name)}</span></li>`;
  });
  const assigned = stood.filter(Boolean).length;
  return `<div class="brPads">${cards.join('')}</div>
 <aside><section class="brAboard"><div class="brLine"><h3>Crew</h3><i></i><small>${assigned} / ${spots.length} pads${muster ? ` · Pad ${numbers[pads.chosen]!} selected` : ''}</small></div>${crew}
 <p class="brRisk">If you fail to extract, you lose worn gear and pack contents, even locked items.</p></section>
 <section id="brPlan"></section>
 <section class="brSupport">${heading('Orbital support')}${support.length ? `<ul>${support.join('')}</ul>` : '<p>None selected</p>'}</section>
 ${perks.length ? `<section class="brAid">${heading('From your planets')}<ul class="brPerks">${perks.map((perk) => `<li><b>${sent[perk][0]}</b><small>${sent[perk][1]}</small></li>`).join('')}</ul></section>` : ''}</aside>`;
}

/** The mission as the squad's step sums it up, for so many soldiers. */
export function planPanel(
  kind: MissionKind,
  level: number,
  read: Reading | undefined,
  many: number,
  perks: readonly Perk[] = [],
  aiCrew = 0,
  reduced = false,
): string {
  const charges = revives[kind][level]! + Number(perks.includes('spore'));
  const lives = many > 1 ? charges + ' shared' : kind === 'conquest' ? charges + ' · army aid' : 'None solo';
  const rows = [
    ['Mission', kinds[kind][0]],
    ['Difficulty', difficulties[level]! + (reduced ? ' · Reduced damage' : '')],
    ['Revives', lives],
  ].map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`);
  if (read) rows.push(`<div data-tone="${read.tone}"><dt>Landing</dt><dd>${read.title}</dd></div>`);
  let aid = 'Allied soldiers can revive you while your army has reinforcements and a charge remains.';
  if (many > 1) aid = 'Army medics and players draw from the same pool when reviving a player.';
  if (aiCrew) {
    aid = 'Army medics revive players. Give direct aid to a downed soldier';
    aid += aiCrew > 1 ? ' or send a standing squadmate with Revive.' : '.';
  }
  return `${heading('Mission')}<dl>${rows.join('')}</dl>${kind === 'conquest' ? `<p>${aid}</p>` : ''}`;
}
