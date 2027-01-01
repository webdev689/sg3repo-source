import assert from 'node:assert/strict';
import { test } from 'node:test';
import { style } from '../../../shared/crew/look.ts';
import type { CommanderDisplay } from '../../../shared/rooms/departures.ts';
import { socialView, soloRoster } from '../platform/social.ts';
import type { Choice } from '../platform/messages.ts';
import { SocialDesk } from './socialDesk.ts';
import { inspectionStyle } from './inspectionStyle.ts';
import { inspected, showcase } from './inspectionView.ts';
import { playerDetails } from './socialPanel.ts';

const commander: CommanderDisplay = {
  alias: 'Reyes',
  foundry: 'Crimson',
  look: style({ face: 1, headset: 2, outfit: 1 }),
  vessel: 'Silent Sun',
  modules: 23,
  livery: 18,
  union: {
    name: 'Ash Fleet',
    tag: 'FIRE',
    rank: 'Officer',
    sigil: { base: 1, mark: 0, tint: 3 },
    outfit: true,
    insignia: false,
  },
};
const service = { name: 'Sol', faction: 'Crimson Foundry', recordUnavailable: true as const, commander };
const pilot = { id: '@Sol', name: 'Reyes', tag: 'PAST', online: true, service };
const view = socialView({
  ...soloRoster('Kestrel', 'orbit', 'Raum'),
  account: 'named',
  game: [pilot, { ...pilot, id: '@Other' }],
});

test('Inspect uses the occupied slot, including a current Union change before the public name tag catches up', () => {
  const details = playerDetails(view, pilot.id, true, null, '', false, true);
  assert.match(details, /Reyes \[FIRE\]/);
  assert.match(details, /Ash Fleet.*Officer/);
  assert.match(details, /data-actor/);
  assert.match(details, /data-vessel/);
  assert.match(details, /Union Outfit/);
  assert.match(details, /Silent Sun/);
  assert.doesNotMatch(details, /PAST|undefined|0 missions|Flight jacket/);
  assert.equal(inspected(view, '@Other', true), undefined);
  assert.doesNotMatch(playerDetails(view, '@Other', true, null, '', false, true), /Silent Sun|Ash Fleet/);
  assert.doesNotMatch(playerDetails(view, pilot.id, true, null, ''), /soShowcase|Silent Sun/);
});

test('a cached record cannot open pictures for a blocked, absent or out-of-room account', () => {
  assert.equal(inspected(view, pilot.id, false), undefined);
  assert.equal(inspected({ ...view, friends: [{ ...pilot, blocked: true }] }, pilot.id, true), undefined);
  assert.equal(inspected({ ...view, game: [], friends: [pilot] }, pilot.id, true), undefined);
  assert.equal(inspected({ ...view, place: 'mission' }, pilot.id, true), undefined);
  assert.equal(inspected({ ...view, account: 'guest' }, pilot.id, true), undefined);
});

test('an independent commander wears the selected ordinary outfit and missing data never implies membership', () => {
  const independent = showcase({ ...commander, union: null });
  assert.match(independent, /Independent/);
  assert.match(independent, /Flight jacket/);
  assert.doesNotMatch(independent, /Union Outfit|uhBadge/);
  const unknown = showcase({ alias: 'Sol', foundry: null, modules: 0, livery: -1, vessel: '' });
  assert.match(unknown, /Unavailable/);
  assert.doesNotMatch(unknown, /data-vessel|data-actor|Independent|Iron Vow/);
});

test('the page closes transferred bitmaps even for cancelled, duplicate and out-of-order results', () => {
  const sent: Choice[] = [];
  const desk = new SocialDesk((request) => sent.push(request));
  const ids: number[] = [];
  const close: number[] = [];
  const record = ({ ask }: { ask: number }) => ids.push(ask);
  const cancel = desk.paint(commander, record);
  desk.paint({ ...commander, vessel: 'Twin' }, record);
  cancel();
  assert.deepEqual(
    sent.map((choice) => choice.kind),
    ['inspection', 'inspection'],
  );
  for (const ask of [2, 1, 2, 5]) {
    const vessel = { close: () => close.push(ask) } as unknown as ImageBitmap;
    desk.heard({ kind: 'inspection', ask, vessel });
  }
  assert.deepEqual(ids, [2]);
  assert.deepEqual(close, [2, 1, 2, 5]);
});

test('the Union plate has the kit edge, whose four colours a one-colour border would drop', () => {
  assert.match(inspectionStyle, /soAllegiance\{[^}]*border:1px solid;border-color:var\(--edge\)/);
});
