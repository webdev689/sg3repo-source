// What the vessel's crew console draws: the commander's currencies, the Starfarers aboard, the vessel's armory with who
// carries each gun, and its stores.
import { weaponLabel } from '../../../shared/crew/weaponNames.ts';
import { archetypeName, archetypeOf, type Archetype } from '../../../shared/armory.ts';
import { partIcon } from './fittedArt.ts';
import { isGraded } from './cargoIcon.ts';
import { itemName, yieldFor } from '../../../shared/crew/cargo.ts';
import { isProtection, protectionInfo, protectionSlots } from '../../../shared/crew/protection.ts';
import { packSize } from '../../../shared/crew/storage.ts';
import { issuedPair } from './cargoLoadout.ts';
import { workshopStyle } from './workshopStyle.ts';
import { packCount } from './cargoPanel.ts';
import { careerOf } from '../../../shared/crew/commanderCareer.ts';
import { commandFunds, commandRecord } from '../../../shared/crew/commandRecord.ts';
import { crossTrained, type CrewGun, type GearBoard } from '../../../shared/crew/gearDesk.ts';
import { type Mastery, masteryLevels } from '../../../shared/crew/mastery.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import type { Quarters } from '../../../shared/crew/quarters.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import {
  gradeOf,
  issuedThrow,
  issueOf,
  type Throwable,
  utilities,
  type Utility,
  utilityOf,
} from '../../../shared/crew/supplies.ts';
import type { EnvoyMenu } from '../platform/envoys.ts';
import { itemFacts } from '../platform/itemFacts.ts';
import { currencies, lootIcon, lootName, lootTier } from '../platform/loot.ts';
import { balance } from './commanderCard.ts';
import { commanderXpStyle } from './commanderLook.ts';
import { commanderExperience } from './commanderProgress.ts';
import { back, coin, location, rail, tick } from './envoyPanel.ts';
import type { Catalog } from './fieldArmory.ts';
import { itemArt } from './itemInspection.ts';
import { art, inspector } from './marketPanel.ts';
import { condition, hurtMark, lastMission, memorial, quartersStyle, resting, schooling } from './quartersPanel.ts';
import { gradeInk, rarityFrame } from './rarityFrame.ts';
import { factionGlyph } from './starfarerArt.ts';
import { identityCard, idIcon, plainText as text } from './starfarerCard.ts';
import { mark, progress } from './weaponInspection.ts';
import { isMelee, meleeOf } from '../../../shared/crew/melee.ts';
import { meleeArt } from '../platform/meleeArt.ts';

export function consoleStage({ name, index }: EnvoyMenu) {
  const glyph = factionGlyph(factions[index]!);
  return `<aside class="evScene"><div class="evPlace">${location} Passage</div></aside>
 <div class="evDesk"><div class="evInner"><header class="evBanner">
 <div class="evFlag">${glyph}</div>
 <div class="evOffice"><div class="evLabel">${text(name)}</div><h2 id="envoyName">Crew console</h2><div id="evAccess"></div></div>
 <span class="evGhost" aria-hidden="true">${glyph}</span></header>
 <div id="evBoard"></div></div></div>
 <button id="evExit" type="button">${back} Leave</button><div id="evNotice" role="status"></div>`;
}

export const modelOf = (
  { pledge }: GearBoard,
  book: Catalog,
  { variant, weapon, archetype = weapon?.archetype }: Pick<CrewGun, 'variant' | 'weapon'> & { archetype?: Archetype },
) => ({
  name: book.founders[pledge!].arms[Math.floor(variant / 2)]!,
  frame: archetypeName(archetype ?? archetypeOf(variant)),
});
export function gunName(board: GearBoard, book: Catalog, gun: Pick<CrewGun, 'variant' | 'weapon'>) {
  const { name, frame } = modelOf(board, book, gun);
  return `${weaponLabel(name, gun.weapon)} · ${frame}`;
}
const item = (board: GearBoard, book: Catalog, gun: CrewGun) =>
  ({ kind: 'weapon', id: board.pledge!, variant: gun.variant, name: modelOf(board, book, gun).name }) as const;

function funds(crew: unknown, { commander, console }: EnvoyMenu) {
  const held = commandFunds(commandRecord(crew, commander), console?.bank);
  return currencies
    .map((kind) => {
      const one = { kind, tier: 0 };
      return `<span class="evFunds">${lootIcon(one)}<b>${balance(held[kind])}</b> ${lootName(one)}</span>`;
    })
    .join('');
}

function member(person: Starfarer) {
  return `<div class="evName"><h3>${text(person.call)}</h3><strong>${text(person.name)}</strong><small>${person.loan ? 'On loan' : person.rank}</small>
 <button type="button" id="sfOpen" aria-haspopup="dialog" aria-controls="sfCard">${idIcon} View ID</button></div>`;
}

function actions(person: Starfarer, gun: CrewGun, carrier: Starfarer | undefined, armed: boolean) {
  const inspect = `<button type="button" id="sfGunOpen" aria-haspopup="dialog" aria-controls="sfGunCard">${mark('focus')} Inspect</button>`;
  if (gun.carrier === person.id)
    return `${inspect}<b class="mkOwned">${tick} Equipped${crossTrained(person) ? (gun.slot === 'secondary' ? ' · Secondary' : ' · Primary') : ''}</b>`;
  if (person.loan) return `${inspect}<p class="evWarning">On loan with the faction’s own gear</p>`;
  const trade = carrier ? `Trade with ${text(carrier.call)}` : `Equip ${text(person.call)}`;
  if (carrier && !armed && gun.slot !== 'secondary')
    return inspect + '<p class="evWarning">Equip a spare before trading primary weapons.</p>';
  const dual = crossTrained(person) && armed && !carrier;
  return `${inspect}<button type="button" id="cnEquip" class="evPrimary">${dual ? 'Primary' : trade}</button>${dual ? '<button type="button" id="cnSecondary" class="evPrimary">Secondary</button>' : ''}`;
}

/** How well the commander knows a model, and what its next level asks; `credits` are what they have. */
function masteryTrack({ level, xp }: Mastery, credits: number | null) {
  const next = masteryLevels[level];
  const count = next ? `${balance(xp)} / ${balance(next.xp)} XP` : 'Mastered';
  const left = next ? next.xp - xp : 0;
  const short = (credits ?? 0) < (next?.price ?? 0);
  const goal = left > 0 ? `${balance(left)} XP to level ${level + 1}` : '';
  const claim =
    next && !goal
      ? `<button type="button" id="cnMaster" class="evPrimary" aria-label="Raise mastery to level ${level + 1} for ${next.price} Credits"${short ? ' disabled' : ''}>${short ? 'Need' : 'Raise mastery'}<span>${coin} ${next.price}</span></button>`
      : `<strong>${goal}</strong>`;
  return `<div class="sfLevelTrack cnMastery"><div><h3>Mastery</h3><b>${count}</b></div>
 ${progress('Mastery progress', next ? Math.min(xp, next.xp) : 1, next?.xp ?? 1, goal ? `${count}. ${goal}` : count)}
 <div><span>Level ${level} / ${masteryLevels.length}</span>${claim}</div>
 <p>Fire this weapon to earn XP from mission pay. Mastery grants ${level ? `<b>${level * 10}% more XP</b>` : '10% more XP for each level'}. Each of the first 100 rounds adds 1 XP.</p></div>`;
}

export const noOneAboard = '<p class="evLoading">No Starfarers aboard. Recruit them in Sol Court.</p>';

/** What the console shows: the crew's record, their gear, their quarters at `now`, and who and what is chosen. */
export interface ConsoleView {
  readonly crew: unknown;
  readonly board: GearBoard;
  readonly life: Quarters;
  readonly now: number;
  readonly who: string;
  readonly gun: string;
}

export function consoleBoard(data: EnvoyMenu, { crew, board, life, now, who, gun }: ConsoleView, book: Catalog) {
  const people = new Map(board.crew.map((person) => [person.id, person]));
  const person = people.get(who);
  const bunks = new Map(life.bunks.map((bunk) => [bunk.id, bunk]));
  const bunk = bunks.get(who);
  const chosen = board.guns.find(({ id }) => id === gun);
  const tiles = board.crew
    .map(({ id, call, name }) => {
      const hurt = resting(bunks.get(id)!, now);
      return `<button type="button" class="evTile" data-who="${id}" aria-label="${text(call)} · ${text(name)}${hurt ? ', recovering' : ''}" aria-pressed="${id === who}" tabindex="${id === who ? 0 : -1}"><canvas aria-hidden="true"></canvas>${hurt ? hurtMark : ''}<b>${text(call)}</b></button>`;
    })
    .join('');
  const guns = board.guns
    .map((each) => {
      const carrier = each.carrier && people.get(each.carrier);
      const held = carrier ? text(carrier.call) + (each.slot === 'secondary' ? ' · 2' : '') : 'Spare';
      const { name, frame } = modelOf(board, book, each);
      return `<button type="button" class="mkTile" data-gun="${each.id}" title="${text(gunName(board, book, each))}" aria-label="${text(gunName(board, book, each))}, ${each.weapon ? `${each.weapon.rarity}, ` : ''}${held}" aria-pressed="${each.id === gun}" tabindex="${each.id === gun ? 0 : -1}">${rarityFrame(each.weapon?.tier)}${art(item(board, book, each), book, each.weapon)}<b>${text(name)}</b><small>${text(frame.replace(' fire rate', ''))} · ${held}</small></button>`;
    })
    .join('');
  const { patch } = board.supplies;
  const { frags, patches } = issueOf(board.supplies);
  const holds = person ? utilityOf(person) : 'medkit';
  const throwing = person && issuedThrow(person, board.supplies).kind;
  /** One of the slots' choices: a button for a Starfarer who can be given it. */
  const store = (id: string, count: number, tier?: number, slot?: ['utility', Utility] | ['throwable', Throwable]) => {
    const facts = itemFacts(id)!;
    const grade = tier === undefined ? '' : ` <small style="color:${gradeInk[tier]}">${lootTier(tier)}</small>`;
    const inside = `${itemArt(facts, tier)}<b>${text(facts.name)}${grade}</b><strong>× ${count}</strong>`;
    const held = !slot || slot[1] === holds || slot[1] === (throwing ?? 'frag');
    if (!slot || !person || person.loan) return held ? `<div class="cnStore">${inside}</div>` : '';
    return `<button type="button" class="cnStore" data-${slot[0]}="${slot[1]}" aria-pressed="${held}">${inside}</button>`;
  };
  const choices = (['inferno', 'vortex'] as const).flatMap((kind) => {
    const tier = person ? gradeOf(person, board.supplies, kind) : undefined;
    return tier === undefined ? [] : [store(kind, frags, tier, ['throwable', kind])];
  });
  const supplies =
    store('medkit', patches, patch, ['utility', 'medkit']) +
    store(utilities.repairTool, 1, undefined, ['utility', 'repairTool']) +
    store('frag', frags, undefined, choices.length ? ['throwable', 'frag'] : undefined) +
    choices.join('');
  const recovered = life.report?.recovered ?? (life.report?.found ? [life.report.found] : []);
  const loot = life.report?.loot ?? [];
  const models = book.founders[board.pledge!]?.arms;
  const manifest = loot.length
    ? '<details class="cnNote"><summary>Recovered cargo · ' +
      loot.length +
      (loot.length === 1 ? ' stack' : ' stacks') +
      '</summary><div class="cnLoot">' +
      loot
        .map(
          ({ item, tier, count }) =>
            `<div><span>${isMelee(item) ? meleeArt(item, board.pledge ?? undefined, tier) : partIcon(book, models?.[item === 'scope' ? 2 : 0] ?? '', item, tier)}</span><span>${isGraded(item) ? `<small style="color:${gradeInk[tier]}">${lootTier(tier)}</small>` : ''}${itemName(item)}</span><b>×${count}</b></div>`,
        )
        .join('') +
      '</div></details>'
    : '';
  const returned = life.report?.found?.recycled?.flatMap((tier) =>
    yieldFor(tier).map(([item, count]) => itemName(item) + ' ×' + count),
  );
  const overflow = returned?.length
    ? `<p class="cnNote">Armory full · ${recovered.some(({ converted }) => converted) ? 'Find' : 'Spare'} dismantled · ${text(returned.join(' · '))}</p>`
    : '';
  const found = recovered
    .filter(({ converted }) => !converted)
    .map(
      (find) =>
        `<p class="cnNote">Brought home: <b style="color:${gradeInk[find.tier]}">${lootTier(find.tier)}</b> ${text(gunName(board, book, find))}</p>`,
    )
    .join('');
  const pack = person && board.storage[person.id];
  const blade = person && meleeOf(person.melee, person.meleeTier);
  const melee =
    person && blade && pack && !person.loan
      ? `<button type="button" class="cnStore" id="cnMelee" aria-haspopup="dialog" aria-controls="cgCard" aria-label="Change melee · ${lootTier(blade.tier)} ${text(blade.name)}">
    ${meleeArt(blade.id, board.pledge ?? undefined, blade.tier)}<div><small style="color:${gradeInk[blade.tier]}">Melee · ${lootTier(blade.tier)}</small><b>${text(blade.name)}</b></div></button>`
      : '';
  const storage =
    pack && person
      ? `<div class="evActions"><div class="cnGun"><h3>${packSize(person).name} pack</h3><small>${packCount(pack)}</small></div>
  ${melee}<button type="button" id="cgOpen" class="evPrimary" aria-haspopup="dialog" aria-controls="cgCard">Storage &amp; loadout</button></div>`
      : '';
  const review = data.console?.reviewLoadout;
  const advice = !review
    ? ''
    : !person
      ? 'You can practice at the firing range without hiring anyone.'
      : person.loan
        ? 'Starfarers on loan keep their faction’s gear.'
        : pack
          ? 'Check firearms, melee weapons, armor, headgear, Utility and Throw in Storage &amp; loadout. If extraction fails, you lose worn gear and pack contents, even locked items.'
          : '';
  const worn = person
    ? protectionSlots
        .flatMap((slot) => {
          const piece = board.storage[slot + '-' + person.id]?.items[0];
          if (!piece || !isProtection(piece.kind)) return [];
          const { kind, tier, plus } = piece;
          return [
            `<div class="cnStore cnProtection">${lootIcon({ kind, tier })}<div><b style="color:${gradeInk[tier]}">${text(itemName(kind))}${plus ? ' +' + plus : ''}</b><small>${lootTier(tier)} · ${protectionInfo(kind, tier, plus)}</small></div></div>`,
          ];
        })
        .join('')
    : '';
  const penalty =
    person && crossTrained(person)
      ? '<p class="cnNote">Cross-Trained · ' +
        (board.guns.some((copy) => copy.carrier === who && copy.slot === 'secondary')
          ? 'Two equipped · −25% reserve ammo per gun'
          : 'A second weapon reduces both reserves by 25%') +
        '</p>'
      : '';
  const roll = chosen?.weapon;
  const level = roll
    ? `<b style="color:${gradeInk[roll.tier]}">${roll.rarity}</b> · Level ${roll.level} / ${roll.cap}${roll.plus ? ' +' + roll.plus : ''}`
    : 'Not recorded';
  const { credits } = commandFunds(commandRecord(crew, data.commander), data.console?.bank);
  const weapon = chosen
    ? `<div class="evActions"><div class="cnGun"><h3>${text(gunName(board, book, chosen))}</h3><small>${level}</small></div>
 ${
   person
     ? actions(
         person,
         chosen,
         people.get(chosen.carrier ?? ''),
         board.guns.some((copy) => copy.carrier === who && copy.slot !== 'secondary'),
       )
     : ''
 }</div>
 ${masteryTrack(chosen.mastery, credits)}
 ${inspector({ item: item(board, book, chosen), price: 0, owned: 1, ...(chosen.weapon && { weapon: chosen.weapon }), paired: issuedPair(board, chosen) }, book)}`
    : '';
  return `<div class="evManifest">${funds(crew, data)}</div>
 ${commanderExperience(careerOf(data.console?.bank?.credits ?? 0), true)}
 ${rail('Starfarers', `Berths <b>${board.crew.filter(({ loan }) => !loan).length} / ${board.berths}</b>`)}
 ${tiles ? `<div class="evStrip" role="group" aria-label="Starfarers">${tiles}</div>` : noOneAboard}
 ${advice ? `<p class="cnNote"><b>First Watch</b> · ${advice}</p>` : ''}
 ${storage}${worn ? `<div class="cnStores" aria-label="Equipped protection">${worn}</div>` : ''}${penalty}
 ${person && bunk ? member(person) + condition(bunk, now) + schooling(person, bunk) + identityCard(person) : ''}
 ${rail('Armory', `${board.guns.length} aboard`)}
 ${review && person && !person.loan && board.guns.length ? '<p class="cnNote">Fit parts or upgrade a gun in the workshop.</p>' : ''}
 <button id="cnWorkshop" type="button" aria-haspopup="dialog" class="evPrimary">${mark('focus')} Weapon workshop</button>
 <dialog id="wk" aria-label="Weapon workshop"></dialog>${manifest}${weapon}
 <div class="mkStrip" role="group" aria-label="Weapons">${guns}</div>
 ${rail(person ? `${text(person.call)} carries` : 'Each soldier carries', person && !person.loan ? (holds === 'none' ? utilities.none : choices.length ? 'One utility, one throwable' : 'Choose one utility') : '')}<div class="cnStores">${supplies}</div>
 ${lastMission(life)}${found}${overflow}${memorial(life)}`;
}

export const consoleStyle = `${workshopStyle}${commanderXpStyle.replaceAll('#pause', '#envoy')}${quartersStyle}#envoy[data-console] .evManifest{justify-content:space-between}
#envoy .cnLoot{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(14em,100%),1fr));gap:.4em;margin-top:.65em}
#envoy .cnLoot>div{display:grid;align-items:center;grid-template-columns:3em 1fr auto;gap:.55em;padding:.45em .65em;background:#0c1926;color:var(--text)}
#envoy .cnLoot>div>span:first-child{height:2.6em;display:grid;place-items:center}
#envoy .cnLoot :is(svg,i){width:100%;height:100%}
#envoy .cnLoot small{display:block;font:.83em var(--small);text-transform:uppercase}
#envoy[data-console] .evFunds{margin:0}
#envoy[data-console] .evRail{padding:.5em 0 .7em}
#envoy[data-console] .evRail b{color:var(--text)}
#envoy[data-console] .evStrip{grid-template-columns:repeat(auto-fill,minmax(max(3.8em,11%),1fr));gap:.5em}
#envoy[data-console] .evName{padding:.8em 0 .5em}
#envoy[data-console] .evName h3{font-size:2.1em}
#envoy[data-console] :is(.evName,.cnGun,.mkTile) small{font:.95em var(--small);letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
#envoy[data-console] .mkStrip{grid-auto-flow:row;grid-template-columns:repeat(4,minmax(0,1fr));gap:.6em;margin-bottom:.7em}
#envoy[data-console] .cnGun b{font-weight:inherit}
#envoy[data-console] .mkTile{height:6.6em;grid-template-rows:minmax(0,1fr) auto auto}
#envoy[data-console] .mkTile small{max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:.84em;letter-spacing:0}
#envoy[data-console] .mkTile[aria-pressed=true] small{color:#f0dcb8}
#envoy[data-console] .mkTile>.gunFrame{bottom:1.42em}
#envoy[data-console] :is(.evActions,.cnMastery) button{font:1.1em var(--small);min-height:2.9em;padding-inline:1.3em;letter-spacing:.04em}
#envoy[data-console] .evActions{padding-bottom:.6em;flex-wrap:wrap}
#envoy[data-console] .evStrip+.evActions{margin-top:.6em}
#envoy .cnGun{margin-right:auto}
#envoy[data-console] .evActions #cnMelee{font:1em var(--label);padding:.3em .9em;gap:.8em;text-align:left}
#envoy #cnMelee svg{width:5.5em;height:2.5em}
#envoy #cnMelee small{display:block;color:var(--muted);font:.95em var(--label)}
#envoy #cnMelee b{font:1.45em var(--title)}
#envoy .cnGun h3{font-size:1.72em;color:var(--gold);margin-bottom:.2em}
#envoy .cnMastery{margin-bottom:.8em}
#envoy .cnMastery>div:last-of-type{min-height:3.2em}
#envoy .cnMastery button span{font:inherit;color:var(--gold)}
#envoy .cnMastery p{margin:.3em 0 0;font-size:.94em;line-height:1.35;color:var(--muted)}
#envoy .cnMastery p b{font:inherit;color:var(--ice)}
#envoy .evManifest+.ccXP{padding:.2em 0 .7em}
#envoy .cnStores{display:grid;grid-template-columns:repeat(auto-fit,minmax(13em,1fr));gap:.6em}
#envoy .cnStore{display:flex;align-items:center;gap:.8em;padding:.5em 1em;background:var(--plate);border:1px solid #496078;box-shadow:var(--raised)}
#envoy button.cnStore{font:inherit;color:inherit;text-align:left;cursor:pointer}
#envoy button.cnStore[aria-pressed=true]{border-color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold),var(--raised)}
#envoy .cnStore svg{width:2.4em;height:2.4em}
#envoy .cnStore b{font-size:1.12em}
#envoy .cnStore small{font-size:.9em}
#envoy .cnProtection small{display:block;color:var(--muted)}
#envoy .cnStore strong{flex:none;margin-left:auto;font:1.2em DM,monospace;color:var(--ice)}
/* No label, the smallest of them .95 of this, shows under 11 px on a phone. */
@media (max-height:560px),(max-width:560px) {
 #envoy[data-console] .evScene{font-size:10.7px}
 #envoy[data-console] #evExit{font-size:11.6px}
 #envoy[data-console] .evDesk{font-size:11.6px}
 #envoy[data-console] .mkStrip{grid-template-columns:repeat(3,minmax(0,1fr))}
 #envoy[data-console] :is(.mkTile small,.ccXP :is(b,span)){font-size:.95em}
 #envoy[data-console] .evName h3{font-size:1.9em;white-space:nowrap}
 #envoy .cnStore{gap:.5em;padding-inline:.6em}
}
@media (max-width:760px) {
 #envoy[data-console] .mkStrip{grid-template-columns:repeat(2,minmax(0,1fr))}
 #envoy[data-console] .evActions{display:flex;flex-wrap:wrap}
 #envoy[data-console] .cnGun{flex:1 0 100%}
 #envoy[data-console] .evName h3{font-size:1.7em;white-space:nowrap}
}
@media (aspect-ratio < 1/1) {
 #stage:has(#envoy[data-console]){width:100vw;height:100vh;height:100dvh}
 #stage:has(#envoy[data-console])>canvas{height:56.25vw}
 #envoy[data-console]{grid-template-rows:18% 82%}
 #envoy[data-console] .evStrip{grid-template-columns:repeat(4,minmax(0,1fr))}
}
`;
