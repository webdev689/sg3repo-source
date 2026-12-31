// The crew console's Loadout: all that the chosen Starfarer goes down with, in one place. A worn piece opens Storage &
// loadout on its own slot, and Utility and Throw are chosen here.
import { archetypeName, archetypeOf, type Archetype } from '../../../shared/armory.ts';
import { itemName } from '../../../shared/crew/cargo.ts';
import { crossTrained, type CrewGun, type GearBoard } from '../../../shared/crew/gearDesk.ts';
import { meleeOf } from '../../../shared/crew/melee.ts';
import { isProtection, protectionInfo, protectionSlots } from '../../../shared/crew/protection.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { packSize } from '../../../shared/crew/storage.ts';
import {
  gradeOf,
  issuedThrow,
  issueOf,
  type Throwable,
  utilities,
  type Utility,
  issuedUtility,
  isDrone,
} from '../../../shared/crew/supplies.ts';
import { weaponLabel } from '../../../shared/crew/weaponNames.ts';
import { itemFacts } from '../platform/itemFacts.ts';
import { gradeInk, lootIcon, lootTier } from '../platform/loot.ts';
import { meleeArt } from '../platform/meleeArt.ts';
import { utilityOptions } from './cargoLoadout.ts';
import { packCount } from './cargoPanel.ts';
import { rail } from './envoyPanel.ts';
import type { Catalog } from './fieldArmory.ts';
import { fittedArt } from './fittedArt.ts';
import { itemArt } from './itemInspection.ts';
import { bladeName } from './meleeView.ts';
import { plainText as text } from './starfarerCard.ts';

export const modelOf = (
  { pledge }: GearBoard,
  book: Catalog,
  { variant, weapon, archetype = weapon?.archetype }: Pick<CrewGun, 'variant' | 'weapon'> & { archetype?: Archetype },
) => ({
  name: book.founders[pledge!].arms[Math.floor(variant / 2)]!,
  frame: archetypeName(archetype ?? archetypeOf(variant)),
});

interface Piece {
  readonly art: string;
  readonly name: string;
  readonly tier?: number | undefined;
  readonly detail: string;
}
function plate(slot: string, title: string, piece?: Piece) {
  const { art = '+', name = 'Empty', tier, detail = '' } = piece ?? {};
  const label = title + (tier === undefined ? '' : ' · ' + lootTier(tier));
  const ink = tier === undefined ? '' : ` style="color:${gradeInk[tier]}"`;
  return `<button type="button" class="cnStore cnGear" data-gear="${slot}"${piece ? '' : ' data-vacant'} aria-haspopup="dialog" aria-controls="cgCard" aria-label="Change ${label.toLowerCase()} ${text(name)}">
 <i aria-hidden="true">${art}</i><div><small${ink}>${label}</small><b>${text(name)}</b>${detail ? `<small>${text(detail)}</small>` : ''}</div></button>`;
}

/** What they wear and hold, a slot each, as Storage & loadout has them. */
function gear(board: GearBoard, book: Catalog, person: Starfarer) {
  const gun = (slot: 'primary' | 'secondary') => {
    const held = board.guns.find(
      (one) => one.carrier === person.id && (one.slot === 'secondary') === (slot !== 'primary'),
    );
    if (!held) return;
    const { variant, weapon } = held;
    const { name, frame } = modelOf(board, book, held);
    return {
      art: fittedArt(book, board.pledge!, variant, weapon),
      name: weaponLabel(name, weapon) + (weapon?.plus ? ' +' + weapon.plus : ''),
      tier: weapon?.tier,
      detail: frame + (weapon ? ' · Level ' + weapon.level : ''),
    };
  };
  const { id, tier, quick, heavy, ...blade } = meleeOf(person.melee, person.meleeTier, person.meleePlus);
  const melee = {
    art: meleeArt(id, board.pledge ?? undefined, tier),
    name: bladeName(blade),
    tier,
    detail: `Quick ${quick.damage} · Heavy ${heavy.damage}`,
  };
  const worn = protectionSlots.map((slot) => {
    const piece = board.storage[slot + '-' + person.id]?.items[0];
    const title = slot === 'armor' ? 'Armor' : 'Headgear';
    if (!piece || !isProtection(piece.kind)) return plate(slot, title);
    const { kind, tier, plus } = piece;
    const name = itemName(kind) + (plus ? ' +' + plus : '');
    return plate(slot, title, { art: lootIcon({ kind, tier }), name, tier, detail: protectionInfo(kind, tier, plus) });
  });
  return `<div class="cnStores cnWorn" role="group" aria-label="Equipped gear">${plate('primary', 'Primary', gun('primary'))}${
    crossTrained(person) ? plate('secondary', 'Secondary', gun('secondary')) : ''
  }${plate('melee', 'Melee', melee)}${worn.join('')}</div>`;
}

/** Each soldier's issue, to choose from where there is more than one of it. */
function issue(board: GearBoard, person?: Starfarer) {
  const { supplies } = board;
  const { frags, patches } = issueOf(supplies);
  const holds = person ? issuedUtility(person, supplies).kind : 'medkit';
  const throwing = person && issuedThrow(person, supplies).kind;
  const store = (id: string, count: number, tier?: number, slot?: ['utility', Utility] | ['throwable', Throwable]) => {
    const facts = itemFacts(id, tier)!;
    const payload = isDrone(id) ? ' · ' + facts.stats[0]!.value : '';
    const grade =
      tier === undefined ? '' : ` <small style="color:${gradeInk[tier]}">${lootTier(tier)}${payload}</small>`;
    const inside = `${itemArt(facts, tier)}<b>${text(facts.name)}${grade}</b><strong>× ${count}</strong>`;
    const held = !slot || slot[1] === holds || slot[1] === (throwing ?? 'frag');
    if (!slot || !person || person.loan) return held ? `<div class="cnStore">${inside}</div>` : '';
    return `<button type="button" class="cnStore" data-${slot[0]}="${slot[1]}" aria-pressed="${held}">${inside}</button>`;
  };
  const choices = (['inferno', 'vortex'] as const).flatMap((kind) => {
    const tier = person ? gradeOf(person, supplies, kind) : undefined;
    return tier === undefined ? [] : [store(kind, frags, tier, ['throwable', kind])];
  });
  const fixed = !person || person.loan;
  const utility = fixed ? 'Utility' : holds === 'none' ? utilities.none : 'Choose one utility';
  const grenade = fixed || !choices.length ? 'Throwable' : 'Choose one throwable';
  const group = (label: string, items: string) =>
    `<div role="group" aria-label="${label}"><small class="cnIssue">${label}</small><div class="cnStores">${items}</div></div>`;
  const tools = person
    ? utilityOptions({ person, supplies })
        .map(({ kind, tier, count }) => store(kind, count, kind === 'repairTool' ? undefined : tier, ['utility', kind]))
        .join('')
    : store('medkit', patches, supplies.patch);
  const throws = store('frag', frags, undefined, choices.length ? ['throwable', 'frag'] : undefined) + choices.join('');
  return `<div class="cnSupplies"${choices.length || fixed ? '' : ' data-single'}>${group(utility, tools)}${group(grenade, throws)}</div>`;
}

/** `who` goes down with it all, or each soldier with the same issue while no one is aboard. */
export function loadout(board: GearBoard, book: Catalog, person?: Starfarer) {
  const pack = person && board.storage[person.id];
  if (!pack) return rail(person ? 'Loadout' : 'Each soldier carries', '') + issue(board, person);
  const penalty = !crossTrained(person)
    ? ''
    : `<p class="cnNote">Cross-Trained · ${
        board.guns.some((copy) => copy.carrier === person.id && copy.slot === 'secondary')
          ? 'Two equipped · −25% reserve ammo per gun'
          : 'A second weapon reduces both reserves by 25%'
      }</p>`;
  const packButton = `<button type="button" id="cnPack" aria-haspopup="dialog" aria-controls="cgCard">${packSize(person).name} pack <b>${packCount(pack)}</b> ›</button>`;
  return `${rail('Loadout', packButton)}
 ${person.loan ? '<p class="cnNote">On loan · Faction gear is fixed. You can still manage the pack.</p>' : gear(board, book, person) + penalty}${issue(board, person)}`;
}

export const loadoutStyle = `#envoy .cnStores{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(13em,100%),1fr));gap:.6em}
#envoy .cnStore{display:flex;align-items:center;justify-content:flex-start;gap:.8em;min-width:0;padding:.5em 1em;background:var(--plate);border:1px solid #496078;box-shadow:var(--raised)}
#envoy button.cnStore{font:inherit;color:inherit;text-align:left;cursor:pointer}
#envoy button.cnStore[aria-pressed=true]{border-color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold),var(--raised)}
#envoy .cnStore svg{width:2.4em;height:2.4em}
#envoy .cnStore b{font-size:1.12em}
#envoy .cnStore small{font-size:.95em}
#envoy .cnStore strong{flex:none;margin-left:auto;font:1.2em DM,monospace;color:var(--ice)}
#envoy .cnGear{padding-inline:.7em}
#envoy .cnWorn{grid-template-columns:repeat(auto-fit,minmax(min(max(13.5em,34%),100%),1fr))}
#envoy .cnGear>i{flex:none;display:grid;place-items:center;width:5.4em;height:2.7em;font-style:normal}
#envoy .cnGear>i>*{width:100%;height:100%}
#envoy .cnGear>div{min-width:0}
#envoy .cnGear :is(b,small){display:block}
#envoy .cnGear small{color:var(--muted)}
#envoy .cnGear b{margin:.1em 0;font:1.35em/1.15 var(--title)}
#envoy .cnGear[data-vacant]{border-style:dashed;color:var(--muted)}
#envoy .cnIssue{display:block;margin:.9em 0 .5em;font:.95em var(--small);letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}

@media (max-width:560px){#envoy .cnGear{gap:.5em}#envoy .cnGear>i{width:3.5em;height:2.2em}}
`;
