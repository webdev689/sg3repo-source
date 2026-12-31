import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindingKeys, bindingRows, type BindingId } from '../platform/keyBindings.ts';
import { freshPrefs, readPrefs } from '../platform/fieldPreferences.ts';
import type { Prefs, ToGame } from '../platform/messages.ts';
import { DeskPage } from './deskPageForTests.ts';
import { bindingStop, cardPad } from './inspect.ts';
import { wireBindings } from './menuForms.ts';
import { pausedCard } from './menuPauseText.ts';
import { playingLabels } from './menuText.ts';
import { deployedAt } from './pausedForTests.ts';

function editor(prefs: Prefs = freshPrefs(false)) {
  const page = new DeskPage();
  const run = deployedAt('operation', { squad: true, canOrder: true });
  page.body.innerHTML = pausedCard(run, prefs);
  const section = page.find('#pauseView3');
  section.hidden = page.find('#stGroup-bindings').hidden = false;
  const saved: string[] = [],
    sent: ToGame[] = [];
  const menu = { prefs, keep: () => saved.push(JSON.stringify(menu.prefs)) };
  wireBindings(section as unknown as HTMLElement, run, menu, (message) => sent.push(message));
  const dialog = page.find('#bindCard');
  const pad = (button: number) => cardPad(dialog as unknown as HTMLDialogElement, (i) => button === i);
  const button = (id: BindingId) => page.find(`[data-bind="${id}"]`);
  const choose = (value: string) => {
    const select = page.find('#keyPreset');
    select.value = value;
    select.dispatchEvent(new Event('change'));
  };
  const press = (key: string, change: KeyboardEventInit = {}, type = 'keydown') => {
    const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { key, ...change });
    page.activeElement.dispatchEvent(event);
    return event;
  };
  const release = (key: string, code = '') => press(key, { code }, 'keyup');
  return { page, menu, pad, dialog, button, choose, press, release, saved, sent };
}

test('an edited key survives reload, updates the reference and restores focus on release', () => {
  const { page, dialog, button, press, release, saved, sent } = editor();
  assert.equal(page.querySelectorAll('[data-bind]').length, bindingRows.length);
  for (const { id } of bindingRows) assert.equal(button(id).querySelector('kbd')?.textContent, bindingKeys()[id]);
  let leaked = 0;
  for (const type of ['keydown', 'keyup']) page.addEventListener(type, () => leaked++);
  button('orbitals').click();
  assert.ok(dialog.open);
  for (const key of ['P', 'U', 'Y', 'Tab', 'Enter', '1']) {
    assert.ok(press(key).defaultPrevented);
    release(key);
    assert.ok(dialog.open);
  }
  assert.match(page.find('#bindPrompt').textContent, /number row/);
  assert.equal(press('F11').defaultPrevented, false);
  assert.equal(press('o', { ctrlKey: true }).defaultPrevented, false);
  release('o');
  press('o', { code: 'KeyO' });
  press('o', { code: 'KeyO', repeat: true });
  release('a', 'KeyA');
  assert.ok(dialog.open);
  assert.equal(saved.length, 0);
  release('O', 'KeyO');
  assert.equal(leaked, 0);
  assert.equal(dialog.open, false);
  assert.equal(page.activeElement, button('orbitals'));
  assert.equal(saved.length, 1);
  const restored = readPrefs(saved[0]!, false);
  assert.deepEqual(sent, [{ kind: 'prefs', prefs: restored }]);
  assert.equal(bindingKeys(restored).orbitals, 'O');
  assert.match(page.find('#hintordnanceMode').textContent, /Press O/);
  assert.match(page.find('#controlReference').textContent, /Tap O, then a number/);
  assert.match(playingLabels(restored).mission, /Tap O, then/);
  assert.equal(editor(restored).button('orbitals').querySelector('kbd')!.textContent, 'O');
});

test('an occupied key requires a confirmed swap, and cancel, repeat and a lost release make no edit', () => {
  const { page, dialog, menu, pad, button, press, release, saved } = editor();
  button('reload').click();
  press('m');
  release('m');
  assert.match(page.find('#bindPrompt').textContent, /M is assigned to Codex.*R to Codex/);
  assert.equal(saved.length, 0);
  press('Escape');
  assert.ok(!dialog.open);
  button('reload').click();
  press(' ');
  press(' ', { repeat: true });
  pad(0);
  assert.ok(dialog.open);
  assert.ok(release(' ').defaultPrevented);
  assert.ok(dialog.open);
  assert.equal(saved.length, 0);
  pad(1);
  assert.ok(!dialog.open);
  assert.equal(saved.length, 0);
  button('reload').click();
  press('l');
  press('Escape');
  release('l');
  assert.equal(saved.length, 0);
  button('reload').click();
  press('e', { repeat: true });
  press('e');
  release('e');
  assert.equal(page.activeElement.id, 'bindConfirm');
  pad(0);
  assert.ok(!dialog.open);
  assert.equal(saved.length, 1);
  const keys = bindingKeys(menu.prefs);
  assert.equal(keys.interact, 'R');
  assert.equal(keys.reload, 'E');
  assert.match(page.find('#controlReference').textContent, /Zoom mapR \/ Enter/);
  assert.match(playingLabels(menu.prefs).mission, /Hold R by a gate/);
});

test('preset changes preserve separate edits, and restore only clears one keyboard layout', () => {
  const { page, menu, dialog, button, choose, press, release } = editor();
  const reset = page.find('#restoreKeys');
  reset.click();
  assert.ok(!dialog.open);
  button('melee').click();
  press('l');
  release('l');
  choose('classic');
  assert.equal(button('melee').querySelector('kbd')!.textContent, 'B');
  button('melee').click();
  press('o');
  release('o');
  choose('standard');
  assert.equal(button('melee').querySelector('kbd')!.textContent, 'L');
  menu.prefs = { ...menu.prefs, volume: 0.42, ordnanceMode: 'hold' };
  reset.click();
  press('Escape');
  assert.equal(bindingKeys(menu.prefs).melee, 'L');
  reset.click();
  page.find('#bindConfirm').click();
  assert.equal(bindingKeys(menu.prefs).melee, 'V');
  assert.equal(reset.getAttribute('aria-disabled'), 'true');
  assert.deepEqual(menu.prefs.customKeys, { classic: { melee: 'O' } });
  assert.equal(menu.prefs.volume, 0.42);
  assert.equal(menu.prefs.ordnanceMode, 'hold');
});

test('arrows and the D-pad follow actual binding columns, including short rows and phone layouts', () => {
  const row = (offsetTop: number, offsetLeft: number) =>
    ({ offsetTop, offsetLeft, hasAttribute: () => true }) as unknown as HTMLElement;
  const rail = row(0, 0);
  const stops = [row(0, 1), row(0, 2), row(1, 1), row(1, 2), row(2, 1), row(3, 1), row(3, 2)];
  assert.equal(bindingStop(stops, 0, 'ArrowLeft', rail), rail);
  assert.equal(bindingStop(stops, 1, 'ArrowLeft', rail), stops[0]);
  assert.equal(bindingStop(stops, 1, 'ArrowDown'), stops[3]);
  assert.equal(bindingStop(stops, 3, 'ArrowDown'), stops[4]);
  assert.equal(bindingStop(stops, 4, 'ArrowUp'), stops[2]);
  assert.equal(bindingStop(stops, 4, 'ArrowRight'), stops[4]);
  assert.equal(bindingStop(stops, 4, 'ArrowDown'), stops[5]);
  const narrow = [row(0, 1), row(1, 1), row(2, 1)];
  assert.equal(bindingStop(narrow, 1, 'ArrowUp'), narrow[0]);
  assert.equal(bindingStop(narrow, 1, 'ArrowDown'), narrow[2]);
});
