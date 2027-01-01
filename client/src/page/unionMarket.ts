import { fittings, gear, guns, type Offer, stock } from '../../../shared/union/catalog.ts';
import type { Gear, Item } from '../../../shared/union/types.ts';
import { options } from '../../../shared/crew/look.ts';
import { reading as fact } from './marketTrade.ts';
import { readings } from './unionGear.ts';
import { plural, stackBadge } from './quantity.ts';
import { tick } from './envoyPanel.ts';
import { art, badge } from './unionArt.ts';
import { type Desk, text, metric, reading } from './unionDesk.ts';

const armor = (item: Item): item is Gear => gear.includes(item as Gear);
const gun = (item: Item) => guns.includes(item as Gear);
const axis = 'Reforges each equipped primary on deployment. You can still lose the original weapon in combat.';
const groups = ['All', 'Regalia', 'Arms', 'Props'];
/** Union goods have no grade. Each kind has its rack, its name and an ink in a grade's place. */
function kindOf(item: Item) {
  if (gun(item)) return { group: 'Arms', kind: 'Axis reforged', ink: 'var(--ice)' };
  if (armor(item)) return { group: 'Regalia', kind: 'Union regalia', ink: 'var(--gold)' };
  return { group: 'Props', kind: 'Frigate prop', ink: '#899eaf' };
}
/** Every good, with the guns that are not on sale today, and the order they lie in. */
const goods = new Map([0, 1, 2].flatMap((day) => stock(day)).map((offer) => [offer.item, offer]));
export function gearLabel(item: Gear) {
  return goods.get(item)?.name ?? 'Unknown';
}
const order: Item[] = [...gear, ...fittings];
const alone = '<p>Your equipment stays with you. Join a Union to display its sigil and donate props.</p>';
/** A good's name before its price or count: a dot divides the two, so its own dot goes. */
const spoken = ({ name }: Offer) => name.replace(' · ', ' ');

function fitting(desk: Desk, item: Item) {
  const sigil = desk.view.union?.sigil;
  if (sigil && item === 'starfarer' && !desk.crew.length) return badge(sigil);
  return art(item, sigil);
}
function use(desk: Desk, item: Item) {
  const { me, union } = desk.view;
  if (armor(item)) {
    const worn = me.equipped.includes(item);
    const crew = item === 'starfarer';
    return (
      desk.action(
        (worn ? 'Unequip' : 'Equip') + (crew ? ' for crew' : ''),
        { type: 'equip', item },
        undefined,
        false,
        worn ? '' : 'evPrimary',
      ) + (crew && desk.counter && desk.tab === 'Market' ? desk.link('Equipment', 'Dress crew') : '')
    );
  }
  if (!union) return '<b class="mkOwned">In personal storage</b>';
  if (!union.ship) return '<b class="mkOwned">Commission a frigate to donate props.</b>';
  return (
    desk.action('Donate ' + item, { type: 'donate', kind: item }, 'Give this ' + item + ' to the Union permanently?') +
    (desk.aboard && desk.place !== 'equipment'
      ? desk.button('Furnish', () => {
          desk.placing = item;
          desk.moving = 0;
          desk.select('Build');
        })
      : '')
  );
}

const inGroup = (offers: Offer[], group: string) =>
  offers.filter(({ item }) => group === 'All' || kindOf(item).group === group);

function rack(desk: Desk, offers: Offer[], chosen?: Item) {
  const { owned } = desk.view.me;
  const choose = (item: Item) => {
    desk.slot = item;
    desk.held = false;
  };
  const tabs = groups
    .map((group) =>
      desk.button(
        group,
        () => {
          desk.filter = group;
          choose(inGroup(offers, group)[0]!.item);
        },
        { selected: desk.filter === group },
      ),
    )
    .join('');
  const tiles = inGroup(offers, desk.filter)
    .map((offer) => {
      const { item, name, cost } = offer;
      const { kind, ink } = kindOf(item);
      const state = armor(item) && owned[item] ? 'Owned' : '';
      const label = spoken(offer) + ' · ' + (state || cost + ' Writs');
      const face = `<i>${fitting(desk, item)}</i><b>${kind}</b><strong>${text(name)}</strong><small>${cost} Writs</small>`;
      return desk.button(face, () => choose(item), {
        ...{ css: 'fxTile', label, hint: label, selected: item === chosen },
        more: `style="--grade:${ink}"${state && ` data-state="${state}"`}${gun(item) ? ' data-wide' : ''}`,
      });
    })
    .join('');
  return `<section class="fxStock" data-scope="stock"><div class="fxRail"><h2>Vendor stock</h2><small>${reading(offers.length)} offers</small></div>
 <div class="fxTypes">${tabs}</div><div class="fxGrid" data-scroll="stock">${tiles}</div></section>`;
}

/** The commander's own goods on the crew's cargo grid, each two cells high, with `ledger` under the grid. */
function hold(desk: Desk, chosen?: Item, ledger = '') {
  const { me } = desk.view;
  const own = order.filter((item) => me.owned[item]);
  const slots = own.map((item) => {
    const count = me.owned[item]!;
    const worn = armor(item) && me.equipped.includes(item);
    const label = spoken(goods.get(item)!) + ' · quantity ' + count + (worn ? ', equipped' : '');
    const face = `<i class="cgArt">${fitting(desk, item)}</i>${worn ? `<i class="uhWorn">${tick}</i>` : ''}${stackBadge(count)}`;
    const fire = () => {
      desk.slot = item;
      desk.held = true;
    };
    return desk.button(face, fire, {
      ...{ css: 'cgSlot', label, hint: label, selected: item === chosen },
      more: `style="--grade:${kindOf(item).ink}"${gun(item) ? ' data-kind="weapon"' : ''}`,
    });
  });
  const count = own.reduce((sum, item) => sum + me.owned[item]!, 0);
  return `<section class="fxHold" data-scope="hold"><div class="cgBay"><div class="cgRail"><strong>Your inventory</strong><small>${plural(count, 'item')}</small></div>
 <div class="cgScroll" data-scroll="hold"><div class="cgGrid">${slots.join('')}</div>${ledger}</div></div>${
   ledger ? '' : `<p>${count ? 'Select an item to use or donate it.' : 'Your hold is empty.'}</p>`
 }</section>`;
}

/** The card beside the racks: an offer to buy, or with `held` one of the commander's own. */
function card(desk: Desk, { item, name, cost, detail }: Offer, held: boolean) {
  const { me, union } = desk.view;
  const have = me.owned[item] ?? 0;
  const owned = armor(item) && !!have;
  const short = cost - me.writs;
  const { kind, ink } = kindOf(item);
  const worn = armor(item) && me.equipped.includes(item);
  const status = worn ? 'Equipped' : held || owned ? 'In storage' : '';
  const sale = !held && !owned;
  const picture = fitting(desk, item);
  const message = 'Buy ' + name + ' for ' + cost + ' personal Writs?';
  const buy = sale
    ? desk.button(`Buy<span>${cost} Writs</span>`, () => desk.send({ type: 'purchase', item }, message), {
        ...{ css: 'evPrimary', label: 'Buy · ' + cost + ' Writs', disabled: short > 0 || desk.busy },
      })
    : use(desk, item);
  return `<section class="fxFocus" data-scope="item-${item}"><div class="fxRail"><h2>${held ? 'Owned' : 'Purchase'}</h2><small>${status}</small></div>
 <div class="fxRead" data-scroll="item-${item}"><div class="mkProduct"><div class="mkBay">${gun(item) ? picture : `<div class="mkCargo">${picture}</div>`}</div>
 <div class="mkLine"><div><small style="color:${ink}">${kind}</small><h3>${text(name)}</h3></div></div>
 ${armor(item) && gun(item) ? readings(item, me.foundry) : `<div class="mkFacts">${held ? '' : fact('Price', cost + ' Writs')}${fact('Owned', have)}</div>`}</div>
 <p>${text(detail)}${gun(item) ? ' ' + axis : ''}</p>
 ${item === 'starfarer' && !desk.crew.length ? '<p>Recruit a Starfarer to preview this uniform.</p>' : ''}
 ${sale && short > 0 ? `<p class="fxWarning">Earn ${plural(short, 'more Writ')} from daily tasks.</p>` : ''}
 ${held ? '' : `<p>Deep Reach selection changes daily at ${reading('00:00 UTC')}. Gear stays yours. Donated props stay aboard.</p>`}${union ? '' : alone}</div>
 <div class="evActions">${buy}</div></section>`;
}

export function market(desk: Desk) {
  const { me, day } = desk.view;
  const offers = stock(day);
  const own = desk.held && me.owned[desk.slot] ? goods.get(desk.slot) : undefined;
  const offer = own ?? offers.find((row) => row.item === desk.slot) ?? inGroup(offers, desk.filter)[0]!;
  return `<div class="fxDesk"><div class="fxTrade">${rack(desk, offers, own ? undefined : offer.item)}${card(desk, offer, !!own)}${hold(desk, own?.item)}</div></div>`;
}

function wardrobe(desk: Desk) {
  const { me } = desk.view;
  if (!me.owned.starfarer) return '<p>Buy a Starfarer Outfit to customize your crew.</p>';
  if (!desk.crew.length) return '<p>Recruit Starfarers to dress them here.</p>';
  return desk.crew
    .map(({ name, serial }) => {
      const selection = me.dress?.[serial] ?? { outfit: me.equipped.includes('starfarer'), headgear: 0 };
      const { outfit, headgear } = selection;
      const hats = ['Original', options.headset[1]!, options.headset[2]!, options.headset[0]!].map((label, index) =>
        desk.button(label, () => desk.send({ type: 'dress', serial, outfit, headgear: index }), {
          selected: headgear === index,
          disabled: desk.busy,
        }),
      );
      return `<article class="uhWardrobe" data-scope="wardrobe-${serial}"><canvas data-recruit="${serial}" width="52" height="67" aria-label="${text(name)}"></canvas><div><h3>${text(name)}</h3>
 <div class="fxTypes">${desk.action(outfit ? 'Restore outfit' : 'Wear Union outfit', { type: 'dress', serial, outfit: !outfit, headgear })}</div>
 <small>Headgear</small><div class="fxTypes">${hats.join('')}</div></div></article>`;
    })
    .join('');
}
export function equipment(desk: Desk) {
  const { me, union } = desk.view;
  const chosen = me.owned[desk.slot] ? desk.slot : order.find((item) => me.owned[item]);
  const ledger = `<div class="mkFacts">${fact('Earned', metric(me.earned) + ' W')}${fact('Spent', metric(me.spent) + ' W')}${fact('Pledged', metric(me.donated) + ' Cr')}</div>
 ${union && desk.counter ? desk.link('Market', 'Shop at the Unionmaster') : ''}`;
  return `<div class="fxDesk"><div class="fxTrade fxOwn">${hold(desk, chosen, ledger)}${
    chosen
      ? card(desk, goods.get(chosen)!, true)
      : `<section class="fxFocus"><div class="fxRail"><h2>Owned</h2></div><div class="fxRead"><p>No gear in storage.</p>${union ? '' : alone}</div></section>`
  }<section class="fxWardrobe" data-scroll="wardrobe"><div class="fxRail"><h2>Starfarer wardrobe</h2><small>${reading(plural(desk.crew.length, 'Starfarer'))}</small></div>${wardrobe(desk)}</section></div></div>`;
}
