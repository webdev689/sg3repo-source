import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { syncCrew } from '../../../shared/crew/commanderCrew.ts';
import { gearDesk } from '../../../shared/crew/gearDesk.ts';
import { marketKey } from '../../../shared/crew/market.ts';
import { marketDesk } from '../../../shared/crew/marketDesk.ts';
import { localCrew } from '../../../shared/crew/starfarer.ts';
import { ART } from '../platform/art.ts';
import type { EnvoyMenu } from '../platform/envoys.ts';
import { consoleBoard, consoleStage, gunName } from './consolePanel.ts';
import type { Catalog } from './fieldArmory.ts';
import { gradeInk } from './rarityFrame.ts';

const reference = process.env['STARGRIM_REFERENCE'];
const now = 20_000 * 86_400_000;
const data: EnvoyMenu = {
  ...{ index: 3, name: 'Night <Watch>', commander: 'Rook', lines: [], localCrew: true, steady: true },
  console: { bank: { credits: 400, alloy: 12, plate: [], medkit: [] } },
};

/** Rook's crew: the survivor, and a second weapon and a Frag bought. */
function vessel() {
  const kept = new Map<string, string>();
  const open = () => ({
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  });
  const survivor = { seed: 9, points: 14, kills: 3 };
  syncCrew(open, { alias: 'Rook', faction: 'Dorset', earned: 400, survivor }, now);
  for (const id of ['armory', 'black'] as const) {
    const { revision, items } = marketDesk(open, 'Rook', id, now);
    marketDesk(open, 'Rook', id, now, { revision, key: marketKey(items.find(({ owned }) => !owned)!.item) });
  }
  return { crew: localCrew(open, 'Rook'), board: gearDesk(open, 'Rook')! };
}

test('the console is the vessel’s own, named for it', () => {
  const stage = consoleStage(data);
  assert.match(stage, /Night &lt;Watch&gt;/);
  assert.match(stage, /id="envoyName">Crew console/);
  assert.doesNotMatch(stage, /evTalk|undefined/);
});

test('it shows the currencies, who is aboard, who carries what, and the stores', { skip: !reference }, () => {
  const book = JSON.parse(readFileSync(resolve(reference!, ART['mission/arms/catalog'][0]), 'utf8')) as Catalog;
  const { crew, board } = vessel();
  const [lead] = board.crew;
  const [issued, spare] = board.guns;
  const own = consoleBoard(data, crew, board, book, lead!.id, issued!.id);
  assert.match(own, /<b>285<\/b> Credits/, 'the crew’s balance, not the bank’s');
  assert.match(own, /<b>12<\/b> Alloy/);
  assert.match(own, /Berths <b>1 \/ 8<\/b>/);
  assert.match(own, /Equipped/);
  assert.match(own, /Frag grenade<\/b><strong>× 1/);
  assert.match(own, /Medpatch<\/b><strong>× 0/);
  assert.doesNotMatch(own, /cnEquip|undefined|NaN/);
  const framed = { ...issued!, weapon: { ...issued!.weapon!, tier: 4, rarity: 'Isotope' } };
  const unknown = { ...spare! };
  delete unknown.weapon;
  const rolls = consoleBoard(data, crew, { ...board, guns: [framed, unknown] }, book, lead!.id, issued!.id);
  const frames = rolls.match(/class="gunFrame" style="--grade:[^"]+/g);
  assert.deepEqual(
    new Set(frames),
    new Set([`class="gunFrame" style="--grade:${gradeInk[4]}`]),
    'its rarity’s colour, and none for a gun with no record',
  );
  assert.match(rolls, />Isotope<\/b> · Level 1/, 'and its name, for who cannot tell the colours apart');
  assert.match(gunName(board, book, issued!), /^Sentry · /);
  const other = consoleBoard(data, crew, board, book, lead!.id, spare!.id);
  assert.match(other, new RegExp(`id="cnEquip" class="evPrimary">Equip ${lead!.call}`));
  assert.match(other, / · Spare<\/small>/);
});

test('the stores add what missions brought home to what was bought, by grade', { skip: !reference }, () => {
  const book = JSON.parse(readFileSync(resolve(reference!, ART['mission/arms/catalog'][0]), 'utf8')) as Catalog;
  const { crew, board } = vessel();
  const bank = { credits: 400, alloy: 12, plate: [], medkit: [3, 2, 0, 1, 0] };
  const stocked = { ...board, stores: { frags: 1, patches: 2 } };
  const shown = consoleBoard({ ...data, console: { bank } }, crew, stocked, book, board.crew[0]!.id, '');
  assert.match(shown, /Medpatch<\/b><strong>× 5/);
  assert.match(shown, /Medpatch <small[^>]*>Uncommon<\/small><\/b><strong>× 2/);
  assert.match(shown, /Medpatch <small[^>]*>Rare<\/small><\/b><strong>× 1/, 'the three highest are one, as in a pack');
});

test(
  'with no Starfarers aboard the console still shows the currencies, the armory and the stores',
  { skip: !reference },
  () => {
    const book = JSON.parse(readFileSync(resolve(reference!, ART['mission/arms/catalog'][0]), 'utf8')) as Catalog;
    const { crew, board } = vessel();
    const shown = consoleBoard(data, crew, { ...board, crew: [] }, book, '', board.guns[0]!.id);
    assert.match(shown, /No Starfarers aboard\. Recruit them in Sol Court\./);
    assert.match(shown, /Berths <b>0 \/ 8.*[\s\S]*Frag grenade[\s\S]*Medpatch/);
    assert.doesNotMatch(shown, /undefined|NaN/);
  },
);
