import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WORDS } from '../platform/words.ts';
import { NEWS_MS, Notice, PROMOTION_MS, type PromotionCard } from './notice.ts';

/** Just enough of a document for the notice: the one element it makes, its attributes, and what the page holds. */
function pageForNotice() {
  const attributes = new Map<string, string>();
  const line = {
    textContent: '',
    style: {} as Record<string, string>,
    setAttribute: (name: string, value: string) => attributes.set(name, value),
  };
  const held: unknown[] = [];
  const page = { createElement: () => line, body: { append: (element: unknown) => held.push(element) } };
  return { page: page as unknown as Document, line, attributes, held };
}

test('the status region stands in the page from the start, empty, so a screen reader knows it before it speaks', () => {
  const { page, line, attributes, held } = pageForNotice();
  new Notice(page);
  assert.deepEqual(held, [line]);
  assert.equal(attributes.get('role'), 'status');
  assert.equal(line.textContent, '');
});

test('a line shown replaces any before it, and is taken away only by its own name', () => {
  const { page, line } = pageForNotice();
  const notice = new Notice(page);
  notice.show('lost');
  notice.show('faulted');
  assert.equal(line.textContent, WORDS.faulted);
  notice.clear('lost');
  assert.equal(line.textContent, WORDS.faulted, 'a line shown after it stays');
  notice.clear('faulted');
  assert.equal(line.textContent, '');
});

test('news is shown a while, never over a line that says what stops the game', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const { page, line } = pageForNotice();
  const notice = new Notice(page);
  notice.news('Rey wants to be friends');
  assert.equal(line.textContent, 'Rey wants to be friends');
  context.mock.timers.tick(60_000);
  assert.equal(line.textContent, '');
  notice.news('Rey wants to be friends');
  notice.news('');
  assert.equal(line.textContent, '', 'taken away as the menu opens');
  notice.news('Rey wants to be friends');
  notice.show('rejoining');
  assert.deepEqual([line.style.top, line.style.maxWidth], ['', ''], 'the line stands at the foot, not in the card');
  context.mock.timers.tick(60_000);
  notice.news('Sol wants to be friends');
  assert.equal(line.textContent, WORDS.rejoining);
  notice.clear('rejoining');
  assert.equal(line.textContent, 'Rey wants to be friends', 'what the line cut short is told once it is gone');
  context.mock.timers.tick(NEWS_MS);
  assert.equal(line.textContent, 'Sol wants to be friends', 'then what came under it');
});

test('news that comes while other news is up waits its turn, and none is left once the menu tells it', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const { page, line } = pageForNotice();
  const notice = new Notice(page);
  notice.news('Rey wants to be friends');
  notice.news('Aboard Ben’s vessel, Night Heron.');
  assert.equal(line.textContent, 'Rey wants to be friends');
  context.mock.timers.tick(NEWS_MS);
  assert.equal(line.textContent, 'Aboard Ben’s vessel, Night Heron.');
  notice.news('Sol wants to be friends');
  notice.news('');
  context.mock.timers.tick(60_000);
  assert.equal(line.textContent, '');
});

function card(name: string, serial?: string, ready = false): PromotionCard {
  return {
    ...(serial && { serial }),
    ready,
    paint(line) {
      line.textContent = name;
    },
  };
}

test('promotions survive a blocking line and a Social clear, without hiding ordinary news', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const { page, line } = pageForNotice();
  const notice = new Notice(page);
  notice.promote([card('commander'), card('soldier'), card('weapon')]);
  notice.news('Friend joined');
  notice.news('');
  assert.equal(line.textContent, 'commander');
  context.mock.timers.tick(PROMOTION_MS);
  assert.equal(line.textContent, 'soldier');
  notice.show('rejoining');
  context.mock.timers.tick(PROMOTION_MS * 5);
  assert.equal(line.textContent, WORDS.rejoining);
  notice.clear('rejoining');
  assert.equal(line.textContent, 'soldier');
  notice.news('Aboard');
  context.mock.timers.tick(PROMOTION_MS);
  assert.equal(line.textContent, 'weapon');
  context.mock.timers.tick(PROMOTION_MS);
  assert.equal(line.textContent, 'Aboard');
  context.mock.timers.tick(NEWS_MS);
  assert.equal(line.textContent, '');
});

test('a Workshop purchase retires only the superseded prompts, and changing slots clears promotion cards', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const { page, line } = pageForNotice();
  const notice = new Notice(page);
  notice.promote([card('ready A', 'g1', true), card('ready B', 'g2', true)]);
  notice.promote([card('A upgraded', 'g1')]);
  assert.equal(line.textContent, 'ready B');
  context.mock.timers.tick(PROMOTION_MS);
  assert.equal(line.textContent, 'A upgraded');
  notice.news('Crew invitation');
  notice.promote([]);
  assert.equal(line.textContent, 'Crew invitation');
});

test('an upgrade shows over an ordinary update and returns it to the queue', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const { page, line } = pageForNotice();
  const notice = new Notice(page);
  notice.news('Aboard');
  notice.promote([card('Horizon level 10', 'g1')]);
  assert.equal(line.textContent, 'Horizon level 10');
  context.mock.timers.tick(PROMOTION_MS);
  assert.equal(line.textContent, 'Aboard');
});
