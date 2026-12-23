import assert from 'node:assert/strict';
import { test } from 'node:test';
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

test('the reading follows the words, and the rail fills by the progress', () => {
  const { words, fills } = drawn('Follow carrier · Copying', { reading: '45%', progress: 0.45 });
  assert.deepEqual(words, ['Follow carrier', 'Copying', '45%']);
  const [track, bar] = fills.slice(-2);
  assert.equal(bar![2], track![2]! * 0.45);
});

test('on a card of its own a prompt draws no second plate', () => {
  const [plated, bare] = [drawn('Walk forward'), drawn('Walk forward', { bare: true })];
  assert.deepEqual(bare.words, plated.words);
  assert.ok(plated.fills.length > 0);
  assert.equal(bare.fills.length, 0);
});
