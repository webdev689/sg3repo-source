import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WORDS } from '../platform/words.ts';
import { Notice } from './notice.ts';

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
});
