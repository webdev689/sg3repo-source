import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Commanders, CommanderSaid } from '../platform/accountMessages.ts';
import type { Choice } from '../platform/messages.ts';
import { design } from './commanderBanner.ts';
import { CommanderPanel, commanderScreen, placeOf } from './commanderScreen.ts';
import { DELETE_MS, Hold } from './hold.ts';

const KESTREL: CommanderSaid = { alias: 'Kestrel', look: {}, save: 'breach', cleared: false, level: 1, title: 0 };
const MENU: Commanders = {
  kind: 'commanders',
  online: true,
  username: 'Mariner',
  slots: [KESTREL, null, { ...KESTREL, alias: 'Orion', save: 'orbit', cleared: true }, null],
  chosen: 0,
  busy: null,
  refused: null,
  pad: false,
  touch: false,
};
const screen = (menu: Partial<Commanders> = {}, glyph = 0) => commanderScreen({ ...MENU, ...menu }, () => glyph, false);

test("the four slots show as banner glyphs in the pause menu's frame, the chosen one pressed", () => {
  const shown = screen({}, 7);
  assert.equal(shown.match(/class="cmSlot[" ]/g)?.length, 4);
  assert.equal(shown.match(/aria-pressed="true"/g)?.length, 1);
  assert.match(shown, /id="cmSlot0"[^>]*aria-pressed="true"/);
  assert.equal(shown.match(/class="pFabric"/g)?.length, 2, 'an empty slot flies no banner');
  assert.ok(shown.includes(design(7).css));
  assert.equal(shown.match(/Create commander/g)?.length, 2);
  assert.match(shown, /id="pause"/);
  assert.match(shown, /Slot 1 <b>\/<\/b> The passage/);
});

test("the chosen commander reads as the pause menu's profile does: title over name, then the same record", () => {
  assert.match(screen(), /<h4>.*Commander.*<\/h4><h2>Kestrel<\/h2>[\s\S]*Checkpoint<\/small><h3>The passage</);
  const home = screen({ chosen: 2 });
  assert.match(home, /Checkpoint<\/small><h3>Orbit</, "the checkpoint is the pause menu's word for it");
  const known = { ...KESTREL, save: 'orbit', cleared: true, level: 15, title: 9 };
  const worn = screen({ slots: [known, null, null, null] });
  assert.match(
    worn,
    /<h4>.*Signal Keeper.*<\/h4>[\s\S]*Level<\/small><h3>15</,
    'with the title they wear and their level',
  );
  assert.match(screen({ slots: [{ ...known, title: 0 }, null, null, null] }), /<h4>.*Commander.*<\/h4>/);
  assert.match(home, /Slot 3 <b>\/<\/b> Iron Vow/, 'the slot says the ship');
});

test('whose the slots are is said: the account, a guest, or this device', () => {
  const whose = (menu: Partial<Commanders>) => /class="cmWhose">([^<]*)</.exec(screen(menu))?.[1];
  assert.equal(whose({}), 'Mariner');
  assert.equal(whose({ username: null }), 'Guest');
  assert.equal(whose({ username: null, online: false }), 'This device');
});

test('an empty slot is created in, and offers no delete', () => {
  const empty = screen({ chosen: 1 });
  assert.match(empty, /id="cmPlay">Create</);
  assert.match(empty, /<h4>Slot 2<\/h4><h2>New commander</);
  assert.match(empty, /A fresh start begins the prologue\./);
  assert.doesNotMatch(empty, /cmDelete/);
  assert.match(screen(), /id="cmPlay">Play</);
});

test('while it waits nothing but the way back is taken; unread, it offers to try again and starts no one', () => {
  const waiting = screen({ busy: 'entering' });
  for (const id of ['cmPlay', 'cmDelete', 'cmSlot0']) assert.match(waiting, new RegExp(`id="${id}"[^>]* disabled`));
  assert.doesNotMatch(waiting, /id="cmBack"[^>]*disabled/);
  const down = screen({ slots: null, refused: 'No answer. Try again.' });
  assert.match(down, /id="cmRetry"/);
  assert.match(down, /No answer\. Try again\./);
  assert.doesNotMatch(down, /cmPlay|cmDelete|aria-pressed="true"/);
});

test('each button names the key the player plays by, and none for a finger', () => {
  assert.match(screen(), /Play<kbd>Enter<\/kbd>/);
  assert.match(screen({ pad: true }), /Hold to delete<\/span><kbd>X<\/kbd>[\s\S]*Play<kbd>A<\/kbd>/);
  assert.doesNotMatch(screen({ touch: true }), /<kbd>/);
});

test("a commander's place is their checkpoint, and the ship once Raum is behind them", () => {
  assert.equal(placeOf(KESTREL), 'The passage');
  assert.equal(placeOf({ ...KESTREL, save: 'orbit', cleared: true }), 'Iron Vow');
  const intro = { seed: 1, vessel: 'Long Vigil', livery: 0, commander: true };
  assert.equal(placeOf({ ...KESTREL, save: 'orbit', cleared: true, intro }), 'Long Vigil');
});

test('a commander the story has not met yet is not named', () => {
  const unmet = { ...KESTREL, intro: { seed: 1, vessel: '', livery: 0, commander: false } };
  const shown = screen({ slots: [unmet, null, null, null] });
  assert.doesNotMatch(shown, /Kestrel/);
  assert.match(shown, /<h2>Commander<\/h2>/);
});

test('Delete acts once, after two seconds held; let go sooner it does nothing', () => {
  const hold = new Hold();
  assert.deepEqual(hold.hold(true, 100), { share: 0, done: false });
  assert.deepEqual(hold.hold(true, 100 + DELETE_MS / 2), { share: 0.5, done: false });
  assert.deepEqual(hold.hold(false, 1200), { share: 0, done: false });
  assert.deepEqual(hold.hold(true, 1300), { share: 0, done: false }, 'the next hold starts over');
  assert.deepEqual(hold.hold(true, 1300 + DELETE_MS), { share: 0, done: true });
  assert.deepEqual(hold.hold(true, 9000), { share: 0, done: false }, 'held on, it does not act again');
});

/** The panel open on a stand-in element, which knows its buttons only by what was written into it. */
function open(menu: Partial<Commanders> = {}, preference: string | null = null) {
  const chosen: Choice[] = [];
  const buttons = new Map<string, Record<string, unknown>>();
  let html = '';
  let written = 0;
  /** What the status line was set to, each time it was. */
  const said: string[] = [];
  const element = {
    ownerDocument: { activeElement: null as { id: string } | null },
    hasAttribute: () => false,
    get innerHTML() {
      return html;
    },
    set innerHTML(markup: string) {
      html = markup;
      written++;
      buttons.clear();
    },
    querySelectorAll: () => [],
    querySelector(asked: string) {
      const id = asked.replace(/^#|:enabled$/g, '');
      const tag = new RegExp(`<[^>]* id="${id}"[^>]*>`).exec(html)?.[0];
      if (!tag || (asked.endsWith(':enabled') && tag.includes(' disabled'))) return null;
      if (!buttons.has(id))
        buttons.set(id, {
          focus: () => (element.ownerDocument.activeElement = { id }),
          style: { setProperty() {} },
          get textContent() {
            return said.at(-1) ?? '';
          },
          set textContent(text: string) {
            said.push(text);
          },
        });
      return buttons.get(id);
    },
  };
  const none = { getItem: () => preference, setItem() {}, removeItem() {}, key: () => null, length: 0 };
  const storage = () => none as unknown as Storage;
  const panel = new CommanderPanel(element as unknown as HTMLElement, { ...MENU, ...menu }, storage, false, (choice) =>
    chosen.push(choice),
  );
  const press = (id: string) => (element.querySelector(`#${id}`)?.['onclick'] as () => void)();
  const focused = () => element.ownerDocument.activeElement?.id;
  return { panel, chosen, press, html: () => html, focused, written: () => written, said };
}

test('Delete held to its end is answered on the screen at once, by a Mac keyboard too', () => {
  for (const key of ['Delete', 'Backspace']) {
    const { panel, chosen, html } = open();
    panel.key({ type: 'keydown', key } as KeyboardEvent);
    panel.frame(0, false, false);
    panel.frame(DELETE_MS, false, false);
    assert.deepEqual(chosen, [{ kind: 'commander', action: 'delete', slot: 0 }]);
    assert.match(html(), /Deleting…/);
    assert.equal(html().match(/id="cm(?:Play|Delete)"[^>]* disabled/g)?.length, 2, 'nothing is pressed meanwhile');
  }
});

test('the warning is said once for a whole hold, and taken back as Delete is let go', () => {
  const { panel, said } = open();
  panel.key({ type: 'keydown', key: 'Delete' } as KeyboardEvent);
  for (let now = 0; now < DELETE_MS; now += 16) panel.frame(now, false, false);
  assert.equal(said.length, 1);
  assert.match(said[0]!, /for good/);
  panel.key({ type: 'keyup', key: 'Delete' } as KeyboardEvent);
  for (const now of [DELETE_MS, DELETE_MS + 16]) panel.frame(now, false, false);
  assert.deepEqual(said.slice(1), ['']);
});

test("the game's answer to what the screen says already draws nothing again", () => {
  const { panel, html, written } = open();
  panel.key({ type: 'keydown', key: 'Delete' } as KeyboardEvent);
  panel.frame(0, false, false);
  panel.frame(DELETE_MS, false, false);
  assert.equal(written(), 2);
  panel.update({ ...MENU, busy: 'deleting' });
  assert.equal(written(), 2);
  panel.update({ ...MENU, slots: [null, null, null, null] });
  assert.equal(written(), 3);
  assert.match(html(), /New commander/);
});

test("Delete let go where the page cannot hear it, in another window or under a Mac's Command, deletes no one", () => {
  for (const leave of ['blur', 'Meta']) {
    const { panel, chosen } = open();
    panel.key({ type: 'keydown', key: 'Backspace' } as KeyboardEvent);
    panel.frame(0, false, false);
    if (leave === 'blur') panel.letGo();
    else panel.key({ type: 'keydown', key: 'Meta', metaKey: true } as KeyboardEvent);
    panel.frame(DELETE_MS, false, false);
    panel.frame(DELETE_MS * 2, false, false);
    assert.deepEqual(chosen, []);
  }
});

test('Create is answered on the screen at once', () => {
  const { chosen, press, html } = open({ chosen: 1 });
  press('cmPlay');
  assert.deepEqual(chosen.at(-1), { kind: 'commander', action: 'play', slot: 1 });
  assert.match(html(), /Entering the campaign…/);
});

test('while it waits no button has the focus, so a second press of Play cannot take the way back', () => {
  const { panel, press, focused } = open();
  assert.equal(focused(), 'cmSlot0');
  press('cmPlay');
  assert.equal(focused(), 'pause');
  panel.update({ ...MENU, busy: 'entering' });
  assert.equal(focused(), 'pause', "nor once the game's own answer paints it");
  panel.update({ ...MENU, slots: null, refused: 'No answer. Try again.' });
  assert.equal(focused(), 'cmRetry');
});

test('online slot art and Play accept the same verified grants before the first crew read', () => {
  const purchases = [[3], [], [8], []];
  for (const [preference, slot, founder, expected] of [
    ['3', 0, false, 3],
    ['3', 2, false, 0],
    ['8', 2, true, 8],
    ['16', 0, false, 0],
    ['16', 2, true, 16],
    ['15', 0, true, 0],
  ] as const) {
    const { press, chosen, html } = open({ purchases, chosen: slot, founder }, preference);
    assert.ok(
      html()
        .split('id="cmSlot' + slot + '"')[1]!
        .split('</button>')[0]!
        .includes(design(expected).css),
    );
    press('cmPlay');
    assert.deepEqual(chosen.at(-1), { kind: 'commander', action: 'play', slot, ...(expected && { glyph: expected }) });
  }
});
