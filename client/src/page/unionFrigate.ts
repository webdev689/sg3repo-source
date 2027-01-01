import {
  frigateCost,
  upgradeCost,
  fittings,
  tints,
  validPlacement,
  destinations,
} from '../../../shared/union/catalog.ts';
import { roomPlans, roomQuote, layoutOf } from '../../../shared/union/plans.ts';
import { PLANETS } from '../../../shared/war/galaxy.ts';
import { SKY_WORLDS, chartLabel, skyWorld } from '../platform/skyCatalog.ts';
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
 <div class="uhActions">${atHome ? desk.link('Chart', 'Galactic map') + desk.link('Build', 'Furnish') : board}
 </div>`
     : '<p>A shared home with its own Unionmaster, chart and observation deck.</p>'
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

const atmospheres = {
  frost: '#96d8f2',
  spore: '#9eca88',
  cinder: '#f88955',
  desert: '#dfa96b',
  gas: '#e9cd8d',
  crystal: '#c6a5ff',
  ocean: '#5c94e4',
  storm: '#9686be',
};
// The Conquest atlas has six 512×256 surfaces per row, then two rows
// of emission masks and a half-row of weather. Crop the near hemisphere.
function globe(id: string) {
  const world = PLANETS.get(id);
  const shade = world ? atmospheres[world.terrain] : '#7bc7a0';
  const index = SKY_WORLDS.findIndex((row) => row.id === id);
  const x = ((2 * (index % 6) + 0.5) * 100) / 11;
  const y = (Math.floor(index / 6) * 100) / 7.5;
  return `<i style="--sky:${shade};--tile:${x}% ${y}%" aria-hidden="true"></i>`;
}
export function chart(desk: Desk) {
  const { formations, union } = desk.view;
  const own = union!;
  const ship = own.ship!;
  const planet = desk.planet || ship.planet;
  const system = skyWorld(planet)?.system;
  const worlds = SKY_WORLDS.filter((row) => row.system === system && destinations.includes(row.id));
  const extent = Math.max(...worlds.map((row) => row.orbit), 1);
  const radius = (orbit: number) => (orbit / extent) * 39;
  // Keep the chart's actual stellar radii. Spread only labels which would otherwise
  // obscure one another at the chosen reference epoch, in ten-degree increments.
  const occupied: { x: number; y: number }[] = [];
  function position(orbit: number, phase: number) {
    let candidate = { x: 50, y: 50 };
    for (let step = 0; step < 36; step++) {
      const angle = ((phase + Math.ceil(step / 2) * (step % 2 ? 10 : -10)) * Math.PI) / 180;
      candidate = { x: 50 + Math.cos(angle) * radius(orbit), y: 50 + Math.sin(angle) * radius(orbit) };
      if (occupied.every((other) => Math.abs(candidate.x - other.x) > 27 || Math.abs(candidate.y - other.y) > 24))
        break;
    }
    occupied.push(candidate);
    return candidate;
  }
  const ships = formations.filter((row) => row.planet === planet);
  return `<div class="uhPair"><section class="uhField">
 <small>Frigate chart · ${text(chartLabel(planet))}</small>
 <div class="uhGalaxy">
 <svg viewBox="0 0 100 100" aria-hidden="true">${worlds.map((world) => `<circle fill="none" stroke="#96b2c570" stroke-width=".23" cx="50" cy="50" r="${radius(world.orbit)}"/>`).join('')}</svg>
 ${worlds
   .map(({ id, orbit, phase }) => {
     const { x, y } = position(orbit, phase);
     return `<div style="left:${x}%;top:${y}%">${desk.button(`${globe(id)}<small>${placeName(id)}</small>`, () => (desk.planet = id), { selected: id === planet, label: 'Inspect ' + placeName(id) })}</div>`;
   })
   .join('')}</div>
 <small>Current orbit · ${text(chartLabel(ship.planet))}</small></section>
 <section>${heading('Plot course', reading(destinations.length) + ' worlds')}
 <div class="uhActions">${desk.search('a world or system')}${desk.button('Locate ship', () => {
   desk.planet = ship.planet;
   desk.query = '';
 })}</div>
 <div class="uhSystems" data-scroll="worlds">${
   destinations
     .filter((id) => chartLabel(id).toLowerCase().includes(desk.query.toLowerCase()))
     .map((id) =>
       desk.button(`${globe(id)}${placeName(id)}`, () => (desk.planet = id), {
         hint: chartLabel(id),
         selected: id === planet,
       }),
     )
     .join('') || '<p>No matches.</p>'
 }</div>
 ${heading(placeName(planet), placeName(PLANETS.get(planet)?.terrain ?? 'Sol Court'))}
 <div class="uhStats">${info('Home port', placeName(own.home), false)}${info('Rally', placeName(own.goal), false)}${info('Frigates', String(ships.length))}</div>
 ${
   desk.foreman
     ? `<div class="uhActions">${desk.action('Travel', { type: 'jump', planet }, 'Take the frigate and everyone aboard to ' + placeName(planet) + '?', ship.planet === planet, 'uhPrimary')}
 ${desk.action('Make home', { type: 'home', planet }, 'Set ' + placeName(planet) + ' as the home port?', own.home === planet)}
 ${desk.action('Call rally', { type: 'rally', planet }, 'Call Union members and allies to ' + placeName(planet) + ' for three days?')}</div>`
     : '<p>Ask your leader or an officer to set a course.</p>'
 }
 ${ships.map((row) => `<div class="uhRecord"><b>${text(row.name)} <em>[${text(row.tag)}]</em></b><small>${reading(row.aboard.length)} aboard</small></div>`).join('')}</section></div>`;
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
