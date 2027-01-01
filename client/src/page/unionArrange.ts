import { fittings, stock, validPlacement } from '../../../shared/union/catalog.ts';
import type { Prop } from '../../../shared/union/types.ts';
import type { UnionDraft } from '../platform/union.ts';
import { text, reading, type Desk } from './unionDesk.ts';
import { art } from './unionArt.ts';

export function adjust(desk: Desk, across: number, along: number) {
  const step = (n: number, plus: number, max: number) => Math.min(max, Math.max(-max, n + plus || n + plus * 2));
  desk.x = step(desk.x, across, 6);
  desk.z = step(desk.z, along, 4);
}
export function draftAt(desk: Desk): UnionDraft | undefined {
  if (!desk.arranging || desk.tab !== 'Build' || !desk.aboard || !desk.view.union?.ship) return;
  const { placing: kind, moving: id, x, z, turn } = desk;
  return { kind, id, x, z, turn };
}
export function arrange(desk: Desk, draft: UnionDraft, close: () => void) {
  const { kind, id, x, z, turn } = draft,
    house = desk.view.union!,
    ship = house.ship!;
  const origin = ship.props.find((piece) => piece.id === id);
  const here = ship.props.find((piece) => piece.x === x && piece.z === z);
  const valid = validPlacement(ship, x, z, turn, id);
  const held = house.stock[kind] ?? 0,
    personal = desk.view.me.owned[kind] ?? 0;
  const named = (prop: Prop) => stock(desk.view.day).find((offer) => offer.item === prop)!.name;
  const nudge = (label: string, glyph: string, across: number, along: number) =>
    desk.button(glyph, () => adjust(desk, across, along), { label });
  const status = !valid
    ? 'Occupied by ' + named(here!.kind)
    : origin
      ? 'Move fitting'
      : held
        ? 'Ready to place'
        : personal
          ? 'Donate to place'
          : 'Available at the Unionmaster';
  const controls =
    here && here.id !== id
      ? desk.button(
          'Select ' + here.kind,
          () => {
            desk.moving = here.id;
            desk.placing = here.kind;
            desk.turn = here.turn;
          },
          { css: 'uhPrimary' },
        )
      : origin
        ? desk.action(
            'Move',
            { type: 'move', id, x, z, turn },
            undefined,
            !valid || (origin.x === x && origin.z === z && origin.turn === turn),
            'uhPrimary',
          )
        : held
          ? desk.action('Place', { type: 'place', kind, x, z, turn }, undefined, !valid, 'uhPrimary')
          : personal
            ? desk.action(
                'Donate ' + kind,
                { type: 'donate', kind },
                'Give one ' + kind + ' to the Union permanently?',
                false,
                'uhPrimary',
              )
            : desk.counter
              ? desk.button(
                  'Shop',
                  () => {
                    desk.slot = kind;
                    desk.select('Market');
                  },
                  { css: 'uhPrimary' },
                )
              : '';
  return `<div class="uhArrange">
 <div class="uhTray"><div><small>${status} · ${reading(x + ', ' + z + ' · ' + turn * 90 + '°')}</small><b class="uhItem">${named(kind)}</b></div>${desk.button('Floor plan', () => (desk.arranging = false))}${desk.button('Done', close, { css: 'uhPrimary' })}</div>
 <div class="uhPad">${nudge('Toward window', '↑', 0, -1)}${nudge('Move left', '←', -1, 0)}${nudge('Move right', '→', 1, 0)}${nudge('Toward airlock', '↓', 0, 1)}</div>
 <div class="uhTools">${controls}${desk.button('Rotate', () => (desk.turn = (turn + 1) % 4))}${origin ? desk.action('Store', { type: 'store', id }) : ''}${desk.action('Undo', { type: 'undo' })}</div>
 <div class="uhTray uhRack" data-scroll="props">${fittings
   .map((prop) =>
     desk.button(
       art(prop, house.sigil) + '<span>' + prop + ' × ' + reading(house.stock[prop] ?? 0) + '</span>',
       () => {
         desk.moving = 0;
         desk.placing = prop;
         desk.turn = 0;
       },
       { label: 'Preview ' + prop + ' · ' + (house.stock[prop] ?? 0) + ' in stores', selected: prop === kind && !id },
     ),
   )
   .join('')}</div>
 <output class="${desk.failed ? 'uhAlert' : ''}">${desk.failed ? text(desk.notice) : desk.busy ? 'Saving…' : text(desk.notice)}</output></div>`;
}
export const arrangeStyle = `
#stage:has(#unionHall[data-fitting]) #panel{visibility:hidden}
#unionHall[data-fitting]::backdrop{background:transparent}
#unionHall[data-fitting] .uhContent{background:transparent;clip-path:none}
#unionHall[data-fitting]{width:100vw;height:100dvh}
#unionHall .uhArrange{position:absolute;inset:2.5%;pointer-events:none}
#unionHall .uhArrange :is(button,.uhTray){pointer-events:auto}
#unionHall .uhTray,#unionHall .uhTools,#unionHall .uhPad{display:flex;align-items:center;gap:.44em;position:absolute;max-width:100%}
#unionHall .uhTray,#unionHall .uhArrange output:not(:empty){background:#06111de8;padding:.58em .8em;border-left:2px solid var(--gold);color:var(--ice)}
#unionHall .uhTray:first-child{left:0;top:0}
#unionHall .uhTray:first-child div{padding-right:1em}
#unionHall .uhTray:first-child button{flex:none;width:auto;white-space:nowrap}
#unionHall .uhTools button{width:auto}
#unionHall .uhPad{bottom:6.6em;left:0;display:grid;grid-template-columns:repeat(3,3.3em)}
#unionHall .uhPad button{padding:0;font-size:1.22em;min-height:max(38px,2.32em)}
#unionHall .uhPad button:first-child{grid-column:2}
#unionHall .uhPad button:nth-child(2){grid-column:1}
#unionHall .uhPad button:nth-child(3){grid-column:3}
#unionHall .uhPad button:last-child{grid-column:2}
#unionHall .uhTools{bottom:6.6em;right:0;flex-direction:column-reverse;align-items:stretch}
#unionHall .uhRack{bottom:0;left:50%;transform:translateX(-50%);overflow:auto;width:max-content;touch-action:pan-x}
#unionHall .uhRack button{flex:none;flex-direction:column;min-width:6.4em;padding:.35em;gap:.1em}
#unionHall .uhRack svg{width:2.6em;height:2.6em}
#unionHall .uhRack button>span{font-size:.83em;text-transform:capitalize}
#unionHall .uhArrange output{position:absolute;right:0;top:0;max-width:35vw;overflow-wrap:anywhere}
@media(max-width:760px),(max-height:410px){#unionHall .uhArrange output{top:4.55em;left:0;right:auto;max-width:27vw}#unionHall .uhTray:first-child{width:100%}#unionHall .uhTray:first-child div{flex:1}#unionHall .uhTray:first-child button{padding:.45em}}
@media(max-height:370px){#unionHall .uhArrange output{font-size:.88em;top:5.25em;max-width:35vw;padding:.3em .45em}
#unionHall .uhArrange output:not(:empty){padding:.3em .45em}
#unionHall .uhPad,#unionHall .uhTools{bottom:6em}
#unionHall .uhTools{display:grid;grid-template-columns:repeat(2,auto)}
#unionHall .uhTools button{padding-inline:.55em}
#unionHall .uhPad button{min-height:34px}}
`;
