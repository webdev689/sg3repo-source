import { frigateCost, upgradeCost, fittings, tints, validPlacement } from '../../../shared/union/catalog.ts';
import { roomPlans, roomQuote, layoutOf } from '../../../shared/union/plans.ts';
import { chartLabel } from '../platform/skyCatalog.ts';
import { type Desk, reading, heading, metric, text, info, placeName, progress } from './unionDesk.ts';
import { plural } from './quantity.ts';
import { art } from './unionArt.ts';

function project(desk: Desk) {
  const { me, union } = desk.view;
  const { ship, fund } = union!;
  const cost = ship ? upgradeCost(ship.level) : frigateCost;
  if (!cost) return heading('Refit complete', 'Top tier');
  const left = cost - fund;
  const max = Math.min(me.credits, left);
  const credits = Number(desk.pledge);
  const ready = Number.isSafeInteger(credits) && credits > 0 && credits <= max;
  const leader = desk.foreman;
  return `${heading(ship ? 'Upgrade to tier ' + (ship.level + 1) : 'Commission a frigate', reading(metric(fund) + ' / ' + metric(cost) + ' Cr'))}
 ${progress(fund, cost, 'Union fund')}
 ${
   left
     ? `<p>Contributions stay in the Union fund. ${plural(left, 'Credit')} still needed.</p>
 <div class="uhActions"><input inputmode="numeric" autocomplete="off" data-model="pledge" aria-label="Credits to pledge" placeholder="Credits" value="${text(desk.pledge)}">
 ${desk.button('Max', () => (desk.pledge = String(max)), { disabled: !max })}
 ${desk.action('Pledge', { type: 'pledge', credits }, 'Give ' + plural(credits, 'Credit') + ' to this project permanently?', !ready, 'uhPrimary')}</div>`
     : leader
       ? `<div class="uhActions">${desk.action(
           ship ? 'Upgrade frigate' : 'Commission frigate',
           { type: ship ? 'upgrade' : 'frigate' },
           'Spend ' + metric(cost) + ' from the Union fund?',
           false,
           'uhPrimary',
         )}</div>`
       : '<p>Fully funded. An officer or leader can complete the order.</p>'
 }`;
}
export function frigate(desk: Desk) {
  const { union, formations, visiting } = desk.view;
  const own = union!;
  const { ship } = own;
  const crew = formations.find((row) => row.tag === own.tag)?.aboard ?? [];
  const board = desk.passage
    ? desk.action('Board frigate', { type: 'board' }, undefined, false, 'uhPrimary')
    : '<p>Board from the Unionmaster or your vessel.</p>';
  const atHome = desk.aboard;
  const paint = desk.dirty ? desk.paint : (ship?.paint ?? own.sigil.tint);
  const light = desk.dirty ? desk.light : (ship?.light ?? 2);
  return `<div class="uhPair"><section class="uhField">
 <small>${ship ? 'In orbit · ' + text(chartLabel(ship.planet)) : 'Foundry design · ' + placeName(own.home)}</small>
 <canvas data-paint="${paint}" width="704" height="328" aria-label="${own.foundry} frigate hull"></canvas>
 <h2>${own.foundry} frigate</h2>
 ${
   ship
     ? `<div class="uhStats">${info('Tier', String(ship.level))}${info('Aboard', String(crew.length))}${info('Fittings', String(ship.props.length))}</div>
 <div class="uhActions">${atHome ? desk.link('Build', 'Furnish') : board}
 </div>${atHome ? '<p>Officers set the course at the galaxy map, on the starboard side.</p>' : ''}`
     : '<p>A shared home with its own Unionmaster, galaxy map and observation deck.</p>'
 }
 ${visiting ? `<p>Visiting ${text(visiting.name)} [${text(visiting.tag)}]</p>` : ''}</section>
 <section>${project(desk)}
 ${
   atHome && desk.foreman
     ? `${heading('Appearance', 'Free')}
 ${desk.colors('Hull paint', paint, (n) => {
   desk.light = light;
   desk.dirty = true;
   desk.paint = n;
 })}
 ${desk.colors('Cabin light', light, (n) => {
   desk.paint = paint;
   desk.dirty = true;
   desk.light = n;
 })}
 <div class="uhLight" style="--light:${tints[light]}"></div>
 <div class="uhActions">${desk.action('Apply colors', { type: 'style', paint, light }, undefined, !desk.dirty, 'uhPrimary')}${desk.button('Discard', () => (desk.dirty = false), { disabled: !desk.dirty })}</div>`
     : ''
 }
 ${
   ship
     ? `${heading('Flying alongside', reading(plural(crew.length, 'ship')))}
 ${crew.map((person) => `<div class="uhRecord"><span>${desk.who(person.id)}</span><small>${text(person.vessel || person.foundry)}</small></div>`).join('') || '<p>No one aboard.</p>'}`
     : ''
 }
 </section></div>`;
}

function roomChooser(desk: Desk) {
  const { day, me, union } = desk.view;
  if (!desk.aboard || union?.ship?.props.length !== 0) return '';
  const { plan } = desk;
  const buttons = roomPlans
    .map((name) =>
      desk.button(name, () => (desk.plan = plan === name ? undefined : name), {
        selected: plan === name,
        disabled: desk.busy,
        label: 'Preview ' + name,
      }),
    )
    .join('');
  const chooser = heading('Room plans', 'Empty deck') + `<div class="uhActions">${buttons}</div>`;
  if (!plan)
    return chooser + '<p>Preview a furnished deck, or place fittings by hand. You can rearrange them for free.</p>';
  const { cost, pieces, donating, buying } = roomQuote(plan, day, me, union);
  const message = `Install ${pieces} fittings? Spend ${plural(cost, 'personal Writ')} on ${plural(buying, 'new fitting')} and permanently donate ${donating} in total to the Union, including ${donating - buying} from your inventory.`;
  return (
    chooser +
    `<div class="uhStats">${info('Union stores', String(pieces - donating))}${info('Personal', String(donating - buying))}${info('Buy', String(buying))}</div>
  <p>${pieces} fittings · ${donating} donated permanently. Placement is free.${me.writs < cost ? ' Earn ' + plural(cost - me.writs, 'more Writ') + '.' : ''}</p>
  <div class="uhActions">${desk.action('Install ' + plan + ' · ' + reading(metric(cost) + ' Writs'), { type: 'furnish', plan, cost, donating }, message, me.writs < cost, 'uhPrimary')}
  ${desk.button('Back to manual', () => (desk.plan = undefined))}</div>`
  );
}

export function builder(desk: Desk) {
  const { union, me } = desk.view;
  const own = union!;
  const ship = own.ship!;
  if (ship.props.length) desk.plan = undefined;
  const layout = desk.plan && desk.aboard ? layoutOf(desk.plan) : undefined;
  const moving = ship.props.find((row) => row.id === desk.moving);
  const kind = moving?.kind ?? desk.placing;
  const { x, z, turn } = desk;
  const valid = validPlacement(ship, x, z, turn, moving?.id);
  const count = own.stock[kind] ?? 0;
  const canPlace = valid && !!count && !moving;
  const map = Array.from({ length: 13 * 9 }, (_value, index) => {
    const col = (index % 13) - 6;
    const row = Math.floor(index / 13) - 4;
    if (!col || !row) return '<i class="uhAisle" aria-hidden="true"></i>';
    if (layout) {
      const fitting = layout.find(([, x, z]) => x === col && z === row);
      return `<i class="uhPlanned">${fitting ? `<span style="transform:rotate(${fitting[3] * 90}deg)">${art(fitting[0], own.sigil)}</span>` : ''}</i>`;
    }
    const piece = ship.props.find((prop) => prop.x === col && prop.z === row);
    const preview = col === x && row === z && valid;
    const facing = preview ? turn : piece?.turn;
    const display = preview ? kind : piece?.kind;
    const label = (piece ? 'Select ' + piece.kind : 'Tile') + ' ' + col + ', ' + row;
    return desk.button(
      display ? `<span style="transform:rotate(${(facing ?? 0) * 90}deg)">${art(display, own.sigil)}</span>` : '',
      () => {
        desk.x = col;
        desk.z = row;
        if (piece) {
          desk.turn = piece.turn;
          desk.moving = piece.id;
          desk.placing = piece.kind;
        }
      },
      {
        label,
        selected: preview,
        hint: label,
        css: preview ? 'uhPreview' : moving && piece?.id === moving.id ? 'uhOrigin' : '',
      },
    );
  }).join('');
  const board = `<div class="uhPair uhBuilder"><section>${heading(desk.plan ? desk.plan + ' preview' : 'Observation deck', 'Facing the window')}
 <div class="uhDeck" style="--light:${tints[ship.light]}">${map}</div>`;
  if (layout)
    return `${board}<p>Review the fittings before you install this plan.</p></section><section>${roomChooser(desk)}</section></div>`;
  return `${board}<div class="uhActions">${
    desk.spatial
      ? desk.button(
          'Arrange in 3D',
          () => {
            desk.arranging = true;
          },
          { css: 'uhPrimary' },
        )
      : ''
  }${desk.action('Undo last edit', { type: 'undo' })}<small>Keep the main aisles clear</small></div>
 <p>Select a fitting on deck to move it. Choose an empty tile to preview the new position.</p></section>
 <section>${roomChooser(desk)}${heading(moving ? 'Move ' + kind : 'Place ' + kind, 'Free')}
 <div class="uhStats">${info('Tile', x + ', ' + z)}${info('Rotation', turn * 90 + '°')}${info('In stores', String(count))}</div>
 <div class="uhActions">${desk.button('Rotate', () => (desk.turn = (turn + 1) % 4))}
 ${
   moving
     ? desk.action(
         'Move',
         { type: 'move', id: moving.id, x, z, turn },
         undefined,
         !valid || (moving.x === x && moving.z === z && moving.turn === turn),
         'uhPrimary',
       ) +
       desk.action('Store', { type: 'store', id: moving.id }) +
       desk.button('Cancel', () => (desk.moving = 0))
     : desk.action('Place', { type: 'place', kind, x, z, turn }, undefined, !canPlace, 'uhPrimary')
 }</div>
 ${heading('Union stores', 'Shared')}
 <div class="uhInventory">${fittings
   .map((prop) =>
     desk.button(
       art(prop, own.sigil) + '<b>' + placeName(prop) + '</b>',
       () => {
         desk.placing = prop;
         desk.moving = 0;
         desk.turn = 0;
       },
       {
         selected: !moving && kind === prop,
         css: 'mkTile',
         note: String(own.stock[prop] ?? 0),
         label: 'Choose ' + prop + ' · ' + (own.stock[prop] ?? 0) + ' in stores',
       },
     ),
   )
   .join('')}</div>
 <p>You own ${reading(me.owned[kind] ?? 0)} × ${kind}. Give it to the Union before placing it.</p>
 <div class="uhActions">${desk.action('Donate ' + kind, { type: 'donate', kind }, 'Give one ' + kind + ' to the Union permanently?', !me.owned[kind])}
 ${desk.counter ? desk.link('Market', 'Buy props') : '<p>Visit the Unionmaster aboard for more.</p>'}</div>
 </section></div>`;
}
