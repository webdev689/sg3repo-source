import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hangarOf } from '../../../shared/crew/hangar.ts';
import { issuedPieces, ordnance, ordnanceIcon, ordnanceKinds, pieceOf, rankOf } from './ordnance.ts';
import { RANK_ALLOY, unlockAlloy } from './ordnancePrices.ts';
import { painter } from './portrait/painter.ts';
import { LEVEL_ALLOY, levelsOf, modules, tiersOf, withLevel } from './vesselModules.ts';

const crate = (file: string) =>
  readFileSync(new URL(`../../../crates/mission/src/${file}`, import.meta.url), 'utf8').split('#[cfg(test)]')[0]!;
const [rules, tables] = [crate('refit.rs'), crate('ordnance/ranks.rs')];
const numbers = (name: string): number[] => {
  const list = new RegExp(`const ${name}: \\[\\w+; \\d+\\] = \\[([^\\]]+)\\]`).exec(rules + tables);
  assert.ok(list, name);
  return list[1]!.split(',').map(Number);
};

test('the large screen’s prices, waits and calls are the rules’ own', () => {
  assert.deepEqual([...LEVEL_ALLOY], numbers('LEVEL_ALLOY'));
  assert.deepEqual([...RANK_ALLOY], numbers('RANK_ALLOY'));
  const piece = (id: string) => ordnance.find((each) => each.id === id)!;
  assert.deepEqual(
    piece('supply').ranks.map(({ wait }) => wait),
    numbers('SUPPLY_WAIT'),
  );
});

test('module prices and power-based unlocks keep the first purchases accessible and all 63 upgrades intact', () => {
  assert.deepEqual(LEVEL_ALLOY, [20, 60, 150]);
  assert.deepEqual(RANK_ALLOY, [30, 50, 80]);
  const prices = new Map<number, string[]>();
  for (const piece of ordnance) {
    const { id, issued } = piece;
    const unlock = unlockAlloy(piece);
    assert.equal(unlock === 0, issued === 1, id);
    prices.set(unlock, [...(prices.get(unlock) ?? []), id]);
  }
  assert.deepEqual(prices.get(10), ['pack']);
  assert.deepEqual(prices.get(15), ['flamethrower', 'pantherSupply']);
  assert.deepEqual(prices.get(20), ['lobber', 'panther', 'strafe']);
  assert.deepEqual(prices.get(25), [
    'meerkatAuto',
    'meerkatCannon',
    'meerkatLauncher',
    'mastiff',
    'mastiffAuto',
    'mastiffCannon',
    'mastiffLauncher',
    'barrage',
  ]);
  assert.deepEqual(prices.get(30), ['beam', 'walking', 'railcannon']);
  const modulesTotal = modules.length * LEVEL_ALLOY.reduce((sum, price) => sum + price, 0);
  const ranksTotal = RANK_ALLOY.reduce((sum, price) => sum + price, 0);
  assert.equal(
    ordnance.reduce((sum, piece) => sum + unlockAlloy(piece) + ranksTotal, modulesTotal),
    4440,
  );
});

test('each rank of what a mission calls down is the rules’ own, and betters the one before it', () => {
  const [waits, spares, refills] = [numbers('WEAPON_WAIT'), numbers('SPARES'), numbers('REFILLS')];
  const [ticks, stamina] = [numbers('BOOST_TICKS'), numbers('BOOST_STAMINA')];
  const [hull, stock] = [numbers('HULL'), numbers('STOCK')];
  const arms = crate('vehicle/arms.rs');
  const [salvos, spread] = [numbers('SALVOS'), numbers('SPREAD')];
  const [rail, reach] = [numbers('RAIL_WAIT'), numbers('RAIL_REACH')];
  const more = (...parts: (string | false)[]) => ({ more: parts.filter(Boolean).join(', ') });
  const tougher = (i: number) => hull[i]! > 1 && `${(hull[i]! - 1) * 100}% more hull`;
  const armed = (i: number, table = 'MEERKAT_WAIT') => {
    const gains = more(tougher(i), stock[i]! > 1 && `${(stock[i]! - 1) * 100}% more ammo`);
    return { wait: numbers(table)[i], calls: 3, ...(gains.more && gains) };
  };
  const walker = (arm: string) => {
    const stockpile = new RegExp(`Self::${arm} => (\\d+),`).exec(arms);
    assert.ok(stockpile, arm);
    return (i: number) => ({
      wait: numbers('MASTIFF_WAIT')[i],
      calls: 3,
      ...more(tougher(i), `${Number(stockpile[1]) * stock[i]!} rounds`),
    });
  };
  const weapon = (i: number) => ({ wait: waits[i], ...more(`${spares[i]} spares`) });
  const shells = (i: number, table = 'BARRAGE_WAIT') => ({
    wait: numbers(table)[i],
    ...more(`${3 * salvos[i]!} shells`, spread[i]! < 1 && `${Math.round(100 - 100 * spread[i]!)}% closer together`),
  });
  const passes = (runs: string, rearm: string, wait: (i: number) => number) => (i: number) => {
    const many = numbers(runs)[i]!;
    return { passes: many, ...(many > 1 && { wait: wait(i) }), rearm: numbers(rearm)[i] };
  };
  const says: Readonly<Record<string, (i: number) => object>> = {
    ...{ gatling: weapon, flamethrower: weapon, lobber: weapon },
    pack: (i) => ({ wait: numbers('PACK_WAIT')[i], ...more(`${refills[i]} refills`) }),
    boost: (i) => ({
      wait: numbers('PACK_WAIT')[i],
      ...more(`charges in ${ticks[i]! / 60} s`, `${stamina[i]} stamina a boost`),
    }),
    ...{
      panther: (i: number) => armed(i, 'PANTHER_WAIT'),
      meerkatAuto: armed,
      meerkatCannon: armed,
      meerkatLauncher: armed,
    },
    mastiff: walker('Machine'),
    mastiffAuto: walker('Repeater'),
    mastiffCannon: walker('Siege'),
    mastiffLauncher: walker('Salvo'),
    pantherSupply: (i) => ({
      wait: numbers('RACK_WAIT')[i],
      calls: 3,
      ...more(tougher(i), `${8 * stock[i]!} supplies`),
    }),
    artillery: passes('BOMBS', 'BOMB_REARM', () => 15),
    strafe: passes('RUNS', 'RUN_REARM', (i) => numbers('RUN_WAIT')[i]!),
    beam: (i) => ({ wait: numbers('BEAM_WAIT')[i], calls: numbers('BEAMS')[i] }),
    ...{ barrage: shells, walking: (i: number) => shells(i, 'WALKING_WAIT') },
    railcannon: (i) => ({ wait: rail[i], ...more(`finds a target ${reach[i]} m out`) }),
  };
  for (const { id, ranks } of ordnance.filter(({ id }) => id !== 'supply')) {
    assert.deepEqual(
      ranks,
      [0, 1, 2, 3].map((i) => says[id]!(i)),
      id,
    );
    assert.equal(new Set(ranks.map((rank) => JSON.stringify(rank))).size, 4, `${id} gains something at every rank`);
  }
});

test('the screen lists what the rules sell and nothing else, each under its own module', () => {
  const all = [...rules.matchAll(/Ordnance \{ id: "(\w+)", module: (\d), issued: (\d), top: (\d), unlock: (\d+) \}/g)];
  assert.deepEqual(
    all.map(([, id]) => id),
    all.map((_row, index) => pieceOf(index + 1)!.id),
  );
  // The intro's own strike has a number, and no vessel has it.
  const sold = all.filter(([, , , , top]) => top !== '0');
  assert.deepEqual([all.length - sold.length, ordnance.some(({ id }) => id === 'strike')], [1, false]);
  for (const [, id, module, issued, top, unlock] of sold) {
    const piece = ordnance.find((each) => each.id === id)!;
    const kind = ordnanceKinds.find((each) => each.id === piece.kind)!;
    assert.deepEqual(
      [kind.module, piece.issued, piece.ranks.length, unlockAlloy(piece)],
      [module, issued, top, unlock].map(Number),
      id,
    );
  }
  assert.deepEqual(new Set(ordnance.map(({ id }) => id)), new Set(sold.map(([, id]) => id)));
  const issued = sold.filter(([, , , given]) => given === '1');
  assert.deepEqual(new Set(issuedPieces), new Set(issued.map(([, id]) => id)));
});

test('a file’s levels are read two bits each, and a rank never past what there is', () => {
  const fitted = withLevel(withLevel(0, 2, 3), 0, 1);
  assert.equal(fitted, 0b110001);
  assert.deepEqual(levelsOf(fitted), [1, 0, 3]);
  assert.deepEqual(tiersOf(withLevel(fitted, 0, 2)), { bays: 2, drives: 0, bridge: 3 });
  assert.deepEqual(levelsOf(undefined), [0, 0, 0]);
  const bombs = ordnance.find(({ id }) => id === 'artillery')!;
  assert.deepEqual([rankOf(bombs), rankOf(bombs, { artillery: 3 }), rankOf(bombs, { artillery: 9 })], [1, 3, 4]);
});

test('every vehicle on the list has its own place in the hangar, and nothing else has one', () => {
  const parked = ordnance.filter(({ id }) => hangarOf({ [id]: 1 }));
  assert.deepEqual(
    parked,
    ordnance.filter(({ kind }) => kind === 'vehicles'),
  );
  assert.equal(new Set(parked.map(({ id }) => hangarOf({ [id]: 1 }))).size, parked.length);
});

test('each vehicle has a distinct icon that fits both the vessel and the call menu', () => {
  const seen = new Set<string>();
  for (const { id, tint } of ordnance.filter(({ kind }) => kind === 'vehicles')) {
    const pixels = Array<string>(16 * 14).fill('.');
    const rect = (x: number, y: number, w: number, h: number, ink: string) => {
      assert.ok(x >= 0 && x + w <= 16 && y >= 0 && y + h <= 14, id);
      for (let row = y; row < y + h; row++) pixels.fill(ink, row * 16 + x, row * 16 + x + w);
    };
    ordnanceIcon(painter({ rect, icon: () => undefined }, { glyphs: {} }), id, 0, 0, tint);
    assert.ok(pixels.includes(tint), id);
    const picture = pixels.join('');
    assert.ok(!seen.has(picture), id);
    seen.add(picture);
  }
});
