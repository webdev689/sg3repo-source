// All supply inspections read a snapshot. Item facts carry no price, wallet or purchase commands.
import { itemFacts, type ItemFacts } from '../platform/itemFacts.ts';
import { lootColor, lootIcon, lootTier } from '../platform/loot.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { isThrowable } from '../../../shared/crew/supplies.ts';
import { medpatchCounts, supplyTier } from '../platform/supplyGrades.ts';
import { inspectionTitle, plainText as text } from './starfarerCard.ts';

export interface ItemReading {
  facts: ItemFacts;
  count?: number;
  tier?: number;
  grades?: readonly number[];
  price?: number;
}

export function carriedItem(
  id: string,
  count: number,
  tier?: number,
  grades?: readonly number[],
): ItemReading | undefined {
  const facts = itemFacts(id, tier);
  if (!facts) return;
  if (facts.id !== 'medkit') return { facts, count, ...(tier !== undefined && { tier }) };
  return {
    facts,
    count,
    ...(tier !== undefined && { tier: supplyTier(tier) }),
    ...(grades && { grades: medpatchCounts(grades) }),
  };
}

export function portableItems(person: Starfarer, med: number, frags: number) {
  const read = (id: string, count: number) => {
    const facts = itemFacts(id, undefined, 'portable', person);
    return facts && { facts, count };
  };
  return [read(person.utility, med), read(person.throwable, frags)];
}

const symbols = {
  supply: 'M5 7h14l2 4v9H3v-9zm-2 4h18m-12 0v3h6v-3M8 7V4h8v3',
  burst: 'M12 2l2.6 6.4L21 5l-3.3 7 4.3 4-7 .7L12 22l-3-5.3-7-.7 4.3-4L3 5l6.4 3.4z',
  aid: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  clock: 'M10 2h4m-2 0v3m6 2 2-2M12 9v5l3 1M12 5a8.5 8.5 0 1 0 .01 0',
  storage: 'M4 4h16v6H4zm0 10h16v6H4zM10 7h4m-4 10h4',
  range: 'M2 12h6m8 0h6M12 2v6m0 8v6M12 4a8 8 0 1 0 .01 0',
};
function icon(key: keyof typeof symbols) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${symbols[key]}"/></svg>`;
}
const number = (n: number) => n.toLocaleString('en-US');

export const itemArt = (facts: ItemFacts, tier = 0) => lootIcon({ kind: facts.art, tier });

function gradeCounts(grades: readonly number[]) {
  return `<div class="siGrades">${grades
    .map(
      (n, tier) =>
        `<div style="--rarity:${lootColor({ kind: 'medkit', tier })}"><small>${lootTier(tier)}</small><b>${number(n)}</b></div>`,
    )
    .join('')}</div>`;
}

export function itemContents(reading: ItemReading) {
  const { facts, count, price, grades, tier } = reading;
  const { art, category, slot, name, summary, stats, notes } = facts;
  const thrown = isThrowable(art),
    aid = art === 'medkit';
  const plain = art === 'repair' || (aid && tier === undefined);
  const ink = () => lootColor({ kind: thrown || art === 'repair' ? 'medkit' : art, tier: tier ?? 0 });
  const accent = art === 'frag' ? '#ffc36c' : plain ? '#8de2be' : ink();
  const values = stats
    .map(({ label, value }) => `<div><small>${text(label)}</small><b>${text(value)}</b></div>`)
    .join('');
  const tag = tier === undefined ? category : lootTier(tier);
  const stock = count === undefined ? '' : `<div><small>Carried</small><b>× ${number(count)}</b></div>`;
  const cost = price === undefined ? '' : `<div><small>Price</small><b>${number(price)} Credits</b></div>`;
  const notesList = notes
    .map(
      ({ title, text: description }, i) => `<li class="sfPerk">
    <i>${icon(thrown ? (i ? 'range' : 'clock') : i ? 'storage' : 'supply')}</i>
    <div><div class="sfPerkHead"><b>${text(title)}</b></div><p>${text(description)}</p></div></li>`,
    )
    .join('');
  return `<div class="sfDossier siSheet" style="--grade:${accent}">
    <section class="sfGunFile">
    <div class="sfWeapon">
    <div class="sfGunTitle"><div><h2>${text(name)}</h2><div class="sfMake"><span class="sfGrade">${text(tag)}</span><span>${text(slot)}</span></div></div></div>
    <div class="sfRack siArt">${itemArt(facts, tier)}</div>
    <div class="siStats">${values}</div></div>
    <div class="siStock">${icon('supply')}${stock}${cost}${grades?.length ? gradeCounts(grades) : ''}</div></section>
    <section class="sfPerks"><div class="sfIntrinsic">${icon(thrown ? 'burst' : aid ? 'aid' : 'storage')}
    <div><small>Function</small><h3>${text(facts.purpose)}</h3></div>
    <p>${text(summary)}</p></div>
    <div class="sfPerksTitle"><h3>Field notes</h3><i></i></div><ul>${notesList}</ul>
    </section></div>`;
}

export function itemDialog(reading?: ItemReading) {
  return `<dialog id="sfItemCard" aria-labelledby="sfItemTitle">
   ${inspectionTitle('sfItem', 'Item details', icon('supply'))}
   <div data-inspection-body>${reading ? itemContents(reading) : ''}</div></dialog>`;
}
