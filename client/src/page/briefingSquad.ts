// Who stands on the four pads of a briefing: the player on the first, any of their crew on the others, picked from the
// row beneath. Whoever is on a pad goes down with the gun they carry aboard.
import type { ArmoryChoice } from '../../../shared/armory.ts';
import { FOUNDRY_MODELS } from '../../../shared/armory.ts';
import type { Muster, Mustered } from '../../../shared/crew/muster.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { weaponClass } from '../platform/armory.ts';
import type { BriefingMenu, Goer, MissionKind } from '../platform/briefing.ts';
import { difficulties, revives } from '../platform/difficulty.ts';
import { lootIcon } from '../platform/loot.ts';
import { button, heading, kinds, type Reading } from './briefingPanel.ts';
import { type Catalog, picture } from './fieldArmory.ts';
import { factionGlyph, fragArt } from './starfarerArt.ts';
import { plainText as text } from './starfarerService.ts';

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

/** What the squad's step says of who goes, and whether they can. */
export function squadWords(muster: Muster | null | undefined, pads: Pads): [can: boolean, said: string] {
  if (muster === undefined) return [false, 'Checking the crew.'];
  if (!muster) return [true, 'Recruit soldiers in Sol Court to fill the pads.'];
  if (!pads.on[0]) return [false, 'Put a soldier on pad 1. That one is you.'];
  const many = pads.on.filter(Boolean).length;
  return [true, many > 1 ? `${many} soldiers go down.` : 'You go down alone.'];
}

const classes: Readonly<Record<string, string>> = {
  ...{ rifle: 'Rifle', lmg: 'LMG', sniper: 'Sniper', shotgun: 'Shotgun', handgun: 'Handgun' },
};
/** A weapon's name, its class and its picture: the one fitted, or the faction's plain one. */
function weapon(fit: ArmoryChoice | undefined, { gun }: BriefingMenu, book: Catalog | undefined) {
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

/** One soldier on a pad. The player's own is the first, with what the mission lends. */
function padOf(menu: BriefingMenu, spot: number, one: Stood, ready: boolean, book: Catalog | undefined) {
  const { record, name, call, gun } = one,
    [made, type, shown] = weapon(gun, menu, book),
    lent = `<div>${fragArt}<b>${menu.frags}</b><small>Frags</small></div><div><i class="brLoot" aria-hidden="true">${lootIcon({ kind: 'medkit', tier: 0 })}</i><b>${menu.patches}</b><small>Medpatches</small></div>`;
  return `<div class="brWho">${record ? `<span aria-hidden="true">${factionGlyph(record.faction)}</span>` : ''}<div><h4>Pad ${spot + 1}${spot ? '' : ' / You'}</h4><h2>${text(call)}</h2><small>${text(record ? `${record.rank}, ${name}` : name)}</small></div></div>
 <div class="brDock"><i class="brBeam"></i><canvas data-body="${spot}" role="img" aria-label="${text(name)}"></canvas><b class="brState">${ready ? 'Ready' : 'Not ready'}</b></div>
 <div class="brKit"><div class="brArm"><span><b>${text(made)}</b><small>${type}</small></span>${shown}</div>${spot ? '' : lent}</div>`;
}
interface Stood {
  readonly record: Starfarer | null;
  readonly name: string;
  readonly call: string;
  readonly gun: ArmoryChoice | undefined;
}
/** Everyone on a pad, by their pad: with no crew, the soldier of the player's file on the first. */
export function standing(menu: BriefingMenu, muster: Muster | null | undefined, { on }: Pads): (Stood | undefined)[] {
  if (!muster)
    return Array.from({ length: SPOTS }, (_none, spot) =>
      spot || muster === undefined ? undefined : { ...menu.soldier, gun: menu.gun.fit },
    );
  const people = new Map(muster.crew.map((each) => [each.person.id, each]));
  return on.map((id, spot) => {
    const one = id ? people.get(id) : undefined;
    if (!one) return undefined;
    const [{ record, gun }] = goersOf({ on: spot ? [null, id] : [id], chosen: 0 }, muster, menu.gun.fit) as [Goer];
    return { record, gun, name: record.name, call: record.call };
  });
}

/** One of the crew, in the row beneath: where they stand, or why they cannot. */
function tile({ person, unfit }: Mustered, { on, chosen }: Pads) {
  const spot = on.indexOf(person.id),
    says = unfit ?? (spot < 0 ? person.rank : `Pad ${spot + 1}`),
    does = unfit ? '' : spot === chosen ? '. Take off' : `. Put on pad ${chosen + 1}`;
  return button(
    `who:${person.id}`,
    `<canvas data-face="${person.id}" aria-hidden="true"></canvas><span><b>${text(person.call)}</b><small>${says}</small></span>`,
    `class="brMate"${spot < 0 ? '' : ' data-on'}${unfit ? ' disabled' : ''} aria-label="${text(person.call)}, ${says}${does}"`,
  );
}

/** The four pads, and beneath them the crew to pick from, the support and the mission. */
export function squadPanel(
  menu: BriefingMenu,
  muster: Muster | null | undefined,
  pads: Pads,
  ready: boolean,
  book?: Catalog,
): string {
  const stood = standing(menu, muster, pads);
  const cards = stood.map((one, spot) => {
    const chosen = !!muster && spot === pads.chosen,
      who = one ? one.call : 'empty',
      pick = muster
        ? button(
            `pad:${spot}`,
            '',
            `class="brPick" aria-pressed="${chosen}" aria-label="Pad ${spot + 1}, ${text(who)}"`,
          )
        : '';
    const inside = one
      ? padOf(menu, spot, one, ready, book)
      : `<h4>Pad ${spot + 1}${spot ? '' : ' / You'}</h4><i aria-hidden="true"></i><b>Empty</b>`;
    const kind = `${one ? '' : ' brEmpty'}${spot ? '' : ' brYou'}`;
    return `<article class="brPad${kind}"${one && ready ? ' data-ready' : ''}${chosen ? ' data-chosen' : ''} aria-label="Pad ${spot + 1}">${inside}${pick}</article>`;
  });
  const crew = muster?.crew.length
    ? `<div class="brCrew" role="group" aria-label="Crew">${muster.crew.map((each) => tile(each, pads)).join('')}</div>`
    : `<p>${squadWords(muster, pads)[1]}</p>`;
  return `<div class="brPads">${cards.join('')}</div>
 <aside><section class="brAboard">${heading('Crew')}${crew}</section>
 <section>${heading('Orbital support')}<ul>${support.map((each) => `<li>${each}</li>`).join('')}</ul></section>
 <section id="brPlan"></section></aside>`;
}

/** The mission as the squad's step sums it up, for so many soldiers. */
export function planPanel(kind: MissionKind, level: number, read: Reading | undefined, many: number): string {
  const lives = many > 1 ? `${revives[kind][level]!} shared revives` : 'No revives alone';
  return `${heading('Mission')}<ul><li>${kinds[kind][0]}</li><li>${difficulties[level]!}</li><li>${lives}</li>${
    read ? `<li data-tone="${read.tone}">${read.title}</li>` : ''
  }</ul>`;
}
