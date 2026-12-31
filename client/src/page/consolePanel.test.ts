import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { syncCrew } from '../../../shared/crew/commanderCrew.ts';
import { gearDesk } from '../../../shared/crew/gearDesk.ts';
import { quarters } from '../../../shared/crew/quarters.ts';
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

/** Rook's crew: the survivor, and a second weapon and the Frag pouch bought. */
function vessel() {
  const kept = new Map<string, string>();
  const open = () => ({
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  });
  const survivor = { seed: 9, points: 14, kills: 3 };
  syncCrew(open, { alias: 'Rook', faction: 'Dorset', earned: 1500, survivor }, now);
  let left = 1500;
  for (const kind of ['weapon', 'throwable']) {
    const { revision, items } = marketDesk(open, 'Rook', 'Dorset', now);
    const offer = items.find(({ item }) => item.kind === kind)!;
    left -= offer.price;
    marketDesk(open, 'Rook', 'Dorset', now, { revision, key: marketKey(offer.item) });
  }
  return { left, crew: localCrew(open, 'Rook'), board: gearDesk(open, 'Rook')!, life: quarters(open, 'Rook')!, now };
}

test('the console is the vessel’s own, named for it', () => {
  const stage = consoleStage(data);
  assert.match(stage, /Night &lt;Watch&gt;/);
  assert.match(stage, /id="envoyName">Crew console/);
  assert.doesNotMatch(stage, /evTalk|undefined/);
});

test('it shows the currencies, who is aboard, who carries what, and what each is issued', { skip: !reference }, () => {
  const book = JSON.parse(readFileSync(resolve(reference!, ART['mission/arms/catalog'][0]), 'utf8')) as Catalog;
  const { board, ...rest } = vessel();
  const [lead] = board.crew;
  const issued = board.guns.find(({ carrier }) => carrier),
    spare = board.guns.find(({ carrier }) => !carrier);
  const own = consoleBoard(data, { ...rest, board, who: lead!.id, gun: issued!.id }, book);
  assert.ok(own.includes('<b>' + rest.left + '</b> Credits'), 'the crew’s balance, not the bank’s');
  const read = (loan: boolean) =>
    consoleBoard(
      { ...data, console: { ...data.console, reviewLoadout: true } },
      { ...rest, board: { ...board, crew: [{ ...lead!, loan }] }, who: lead!.id, gun: issued!.id },
      book,
    );
  assert.doesNotMatch(own, /First Watch/);
  assert.match(read(false), /First Watch.*armor, headgear, Utility and Throw.*extraction fails/s);
  assert.match(read(false), /lose worn gear and pack contents, even locked items/);
  assert.match(read(false), /Fit parts/);
  assert.match(read(true), /First Watch.*on loan/s);
  assert.doesNotMatch(read(true), /Check weapons|Fit parts/);
  assert.match(own, /<b>12<\/b> Alloy/);
  assert.match(own, /Berths <b>1 \/ 8<\/b>/);
  assert.match(own, /Equipped/);
  assert.match(own, />Loadout<[\s\S]*Frag grenade<\/b><strong>× 4/);
  assert.match(own, /Choose one utility</);
  assert.doesNotMatch(own, /data-throwable/, 'only Frags, so nothing to choose');
  const stocked = { ...board, supplies: { ...board.supplies, inferno: 2 } } as const;
  const choice = consoleBoard(data, { ...rest, board: stocked, who: lead!.id, gun: issued!.id }, book);
  assert.match(own, /Choose one utility<[\s\S]*Repair Tool[\s\S]*>Throwable<[\s\S]*Frag grenade/);
  assert.match(choice, /Choose one utility<[\s\S]*Choose one throwable</);
  assert.match(choice, /data-throwable="frag" aria-pressed="true"/);
  assert.match(
    choice,
    /data-throwable="inferno" aria-pressed="false"[\s\S]*Inferno grenade <small[^>]*>Rare<\/small><\/b><strong>× 4/,
  );
  assert.doesNotMatch(choice, /data-throwable="vortex"/, 'nobody has one');
  assert.match(own, /data-utility="medkit" aria-pressed="true"[\s\S]*data-utility="repairTool" aria-pressed="false"/);
  assert.match(own, /Medpatch <small[^>]*>Common<\/small><\/b><strong>× 3/);
  assert.doesNotMatch(own, /cnEquip|undefined|NaN/);
  const framed = { ...issued!, weapon: { ...issued!.weapon!, tier: 4, rarity: 'Isotope' } };
  const unknown = { ...spare! };
  delete unknown.weapon;
  const rolls = consoleBoard(
    data,
    { ...rest, board: { ...board, guns: [framed, unknown] }, who: lead!.id, gun: issued!.id },
    book,
  );
  const frames = rolls.match(/class="gunFrame" style="--grade:[^"]+/g);
  assert.deepEqual(
    new Set(frames),
    new Set([`class="gunFrame" style="--grade:${gradeInk[4]}`]),
    'its rarity’s colour, and none for a gun with no record',
  );
  assert.match(rolls, />Isotope<\/b> · Level 1/, 'and its name, for who cannot tell the colours apart');
  assert.equal(issued!.weapon?.nickname, 'Silver Wings');
  assert.equal(gunName(board, book, issued!), 'Sentry “Silver Wings” · High fire rate');
  assert.doesNotMatch(own, /Brought home/);
  const report = { id: 'm1', at: now, place: 'Relay', objective: 'Operation', primary: true, credits: 100 };
  const flown = { ...report, success: true, results: [], saved: [], found: { variant: 1, tier: 2 } };
  const life = { ...rest.life, report: flown };
  const home = consoleBoard(data, { ...rest, life, board, who: lead!.id, gun: issued!.id }, book);
  assert.match(home, new RegExp(`Brought home: <b style="color:${gradeInk[2]}">Rare</b> Sentry · Burst`));
  const other = consoleBoard(data, { ...rest, board, who: lead!.id, gun: spare!.id }, book);
  assert.match(other, new RegExp(`id="cnEquip" class="evPrimary">Equip ${lead!.call}`));
  assert.match(other, / · Spare<\/small>/);
  assert.match(other, /<small>(Low|Medium|High|Burst) · /, 'one word, so a tile has room for who carries it');
});

test('the roster keeps its storage and workshop controls ahead of each crew section', { skip: !reference }, () => {
  const book = JSON.parse(readFileSync(resolve(reference!, ART['mission/arms/catalog'][0]), 'utf8')) as Catalog;
  const { board, ...rest } = vessel();
  const [lead] = board.crew;
  const report = { id: 'm1', at: now, place: 'Relay', objective: 'Operation', primary: true, credits: 100 };
  const loot = [{ item: 'grip', tier: 1, count: 1 }] as const;
  const flown = { ...report, success: true, results: [], saved: [], loot, found: { variant: 1, tier: 2 } };
  const view = { ...rest, life: { ...rest.life, report: flown }, board, who: lead!.id, gun: board.guns[0]!.id };
  const html = consoleBoard(data, view, book);
  const order = [
    ...['>Starfarers<', 'data-who=', 'id="cgOpen"', 'id="cnWorkshop"', 'id="sfOpen"'],
    ...['data-room="Loadout"', 'data-room="Training"', 'data-room="Armory"', 'data-room="Records"'],
    ...['id="cnLoadout"', 'id="cnPack"', 'data-gear="primary"'],
    ...['data-gear="melee"', 'data-gear="armor"', 'data-gear="headgear"', 'data-utility="medkit"', 'id="cnTraining"'],
    ...['id="cnArmory"', 'data-gun=', 'id="sfGunOpen"', '>Mastery<'],
    ...['>Last mission<', 'Brought home', 'Recovered cargo'],
  ];
  const places = order.map((mark) => html.indexOf(mark));
  assert.ok(!places.includes(-1), order[places.indexOf(-1)]);
  assert.deepEqual(
    places,
    places.slice().sort((a, b) => a - b),
  );
  for (const once of ['cgOpen', 'cnWorkshop', 'sfOpen', 'data-gear="melee"'])
    assert.equal(html.split(once).length, 2, once);
});

test('it shows the commander’s level, and what the chosen weapon’s mastery asks', { skip: !reference }, () => {
  const book = JSON.parse(readFileSync(resolve(reference!, ART['mission/arms/catalog'][0]), 'utf8')) as Catalog;
  const { board, ...rest } = vessel();
  const [lead] = board.crew;
  const [issued] = board.guns;
  const shown = (level: number, earned: number, bank = data.console!.bank!) =>
    consoleBoard(
      { ...data, console: { bank } },
      {
        ...rest,
        board: { ...board, guns: [{ ...issued!, mastery: { level, xp: earned } }] },
        who: lead!.id,
        gun: issued!.id,
      },
      book,
    );
  const fresh = shown(0, 40);
  assert.match(fresh, /Commander XP<\/small><b>\d+ \/ \d+ XP<\/b><span>Level 3 \/ 100/);
  assert.match(fresh, /<b>40 \/ 1,000 XP<\/b>[\s\S]*Level 0 \/ 10<\/span><strong>960 XP to level 1</);
  assert.match(fresh, /10% more XP for each level/);
  assert.doesNotMatch(fresh, /cnMaster"/);
  const full = shown(2, 3010);
  assert.match(
    full,
    /3,010 \/ 3,000 XP[\s\S]*aria-valuenow="3000"[\s\S]*id="cnMaster" class="evPrimary"[^>]*>Raise mastery/,
  );
  assert.match(full, /<b>20% more XP<\/b>/);
  const last = shown(10, 0);
  assert.match(last, /<b>Mastered<\/b>[\s\S]*width:100%[\s\S]*Level 10 \/ 10/);
  for (const html of [fresh, full, last]) assert.doesNotMatch(html, /undefined|NaN|Infinity/);
});

test('the console names the grade of Medpatch the crew was bought', { skip: !reference }, () => {
  const book = JSON.parse(readFileSync(resolve(reference!, ART['mission/arms/catalog'][0]), 'utf8')) as Catalog;
  const { board, ...rest } = vessel();
  const better = { ...board, supplies: { pouch: false, patch: 2 } } as const;
  const shown = consoleBoard(data, { ...rest, board: better, who: board.crew[0]!.id, gun: '' }, book);
  assert.match(shown, /Medpatch <small[^>]*>Rare<\/small><\/b><strong>× 3[\s\S]*Frag grenade<\/b><strong>× 2/);
});

test(
  'with no Starfarers aboard the console still shows the currencies, the armory and what each is issued',
  { skip: !reference },
  () => {
    const book = JSON.parse(readFileSync(resolve(reference!, ART['mission/arms/catalog'][0]), 'utf8')) as Catalog;
    const { board, ...rest } = vessel();
    const shown = consoleBoard(data, { ...rest, board: { ...board, crew: [] }, who: '', gun: board.guns[0]!.id }, book);
    const guided = consoleBoard(
      { ...data, console: { ...data.console, reviewLoadout: true } },
      { ...rest, board: { ...board, crew: [] }, who: '', gun: board.guns[0]!.id },
      book,
    );
    assert.match(guided, /firing range without hiring/);
    assert.doesNotMatch(guided, /Fit parts|Check weapons/);
    assert.match(shown, /No Starfarers aboard\. Recruit them in Sol Court\./);
    assert.match(shown, /Berths <b>0 \/ 8.*[\s\S]*Medpatch[\s\S]*Frag grenade/);
    assert.doesNotMatch(shown, /undefined|NaN/);
  },
);
