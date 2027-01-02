import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PIECE } from '../ordnance/clock.ts';
import { landedPrompt } from './supportCue.ts';
import type { Ctx } from './frame.ts';
import { drawPrompt, promptParts, type PromptLook } from './prompt.ts';

const look: PromptLook = { center: 384, left: 233, right: 584, top: 365, touch: false };

/** What `prompt` writes, and the plate's left and right edge on the screen. */
function drawn(line: string, more: Partial<PromptLook> = {}) {
  const words: string[] = [];
  const fills: number[][] = [];
  let left = 0;
  let fit = 1;
  const ctx = {
    font: '',
    save() {},
    restore() {},
    rotate() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    fill() {},
    translate(x: number) {
      left ||= x;
    },
    scale(x: number) {
      fit = x;
    },
    measureText(word: string) {
      return { width: word.length * parseFloat(ctx.font) * 0.55 };
    },
    fillRect: (...box: number[]) => fills.push(box),
    fillText: (word: string) => words.push(word),
  };
  drawPrompt(ctx as unknown as Ctx, line, { ...look, ...more });
  const right = left + fit * Math.max(...fills.map(([x = 0, , w = 0]) => x + w));
  return { words, fills, left, right };
}

test('a line parts into its keys, what each does and a detail', () => {
  assert.deepEqual(promptParts('E   Swap for Rouge · SNIPER · Ruby 2.25×'), [
    { key: 'E', action: 'Swap for Rouge', detail: 'SNIPER · Ruby 2.25×' },
  ]);
  assert.deepEqual(
    promptParts('WASD   Move      Click   Capture mouse').map((step) => [step.key, step.action]),
    [
      ['WASD', 'Move'],
      ['CLICK', 'Capture mouse'],
    ],
  );
  assert.deepEqual(promptParts('Move close and face a weapon.'), [
    { key: '', action: 'Move close and face a weapon.', detail: '' },
  ]);
});

test('a prompt keeps to its room, however long its line, with keys or with fingers', () => {
  const long = 'Space   Jump / climb      Shift   Sprint      C   Crouch / slide      M   Open the wrist map';
  for (const touch of [false, true])
    for (const line of ['E   Reset breaker', long]) {
      const { left, right } = drawn(line, { touch });
      assert.ok(left >= look.left && right <= look.right + 1, `${left} to ${right}`);
    }
  const { left, right } = drawn('E   Reset breaker');
  assert.ok(Math.abs((left + right) / 2 - look.center) <= 1);
});

test('a pilot glyph follows the rescue name within the fitted prompt, ahead of the remaining words', () => {
  const line = 'You are down · Ash is coming';
  const human = drawn(line);
  const marked = drawn(line, { pilot: { part: 'detail', end: 3 } });
  assert.deepEqual(human.words, ['You are down', 'Ash is coming']);
  assert.deepEqual(marked.words, ['You are down', 'Ash', ' is coming']);
  assert.ok(marked.fills.length > human.fills.length);
  assert.ok(marked.right - marked.left > human.right - human.left);
  const touch = drawn('Tap   Inspect Commander of the Twilight Watch', {
    touch: true,
    right: 410,
    pilot: { part: 'action' },
  });
  assert.ok(touch.left >= look.left && touch.right <= 411);
});

test('the reading follows the words, and the rail fills by the progress', () => {
  const { words, fills } = drawn('Follow carrier · Copying', { reading: '45%', progress: 0.45 });
  assert.deepEqual(words, ['Follow carrier', 'Copying', '45%']);
  const [track, bar] = fills.slice(-2);
  assert.equal(bar![2], track![2]! * 0.45);
});

test('a linked pack names the swap on the field plate, even when the old pack is empty', () => {
  const drop = (slot: number, near = true) => ({ x: 2, z: 3, born: 0, slot, near });
  for (const key of ['E', 'A', 'Use']) {
    const touch = key === 'Use';
    const left = 233;
    const right = touch ? 511 : 584;
    const line = (slot: number, worn?: number) => {
      const heavy = worn === PIECE.pack ? { pack: 0 } : {};
      const run = { landed: [drop(PIECE.lobber, false), drop(slot)], heavy };
      const hint = landedPrompt(key, run, { boostPack: worn === PIECE.boost })!;
      const plate = drawn(hint, { left, right, touch });
      assert.ok(plate.left >= left && plate.right <= right + 1);
      assert.equal(plate.words[0], key.toUpperCase());
      return plate.words[1];
    };
    assert.equal(line(PIECE.boost), 'Take the Boost pack');
    assert.equal(line(PIECE.boost, PIECE.pack), 'Swap Ordnance Pack for Boost pack');
    assert.equal(line(PIECE.pack, PIECE.boost), 'Swap Boost pack for Ordnance Pack');
    assert.equal(line(PIECE.pack, PIECE.pack), 'Take the Ordnance Pack');
    assert.equal(line(PIECE.lobber, PIECE.boost), 'Take the Lobber');
  }
  assert.equal(landedPrompt('E', { landed: [drop(PIECE.boost, false)] }, {}), undefined);
});
