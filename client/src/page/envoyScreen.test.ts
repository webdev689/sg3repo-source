// A desk of Sol Court's, run on a stand-in page: the keys it takes while it is open, and what it does with an order
// that is answered late or refused.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { addCargo } from '../../../shared/crew/cargo.ts';
import { now } from '../../../shared/crew/crewForTests.ts';
import { marketDay } from '../../../shared/crew/marketLimits.ts';
import { newRoster, pledge } from '../../../shared/crew/recruitRoster.ts';
import type { EnvoyMenu } from '../platform/envoys.ts';
import type { Choice } from '../platform/messages.ts';
import type { CrewBook } from './crewBook.ts';
import { type DeskPage, openDesk, openPage, settled } from './deskPageForTests.ts';
import { envoyScreen } from './envoyScreen.ts';

let page: DeskPage;
beforeEach(() => {
  globalThis.fetch = () => Promise.reject(Error('no art'));
  page = openPage();
});

const desk: EnvoyMenu = {
  index: 0,
  name: 'Kade',
  commander: 'Rook',
  lines: ['We need a medic.'],
  localCrew: false,
  steady: true,
};

/** The book of a commander with no crew yet. */
const blank: CrewBook = {
  open: () => ({ getItem: () => null, setItem: () => assert.fail('a desk writes no crew itself') }),
  ask: () => Promise.resolve(),
  watch: () => () => undefined,
  now: () => 0,
  titles: () => null,
};

/** A key pressed with the focus on no control, as a click on empty space leaves it; whether the game heard it too. */
function press(key: string): boolean {
  page.focused = undefined;
  return !page.press(key).cancelBubble;
}

test('retired or unknown counters cannot open a desk or take the game’s controls', () => {
  const screen = envoyScreen(
    () => assert.fail('no action'),
    () => assert.fail('no menu'),
    () => assert.fail('no access to the crew'),
  );
  for (const id of ['armory', 'constructor', 'black', 'tailor', 'convenience']) {
    screen.show({ ...desk, market: { id } } as EnvoyMenu);
    assert.equal(page.body.children.length, 0);
    assert.equal(press('Escape'), true);
  }
});

test("a desk's keys work with the focus on no control, as after a click on empty space, until it is left", () => {
  const chosen: Choice[] = [];
  const screen = envoyScreen(
    (choice) => chosen.push(choice),
    () => undefined,
    () => blank,
  );
  screen.show(desk);
  for (const [key, reached] of [
    ['Tab', '#evTalk'],
    ['ArrowDown', '#evTalk'],
    ['ArrowUp', '#evExit'],
  ] as const) {
    assert.equal(press(key), false, `the game does not hear ${key}`);
    assert.ok(page.activeElement.matches(reached), key);
  }
  const lifted = Object.assign(new Event('keyup', { bubbles: true }), { key: 'w', code: 'KeyW' });
  page.activeElement.dispatchEvent(lifted);
  assert.equal(lifted.cancelBubble, false, 'the game hears a key let go');
  assert.equal(press('Escape'), false);
  assert.deepEqual(chosen, [{ kind: 'envoy', action: 'leave' }]);
  screen.show(null);
  assert.equal(press('Escape'), true, 'the game has its keys back');
  assert.equal(chosen.length, 1);
});

test('a desk opened before the accounts said the crew waits for it, then shows it, and says why where it cannot', async () => {
  let crew: CrewBook['open'] = () => assert.fail('not said yet');
  let answer = { done: () => undefined as void, failed: (_why: Error) => undefined as void };
  const updates = new Set<() => void>();
  const book: CrewBook = {
    open: () => crew(),
    ask: () => new Promise((done, failed) => (answer = { done, failed })),
    watch: (update) => {
      updates.add(update);
      return () => updates.delete(update);
    },
    // By the crew's own clock the day has an hour and a half left, whatever this device says.
    now: () => 22.5 * 3_600_000,
    titles: () => null,
  };
  const screen = envoyScreen(
    () => undefined,
    () => undefined,
    () => book,
  );
  screen.show(desk);
  assert.match(page.find('#evBoard').textContent, /Checking the crew records/);
  answer.failed(Error('down'));
  await settled();
  assert.ok(page.find('#evRetry'));
  crew = blank.open;
  for (const update of updates) update();
  assert.equal(page.querySelectorAll('.evTile').length, 6);
  assert.equal(page.find('time').textContent, '01:30:00');
  screen.show(null);
  assert.equal(updates.size, 0, 'a desk left no longer follows the crew');
});

const down = 'The accounts did not answer. Try again.';

for (const [whose, opener] of [
  ['the recruit’s', '#sfOpen'],
  ['the returning member’s', '#evMember'],
] as const)
  test(`a hire answered late leaves ${whose} ID open and the recruit in view, and is said there`, async () => {
    const { page, crew, press, late } = await openDesk({}, (roster) => (roster.credits = 5000));
    await press('#evHire');
    const answer = late();
    await press('[data-pay=credits]');
    await press('#evPin');
    assert.equal(page.find('#evNotice').textContent, 'Waiting for the previous order.');
    await press('[data-candidate="2"]');
    const inView = () => page.find('.evTile[aria-pressed=true]').textContent.trim();
    const seen = inView();
    await press(opener);
    await answer();
    assert.equal(crew.crew().soldiers.length, 3);
    const card = page.find('#sfCard');
    assert.ok(card.open);
    assert.match(card.textContent, / joined your crew\.$/);
    page.press('Escape');
    await settled();
    assert.equal(inView(), seen);
    assert.match(page.find('.evManifest').textContent, /3 \/ /, 'the board is drawn anew once the ID closes');
    assert.ok(page.activeElement.matches(opener));
  });

test('a refused hire says why on the ID opened meanwhile, and on the board once it closes', async () => {
  const { page, press, late } = await openDesk({}, (roster) => (roster.credits = 5000));
  await press('#evHire');
  const answer = late();
  await press('[data-pay=credits]');
  await press('#sfOpen');
  await answer(down);
  const [card, notice] = [page.find('#sfCard'), page.find('#evNotice')];
  assert.ok(card.open && card.contains(notice), 'behind the ID nothing is read');
  assert.equal(notice.textContent, down);
  page.press('Escape');
  await settled();
  assert.ok(notice.isConnected && !card.contains(notice));
  assert.equal(notice.textContent, down);
});

test('a question about the crew as it was closes as the crew changes elsewhere', async () => {
  const { page, press, elsewhere } = await openDesk({}, (roster) => (roster.credits = 5000));
  await press('#evHire');
  assert.ok(page.find('.evConfirm').open);
  await elsewhere((roster) => (roster.credits -= 100));
  assert.equal(page.querySelectorAll('.evConfirm').length, 0);
  assert.equal(page.find('#evNotice').textContent, 'Crew records updated.');
});

test('a catalogue that does not load is asked for again, though a card was open as its first weapons came', async () => {
  globalThis.fetch = () => Promise.resolve(new Response('no catalogue'));
  const { page, press, elsewhere } = await openDesk({ market: { id: 'Jovian' } }, (roster) => {
    // The new commander has no equipped armor from the previous crew.
    delete roster.goods;
    delete roster.itemSerial;
    Object.assign(roster, newRoster(roster.commander));
  });
  await press('#sfOpen');
  await elsewhere((roster) => Object.assign(roster, pledge(roster, 'Jovian', Math.floor(now / 86_400_000), now)));
  await settled();
  assert.equal(page.querySelectorAll('dialog[open]').length, 0);
  assert.ok(page.activeElement.matches('#evRetry'));
});

test('First Watch leads to actual stock, teaches each tab and never orders for the player', async () => {
  for (const reviewTrade of [true, false]) {
    const { page, press, choices, orders } = await openDesk({ index: 0, reviewTrade });
    const views = () => choices.filter((choice) => choice.kind === 'envoy' && choice.action === 'browse');
    assert.equal(views().length, 0);
    if (reviewTrade) assert.ok(page.activeElement.matches('#evTrade'));
    await press('#evTrade');
    assert.equal(page.find('[data-tab][aria-pressed=true]').dataset['tab'], 'trade');
    assert.equal(!!page.querySelector('.fxWatch'), reviewTrade);
    assert.equal(views().length, Number(reviewTrade));
    if (reviewTrade) {
      assert.match(page.find('.fxWatch').textContent, /sell/);
      assert.doesNotMatch(page.find('.fxFocus').textContent, /Unlock at faction level/);
      await press('[data-tab="requests"]');
      assert.match(page.find('.fxWatch').textContent, /Deliver/);
      await press('[data-tab="rewards"]');
      assert.match(page.find('.fxWatch').textContent, /Badge of Honor/);
      await press('[data-tab="trade"]');
      assert.equal(views().length, 1);
    }
    assert.equal(orders.length, 0);
  }
});

test('a purchase answered late leaves the card opened meanwhile and the item in view', async () => {
  const { page, press, late, orders, choices } = await openDesk({ market: { id: 'Crimson' } }, (roster) => {
    roster.credits = 5000;
  });
  await press('[data-group="3"]');
  await press('#mkBuy');
  const answer = late();
  await press('[data-pay]');
  await press('[data-item="14"]');
  await press('[data-item="14"]');
  const card = page.find('dialog[open]');
  const receipts = () => choices.filter((row) => row.kind === 'envoy' && row.action === 'stock' && row.prepared);
  assert.equal(receipts().length, 0);
  await answer();
  assert.equal(receipts().length, 1);
  assert.equal(orders.length, 1);
  assert.ok(card.open);
  assert.match(card.textContent, /Your crew now goes down with [^.]+ each\.$/);
  card.close();
  await settled();
  assert.ok(page.find('[data-item="14"]').matches('[aria-pressed=true]'));
  assert.match(page.find('.evFunds').textContent, /4,700/, 'the purse is what the purchase left');
});

test('a full sale returns to vendor stock instead of selecting an unrelated vessel bid', async () => {
  const { page, press } = await openDesk({ market: { id: 'Crimson' } }, (roster) => {
    addCargo(roster, 'wire', 0, 3);
    addCargo(roster, 'relic', 0, 2);
  });
  const inView = () => page.find('.mkLine h3').textContent;
  await press('.cgSlot[data-kind=wire]');
  assert.equal(inView(), 'Wiring spool');
  await press('#mkBuy');
  await press('[data-pay]');
  assert.ok(page.find('[data-item="0"]').matches('[aria-pressed=true]'));
  assert.equal(page.querySelector('.cgSlot[aria-pressed=true]'), null);
  await press('.cgSlot[data-kind=relic]');
  assert.equal(inView(), 'Sealed reliquary');
  await press('#mkBuy');
  await press('[data-pay]');
  assert.ok(page.find('[data-item="0"]').matches('[aria-pressed=true]'));
});

test('a refused sale never starts the packing bench', async () => {
  const { press, late, choices } = await openDesk({ market: { id: 'Crimson' } }, (roster) => {
    roster.credits = 5000;
  });
  await press('[data-group="3"]');
  await press('#mkBuy');
  const answer = late();
  await press('[data-pay]');
  await answer('Sold out');
  assert.equal(
    choices.some((row) => row.kind === 'envoy' && row.action === 'stock' && row.prepared),
    false,
  );
});

test('leaving during a purchase sends its confirmed handoff before dismissal, with an escape if stalled', async () => {
  for (const stalled of [false, true]) {
    const { page, press, late, choices } = await openDesk({ market: { id: 'Crimson' } }, (roster) => {
      roster.credits = 5000;
    });
    await press('[data-group="3"]');
    await press('#mkBuy');
    const answer = late();
    await press('[data-pay]');
    choices.length = 0;
    page.press('Escape');
    assert.equal(choices.length, 0);
    assert.match(page.find('#evNotice').textContent, /Press back again/);
    if (stalled) page.press('Escape');
    else await answer();
    assert.deepEqual(
      choices.map((row) => row.kind === 'envoy' && row.action),
      stalled ? ['leave'] : ['stock', 'leave'],
    );
  }
});

test('the desk forwards a same-day clock correction and rolls back across UTC midnight', async () => {
  const choices: Choice[] = [];
  let utc = marketDay + 123;
  const screen = envoyScreen(
    (choice) => choices.push(choice),
    () => undefined,
    () => ({ ...blank, now: () => utc }),
  );
  screen.show({ ...desk, market: { id: 'Jovian' } });
  utc += 3600000;
  await settled();
  const latest = choices.at(-1)!;
  assert.ok(latest.kind === 'envoy' && latest.action === 'stock' && !latest.prepared);
  assert.ok(Math.abs(Date.now() + latest.ahead - utc) < 10000);
  const dayOne = page.find('.mkLine h3').textContent;
  utc = marketDay - 1500;
  page.dispatchEvent(new Event('visibilitychange'));
  assert.notEqual(page.find('.mkLine h3').textContent, dayOne);
  assert.equal(page.find('time').textContent, '00:00:02');
  screen.show(null);
});
