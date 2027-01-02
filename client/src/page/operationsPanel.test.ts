import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { OperationsMenu } from '../platform/operations.ts';
import { ordnance } from '../platform/ordnance.ts';
import { unlockAlloy } from '../platform/ordnancePrices.ts';
import { withLevel } from '../platform/vesselModules.ts';
import {
  heading,
  moduleDetail,
  moduleList,
  moduleOffer,
  operationsAdvice,
  operationsFrame,
  requiredModule,
  ordnanceDetail,
  ordnancePicture,
  rankBenefits,
  ordnanceList,
  ordnanceOffer,
  vesselDetail,
  workedBy,
} from './operationsPanel.ts';

const MENU: OperationsMenu = {
  ...{ kind: 'operations', planet: 'Raum', name: 'Night Watch', livery: 13, interior: 9, modules: 0, ordnance: {} },
  brought: ['gatling', 'supply', 'artillery', 'boost'],
  ...{ bank: { credits: 1240, alloy: 30 }, touch: false, pad: false },
  ...{ commander: 'Rook', online: false, settled: true },
};
const piece = (id: string) => ordnance.find((each) => each.id === id)!;
const PICKED = { module: 1, level: 1, ordnance: 'supply' };

test('a level is offered in its order, and says what it still needs', () => {
  assert.deepEqual(moduleOffer(MENU, 1, 1), { price: 20, ready: true, word: 'Hold to upgrade', said: '' });
  assert.deepEqual(moduleOffer(MENU, 1, 2), {
    ...{ price: 60, ready: false, word: 'Needs Drives I', said: 'Fit Drives I first.' },
  });
  const fitted = { ...MENU, modules: withLevel(0, 1, 1) };
  assert.equal(moduleOffer(fitted, 1, 1).word, 'Fitted');
  assert.deepEqual(moduleOffer(fitted, 1, 2), {
    ...{ price: 60, ready: false, word: 'Not enough Alloy', said: 'You need 30 more Alloy from missions.' },
  });
});

test('a rank is offered once its own module opens it, and nothing is sold that is not there', () => {
  assert.equal(ordnanceOffer(MENU, piece('supply')).word, 'Needs Drives I');
  const drives = { ...MENU, modules: withLevel(0, 1, 1) };
  assert.deepEqual(ordnanceOffer(drives, piece('supply')), {
    ...{ price: 30, ready: true, word: 'Hold to upgrade', said: '' },
  });
  assert.equal(ordnanceOffer(drives, piece('artillery')).said, 'Fit Bridge I in Modules first.');
  assert.equal(ordnanceOffer({ ...drives, ordnance: { supply: 2 } }, piece('supply')).word, 'Needs Drives II');
  const all = { ...MENU, modules: 63, bank: { ...MENU.bank, alloy: 99 } };
  const best = { ...all, ordnance: { gatling: 4 } };
  assert.deepEqual(ordnanceOffer(best, piece('gatling')), {
    price: null,
    ready: false,
    word: 'Highest rank',
    said: '',
  });
  assert.deepEqual(ordnanceOffer(MENU, piece('pack')), { price: 10, ready: true, word: 'Hold to unlock', said: '' });
});

test('every unissued piece quotes its own price in the list, purchase button and shortfall', () => {
  const list = ordnanceList(MENU, PICKED);
  for (const item of ordnance.filter(({ issued }) => !issued)) {
    const { id } = item;
    const unlock = unlockAlloy(item);
    const row = new RegExp(`<button[^>]*id="op-${id}".*?</button>`).exec(list)![0];
    assert.ok(row.includes(`<small>${unlock} Alloy</small>`), id);
    const exact = { ...MENU, bank: { ...MENU.bank, alloy: unlock } };
    const short = { ...MENU, bank: { ...MENU.bank, alloy: unlock - 1 } };
    assert.deepEqual(ordnanceOffer(exact, item), { price: unlock, ready: true, word: 'Hold to unlock', said: '' });
    assert.ok(ordnanceDetail(exact, item).includes(`${unlock} Alloy</b>`), id);
    assert.deepEqual(ordnanceOffer(short, item), {
      price: unlock,
      ready: false,
      word: 'Not enough Alloy',
      said: 'You need 1 more Alloy from missions.',
    });
  }
});

test('each list marks what is had, what is next and what is shut, by more than its colour', () => {
  const list = moduleList({ ...MENU, modules: withLevel(0, 1, 1) }, PICKED);
  const row = (id: string) => new RegExp(`<button[^>]*id="op-${id}".*?</button>`).exec(list)![0];
  assert.match(row('drives-1'), /data-mark="done" aria-pressed="true".*Fitted/);
  assert.match(row('drives-2'), /data-mark="open" aria-pressed="false".*60 Alloy/);
  assert.match(row('drives-3'), /data-mark="locked".*150 Alloy.*Locked/);
  assert.match(list, /1 \/ 3/);
  const pieces = ordnanceList({ ...MENU, ordnance: { artillery: 3 } }, PICKED);
  assert.match(pieces, /id="op-artillery"[^>]*data-mark="done".*?Brought, 3/);
  assert.match(pieces, /id="op-panther"[^>]*data-mark="open".*?20 Alloy/);
  assert.equal(pieces.match(/class="opRow"/g)?.length, ordnance.length);
});

test('what a module opens and what a rank gives are said beside the price and the button that is held', () => {
  const drives = moduleDetail(MENU, PICKED);
  assert.match(drives, /Rank 2 of your supply drops\. Buy each rank in Ordnance\./);
  assert.match(
    drives,
    /20 Alloy.*<button type="button" id="opBuy"[^>]*><i><\/i><kbd><span>Enter<\/span><span>A<\/span><\/kbd><span>Hold to upgrade/,
  );
  assert.match(moduleDetail(MENU, { ...PICKED, module: 0 }), /Rank 2 of your [^.]+\. Buy each rank in Ordnance\./);
  assert.match(moduleDetail(MENU, { ...PICKED, level: 2 }), /id="opBuy"[^>]*aria-disabled="true"/);
  const bombs = ordnanceDetail({ ...MENU, modules: 63, ordnance: { artillery: 2 } }, piece('artillery'));
  assert.match(bombs, /data-rank="has" aria-current="true"><b>2<\/b><span>2 min 15 s rearm<\/span>/);
  assert.match(bombs, /<h4>Rank 3<\/h4><p><b>2 passes, 15 s apart, 2 min 15 s rearm.*data-has="true".*Has Bridge II/);
  const lobber = ordnanceDetail(MENU, piece('lobber'));
  assert.match(lobber, /<b>1<\/b><span>6 min wait, 2 spares</);
  const mastiff = ordnanceDetail({ ...MENU, ordnance: { mastiff: 2 } }, piece('mastiff'));
  assert.match(mastiff, /<b>1<\/b><span>6 min wait, 3 calls, 240 rounds</);
  assert.match(mastiff, /<b>3<\/b><span>360 rounds</);
  assert.match(mastiff, /<h4>Rank 3<\/h4><p><b>6 min wait, 3 calls, 25% more hull, 360 rounds</);
  const gatling = ordnanceDetail({ ...MENU, ordnance: { gatling: 4 } }, piece('gatling'));
  assert.match(gatling, /data-rank="has" aria-current="true"><b>4<\/b><span>4 spares</);
  assert.match(gatling, /You have every rank/);
  // Each rank in the list says what it adds, and the next one's box all that it gives.
  const strafe = ordnanceDetail({ ...MENU, ordnance: { strafe: 3 } }, piece('strafe'));
  const added = [...strafe.matchAll(/<b>\d<\/b><span>([^<]+)</g)].map(([, words]) => words);
  assert.deepEqual(added, ['3 passes, 15 s apart, 2 min 30 s rearm', '2 min 15 s rearm', '4 passes', '12 s apart']);
  assert.match(strafe, /<h4>Rank 4<\/h4><p><b>4 passes, 12 s apart, 2 min 15 s rearm</);
  assert.doesNotMatch(gatling, /id="opBuy"/);
});

test('the frame and its head carry the vessel’s name and planet as text, and the whole of the commander’s money', () => {
  const menu = { ...MENU, name: 'A <b>', planet: 'Ember <1>' };
  const head = heading(menu, { credits: 1240, alloy: 8, shards: 0 });
  assert.match(head, /A &lt;b&gt;.*Ember &lt;1&gt; orbit.*1,240.*Credits.*8.*Alloy.*0.*Shards/);
  assert.match(head, /id="opLeave"><kbd><span>Esc<\/span><span>B<\/span><\/kbd>Leave/);
  const tried = { name: 'A', livery: 13, interior: 9 };
  assert.match(
    vesselDetail(menu, { ...tried, name: 'C <i>' }, true),
    /C &lt;i&gt;.*Cobalt paint, Bands pattern\. Gunmetal inside, Ribbed texture\..*Not saved/,
  );
  assert.match(vesselDetail(menu, { ...tried, name: 'A' }, false), /id="opSave" aria-disabled="true"/);
  const frame = operationsFrame({ ...menu, pad: true }, true);
  assert.match(frame, /data-by="pad".*\n.*<span>LB<\/span>.*Vessel.*Ordnance.*Modules.*<span>RB<\/span>/);
  assert.deepEqual([workedBy(MENU), workedBy({ ...MENU, touch: true, pad: true })], ['keys', 'touch']);
  assert.match(frame, /data-reduced-motion/);
});

test('an owned strike can be put in any of the four places, and one that is not says to unlock it', () => {
  const own = { ...MENU, ordnance: { beam: 1 }, brought: ['gatling', 'beam', 'artillery', 'boost'] };
  const beam = ordnanceDetail(own, piece('beam'));
  assert.equal(beam.match(/class="opBring"/g)?.length, 4);
  assert.match(beam, /id="opBring1" data-place="1" aria-pressed="true" aria-label="Place 2, Tactical Beam">/);
  assert.match(beam, /aria-label="Place 1, [^"]*\. Put Tactical Beam here"/);
  assert.match(beam, /3 calls/);
  const locked = ordnanceDetail(own, piece('railcannon'));
  assert.equal(locked.match(/class="opBring"[^>]*aria-disabled="true"/g)?.length, 4);
  assert.match(locked, /Unlock it to bring it/);
});

test('the other pack can only replace the current pack in Operations, and the current one can move', () => {
  const menu = { ...MENU, ordnance: { pack: 1 } };
  for (const [current, other] of [
    ['boost', 'pack'],
    ['pack', 'boost'],
  ] as const) {
    const rack = { ...menu, brought: ['supply', current, 'artillery', 'gatling'] };
    const replace = ordnanceDetail(rack, piece(other));
    assert.equal(replace.match(/class="opBring"[^>]*aria-disabled="true"/g)?.length, 3);
    assert.match(replace, /Swap packs in slot 2/);
    assert.match(replace, /data-place="1" aria-pressed="false" aria-label="Place 2, [^"]+\. Put [^"]+ here"/);
    for (const id of [current, 'gatling']) {
      assert.doesNotMatch(ordnanceDetail(rack, piece(id)), /class="opBring"[^>]*aria-disabled/);
    }
  }
});

test('each Mastiff can be unlocked and assigned independently in Operations', () => {
  const brought = ['mastiff', 'mastiffAuto', 'mastiffCannon', 'mastiffLauncher'];
  const ranks = Object.fromEntries(brought.map((id, index) => [id, index + 1]));
  const menu = { ...MENU, ordnance: ranks, brought };
  const list = ordnanceList(menu, PICKED);
  for (const [index, id] of brought.entries()) {
    const choice = piece(id);
    assert.equal(ordnanceOffer(MENU, choice).word, 'Hold to unlock');
    assert.ok(list.includes(`data-ordnance="${id}"`));
    const detail = ordnanceDetail(menu, choice);
    assert.ok(detail.includes(`<h2>${choice.name}</h2>`));
    assert.ok(detail.includes(`aria-pressed="true" aria-label="Place ${index + 1}, ${choice.name}"`));
    assert.equal(detail.match(/data-rank="has"/g)?.length, index + 1);
  }
});

test('all rank descriptions include the full benefits even where a row only lists changes', () => {
  for (const piece of ordnance) {
    const detail = ordnanceDetail(MENU, piece);
    assert.equal(piece.ranks.length, 4);
    piece.ranks.forEach((rank, i) => {
      const benefit = rankBenefits(rank);
      assert.ok(benefit.length, piece.id);
      assert.ok(detail.includes(`title="Rank ${i + 1} · ${benefit}"`), piece.id);
    });
  }
});
test('paused or missing supply footage retains the actual field crate, and heavy guns keep their authored art', () => {
  assert.match(ordnancePicture(piece('supply')), /data-icon="supply"/);
  for (const id of ['gatling', 'lobber', 'flamethrower']) assert.match(ordnancePicture(piece(id)), /class="pGun"/);
});

const advice = (menu: OperationsMenu, id: string, prefs?: Parameters<typeof operationsAdvice>[3]) =>
  operationsAdvice(menu, ordnanceOffer(menu, piece(id)), piece(id), prefs);

test('a shortfall points to the real mining and transfer actions, including when a prerequisite hides the shortfall', () => {
  const poor = { ...MENU, bank: { credits: 3000, alloy: 0 } };
  const actions = { customKeys: { standard: { interact: 'G', grenade: 'E', codex: 'L' } } };
  for (const card of [
    operationsAdvice(poor, moduleOffer(poor, 1, 1), null, actions),
    advice(poor, 'supply', actions),
    advice(poor, 'panther', actions),
  ]) {
    assert.match(card, /Offline missions pay no rewards/);
    assert.match(card, /data-hand="keys">Codex \(L\)<.*data-hand="pad">Codex \(View\)<.*data-hand="touch">Codex</);
    assert.match(card, /data-hand="keys">G<.*data-hand="pad">A<.*data-hand="touch">Use</);
    assert.match(
      card,
      /silver hexagons.*Codex.*silver-veined rocks.*grid opens.*select Alloy.*To pack.*Take what fits.*Shared when anyone extracts/,
    );
    assert.doesNotMatch(card, /First Watch|Keep holding|Inspect/);
  }
  const online = advice({ ...poor, online: true }, 'gatling');
  assert.doesNotMatch(online, /Offline/);
  assert.match(online, /online mission.*To pack/);
  assert.match(ordnanceDetail(poor, piece('gatling')), /Fit Bays I in Modules first/);
  assert.doesNotMatch(operationsAdvice(MENU, moduleOffer(MENU, 1, 1), null), /opLesson/);
  assert.doesNotMatch(advice(MENU, 'panther'), /opLesson/);
  assert.doesNotMatch(advice({ ...poor, ordnance: { gatling: 4 } }, 'gatling'), /opLesson/);
});

test('First Watch follows the chosen weapon, slot, input, pack restriction and next module', () => {
  const menu = { ...MENU, reviewOrdnance: true, ordnance: { pack: 1, panther: 1 } };
  const card = advice(menu, 'supply', {
    ordnanceMode: 'hold',
    customKeys: { standard: { orbitals: 'O' } },
  });
  assert.match(
    card,
    /First Watch.*Slot 2 equipped.*Hold O for Orbitals.*Hold 2 to aim.*D-pad ↑.*Tap Orbitals.*Release to throw/,
  );
  assert.match(card, /To pack/);
  for (const [position, id] of menu.brought.entries()) {
    const hint = advice(menu, id);
    assert.ok(hint.includes('Hold D-pad ↑ for Orbitals. Hold ' + 'ABXY'[position] + ' to aim.'));
    assert.ok(hint.includes('Hold ' + (position + 1) + ' to aim.'));
  }
  assert.match(advice(menu, 'pack'), /First Watch.*Swap packs in slot 4/);
  assert.match(advice(menu, 'panther'), /First Watch.*Choose a numbered slot/);
  assert.match(advice(menu, 'beam'), /First Watch.*Unlock rank 1.*Modules open higher ranks/);
  for (const [module, id] of ['boost', 'supply', 'artillery'].entries()) {
    const item = piece(id);
    assert.deepEqual(requiredModule(menu, item), { module, level: 1 });
    assert.equal(requiredModule({ ...menu, modules: withLevel(0, module, 1) }, item), undefined);
    assert.deepEqual(requiredModule({ ...menu, modules: withLevel(0, module, 1), ordnance: { [id]: 2 } }, item), {
      module,
      level: 2,
    });
  }
  assert.equal(requiredModule(menu, piece('beam')), undefined);
  assert.equal(requiredModule({ ...menu, ordnance: { artillery: 4 } }, piece('artillery')), undefined);
});
