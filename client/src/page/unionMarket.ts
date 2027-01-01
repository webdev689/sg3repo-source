import { fittings, gear, guns, stock } from '../../../shared/union/catalog.ts';
import type { Gear, Item, Prop } from '../../../shared/union/types.ts';
import { options } from '../../../shared/crew/look.ts';
import { readings } from './unionGear.ts';
import { plural } from './quantity.ts';
import { art, badge } from './unionArt.ts';
import { type Desk, heading, text, metric, info, placeName } from './unionDesk.ts';

const armor = (item: Item): item is Gear => gear.includes(item as Gear);
const gun = (item: Item) => guns.includes(item as Gear);
const axis = 'Reforges each equipped primary on deployment. You can still lose the original weapon in combat.';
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
        worn ? '' : 'primary',
      ) + (crew && desk.counter && desk.tab === 'Market' ? desk.link('Equipment', 'Dress crew') : '')
    );
  }
  if (!union) return '<small>In personal storage</small>';
  if (!union.ship) return '<small>Commission a frigate to donate props.</small>';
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
export function market(desk: Desk) {
  const { me, day } = desk.view;
  const offers = stock(day);
  const offer = offers.find((row) => row.item === desk.slot) ?? offers[0]!;
  const { item, cost, name, detail } = offer;
  const have = me.owned[item] ?? 0;
  const owned = armor(item) && have;
  const color = gun(item) ? 'Axis reforged' : armor(item) ? 'Union regalia' : 'Frigate prop';
  return `<div class="uhPair uhMarket"><section>
 ${heading('Unionmaster', offers.length + ' offers')}
 <div class="uhInventory">${offers
   .map((row) => {
     const count = me.owned[row.item] ?? 0;
     return desk.button(fitting(desk, row.item) + '<b>' + text(row.name) + '</b>', () => (desk.slot = row.item), {
       css: 'mkTile',
       selected: row.item === item,
       label: row.name,
       note: count && armor(row.item) ? 'Owned' : row.cost + ' W',
     });
   })
   .join('')}</div></section>
 <section><div class="mkProduct"><div class="uhBay">${fitting(desk, item)}</div>
 <div class="mkLine"><h3>${text(name)}</h3><span class="mkPrice">${cost} Writs</span></div></div>
 <small>${color} · ${have} owned</small><p>${text(detail)}${gun(item) ? ' ' + axis : ''}</p>
 ${armor(item) && gun(item) ? readings(item, me.foundry) : ''}
 ${item === 'starfarer' && !desk.crew.length ? '<p>Recruit a Starfarer to preview this uniform.</p>' : ''}
 <div class="uhActions">
 ${owned ? '' : desk.action('Buy · ' + cost + ' Writs', { type: 'purchase', item }, 'Buy ' + name + ' for ' + cost + ' personal Writs?', cost > me.writs, 'primary')}
 ${have ? use(desk, item) : ''}</div>
 ${cost > me.writs && !owned ? `<p>Earn ${plural(cost - me.writs, 'more Writ')} from daily tasks.</p>` : ''}
 <p>Deep Reach selection changes daily at 00:00 UTC. Gear stays yours. Donated props stay aboard.</p>
 </section></div>`;
}

function wardrobe(desk: Desk) {
  const { me } = desk.view;
  if (!me.owned.starfarer) return '<p>Buy a Starfarer Outfit to customize your crew.</p>';
  if (!desk.crew.length) return '<p>Recruit Starfarers to dress them here.</p>';
  return desk.crew
    .map(({ name, serial }) => {
      const selection = me.dress?.[serial] ?? { outfit: me.equipped.includes('starfarer'), headgear: 0 };
      const { outfit, headgear } = selection;
      return `<article class="uhWardrobe"><canvas data-recruit="${serial}" width="52" height="67" aria-label="${text(name)}"></canvas><div><div class="uhActions"><b>${text(name)}</b>
 ${desk.action(outfit ? 'Restore outfit' : 'Wear Union outfit', { type: 'dress', serial, outfit: !outfit, headgear })}</div>
 <div class="uhActions"><small>Headgear</small>${[
   'Original',
   options.headset[1]!,
   options.headset[2]!,
   options.headset[0]!,
 ]
   .map((label, index) =>
     desk.button(label, () => desk.send({ type: 'dress', serial, outfit, headgear: index }), {
       selected: headgear === index,
       disabled: desk.busy,
     }),
   )
   .join('')}</div></div></article>`;
    })
    .join('');
}
export function equipment(desk: Desk) {
  const { me, union } = desk.view;
  const owned = gear.filter((item) => me.owned[item]);
  const furniture = fittings.filter((item) => me.owned[item]);
  const items = [...stock(0), ...stock(1), ...stock(2)];
  function line(item: Prop | Gear) {
    const offer = items.find((row) => row.item === item)!;
    return `<div class="uhRow">${fitting(desk, item)}<div><b>${text(offer.name)}${armor(item) && me.equipped.includes(item) ? ' · Equipped' : ''}</b>
 <small>${armor(item) ? text(offer.detail) : me.owned[item] + ' × ' + placeName(item)}</small></div>
 <div class="uhActions">${use(desk, item)}</div></div>`;
  }
  return `<div class="uhPair"><section>${heading('Your inventory', 'Personal')}
 <div class="uhStats">${info('Earned', metric(me.earned) + ' W')}${info('Spent', metric(me.spent) + ' W')}${info('Pledged', metric(me.donated) + ' Cr')}</div>
 ${union ? '' : '<p>Your equipment stays with you. Join a Union to display its sigil and donate props.</p>'}
 ${owned.map(line).join('') || '<p>No gear in storage.</p>'}
 ${owned.some(gun) ? `<p>${axis}</p>` : ''}
 ${heading('Props', plural(furniture.length, 'type'))}${furniture.map(line).join('') || '<p>Your hold is empty.</p>'}
 ${union && desk.counter ? desk.link('Market', 'Shop at the Unionmaster') : ''}</section>
 <section>${heading('Starfarer wardrobe', desk.crew.length + ' crew')}${wardrobe(desk)}</section></div>`;
}
