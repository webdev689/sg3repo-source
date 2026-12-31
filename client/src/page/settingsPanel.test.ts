import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshPrefs, playingLabels } from './menuText.ts';
import { readPrefs } from '../platform/fieldPreferences.ts';
import { pausedCard } from './menuPauseText.ts';
import { deployedAt, pausedAt } from './pausedForTests.ts';
import { design, fabric, collection, bannerChoice, bannerStyle } from './commanderBanner.ts';
import { DeskPage } from './deskPageForTests.ts';
import { refreshReturn, wireBindings } from './menuForms.ts';
import { artAt } from '../platform/art.ts';
import { settingsPanel, settingSlider, settingToggle, fill, reading } from './settingsPanel.ts';

test('the controls list chat only where online players can open it', () => {
  const controls = (online: boolean, touch = false) =>
    pausedCard(pausedAt('orbit', { context: 'vessel', ...(online ? { online: true } : {}), touch }), freshPrefs(false));
  assert.match(controls(true), /Text chat<\/th><td>Y or \/<\/td><td>View \+ Start/);
  assert.match(controls(true, true), /Text chat<\/th><td>Chat</);
  assert.doesNotMatch(controls(false), /Text chat/);
});

test('All 16 existing glyph IDs use individual undistorted scenes and emblems', () => {
  const pairs = new Set<string>();
  for (let id = 0; id < 16; id++) {
    const choice = design(id);
    const cell = choice.css.split('--tint:')[0]!;
    pairs.add(cell);
    assert.ok(fabric(id).includes(choice.css));
    const picker = collection({ selected: id, earned: [id] });
    assert.ok(picker.includes(fabric(id)));
    assert.ok(picker.includes('data-glyph="' + id + '" style="' + choice.css + '" aria-pressed="true"'));
  }
  assert.equal(pairs.size, 16);
  assert.equal(new Set([...pairs].map((cell) => cell.split('--scene-x:')[0])).size, 16);
  assert.equal(new Set([...pairs].map((cell) => cell.split('--scene-x:')[1])).size, 16);
  assert.match(bannerStyle, /image-rendering:pixelated/);
  const shared = '#pause .pFabric b,#pause .ccGlyphs button i{aspect-ratio:1;background:url(';
  assert.ok(bannerStyle.includes(shared + artAt('pause/glyphs') + ') var(--mark-x) var(--mark-y)/1600% 1000%'));
  assert.ok(!bannerStyle.includes(artAt('pause/seals')));
  assert.equal(bannerChoice({ selected: 15 }), 0);
  assert.match(bannerStyle, /\.pFabric i\{[^}]*aspect-ratio:4\}/);
  // The full bar belongs to the fabric. The center keeps its proportions and the sky fills both wings.
  assert.match(bannerStyle, /\.pFabric\{position:absolute;inset:0/);
  assert.match(bannerStyle, /\.pHerald \.pFabric i\{[^}]*right:50%;transform:translateX\(25%\)/);
  assert.match(bannerStyle, /\.pHerald \.pFabric>span:before\{left:0\}/);
  assert.match(bannerStyle, /\.pHerald \.pFabric>span:after\{right:0;transform:scaleX\(-1\)\}/);
  for (const id of Array.from({ length: 16 }, (_item, id) => id)) {
    const cell = design(id).css;
    assert.ok(cell.includes(`--wing-x:${((id % 4) * 200) / 7}%`));
    assert.ok(cell.includes(`--scene-y:${(Math.floor(id / 4) * 100) / 3}%`));
  }
});

test('Settings shows one group at a time, pairs hints with native inputs, and keeps exact units', () => {
  const slider = settingSlider('effects', 'Effects', 'Weapons & tools', 0.67, 0, 1, 0.01, '%');
  const toggle = settingToggle('hit', 'Hit markers', 'Reticle feedback', true);
  const panel = settingsPanel(
    [
      { id: 'audio', title: 'Audio', summary: 'Mix', body: slider },
      { id: 'gameplay', title: 'Gameplay', summary: 'Feedback', body: toggle },
    ],
    '<button>Reset settings</button>',
    'Session only',
  );
  assert.equal(panel.match(/aria-pressed="true"/gu)?.length, 1);
  assert.match(panel, /id="stGroup-gameplay"[^>]+ hidden/);
  assert.match(panel, /style="--fill:67%"/);
  assert.match(panel, /aria-valuetext="67%"/);
  assert.match(panel, /aria-describedby="hinteffects"/);
  assert.match(panel, /aria-describedby="hinthit" checked/);
  assert.match(panel, /Weapons &amp; tools/);
  assert.equal(fill(0.625, 0.25, 1), '50%');
  assert.equal(reading(1.2, '×'), '1.20×');
  assert.equal(reading(0, '%'), '0%');
  assert.equal(reading(1.25, '%'), '125%');
});

test('damage numbers default on and can be switched off independently of hit markers', () => {
  for (const controls of [{}, { pad: true }, { touch: true }]) {
    const run = pausedAt('breach', controls);
    const old = readPrefs('{"volume":1,"hitMarkers":false}', false);
    const menu = pausedCard(run, old, run.touch);
    const gameplay = menu.match(/id="stGroup-gameplay".*?<\/article>/s)?.[0] ?? '';
    assert.match(gameplay, /id="damageNumbers"[^>]* checked/);
    assert.doesNotMatch(gameplay, /id="hitMarkers"[^>]* checked/);
    const saved = readPrefs(JSON.stringify({ ...old, hitMarkers: true, damageNumbers: false }), false);
    const updated = pausedCard(run, saved, run.touch);
    assert.match(updated, /id="hitMarkers"[^>]* checked/);
    assert.doesNotMatch(updated, /id="damageNumbers"[^>]* checked/);
  }
});

test('the menu says a mission goes on behind it only where a squad is on it', () => {
  const shown = (how: { readonly shared?: true; readonly alone?: true } = {}) =>
    pausedCard(deployedAt('boss', how), readPrefs(null, false));
  assert.match(shown({ shared: true }), /data-live>Mission live<[^]*Your squad fights on while this menu is open/);
  for (const waits of [shown({ shared: true, alone: true }), shown()]) {
    assert.match(waits, />Paused</);
    assert.doesNotMatch(waits, /Mission live|fights on/);
  }
});

test('the Company header follows the live timer, including a crew redraw and a return inside', () => {
  const mission = deployedAt('operation', { shared: true, returnIn: '10 s' });
  const banner = {
    textContent: '',
    toggleAttribute: (name: string, active: boolean) => {
      assert.equal(name, 'data-return');
      return active;
    },
  };
  const panel = {
    querySelector: (selector: string) => {
      assert.equal(selector, '[data-live]');
      return banner;
    },
  } as unknown as ParentNode;
  const prefs = readPrefs(null, false);
  assert.match(pausedCard(mission, prefs), /data-return data-live>Return to mission area · 10 s</);
  const current = refreshReturn(panel, mission, '2.2 s')!;
  assert.equal(banner.textContent, 'Return to mission area · 2.2 s');
  assert.match(pausedCard(current, prefs), /data-return data-live>Return to mission area · 2\.2 s</);
  const inside = refreshReturn(panel, current, null)!;
  assert.equal(banner.textContent, 'Mission live');
  assert.doesNotMatch(pausedCard(inside, prefs), /data-return/);
  assert.doesNotMatch(pausedCard({ ...mission, alone: true }, prefs), /data-return|Return to mission area/);
});

test('keyboard options refresh their hints and the control table without replacing focused controls', () => {
  const run = deployedAt('operation', { brought: [12, 13], tool: true });
  const original = freshPrefs(false);
  const card = pausedCard(run, original);
  assert.match(card, /Switch weapon<\/th><td>Wheel \/ X \/ 1 \/ 2</);
  assert.match(pausedCard(pausedAt('breach'), original), /Switch weapon<\/th><td>Wheel \/ X \/ Tab \/ 1 \/ 2</);
  assert.match(
    card,
    /id="keyPreset" aria-labelledby="labelkeyPreset" aria-describedby="hintkeyPreset"><option value="standard" selected>Standard</,
  );
  assert.match(
    card,
    /id="ordnanceMode" aria-labelledby="labelordnanceMode" aria-describedby="hintordnanceMode"><option value="toggle" selected>Toggle</,
  );
  assert.match(card, /Melee attack<\/th><td>V<.*Draw \/ Sheathe blade<\/th><td>3</);
  const page = new DeskPage();
  page.body.innerHTML = card;
  const preset = { id: 'keyPreset', value: '', onchange: () => {} };
  const mode = { id: 'ordnanceMode', value: '', onchange: () => {} };
  const hints = { preset: { textContent: '' }, mode: { textContent: '' } };
  const reference = { innerHTML: '' };
  const section = {
    querySelectorAll: (query: string) => (query === '#stGroup-bindings select' ? [preset, mode] : []),
    querySelector: (query: string) => {
      if (query === '#hintkeyPreset') return hints.preset;
      if (query === '#hintordnanceMode') return hints.mode;
      return query === '#controlReference' ? reference : page.find(query);
    },
  } as unknown as HTMLElement;
  const sent: unknown[] = [],
    saved: string[] = [];
  const menu = {
    prefs: original,
    keep() {
      saved.push(JSON.stringify(this.prefs));
    },
  };
  wireBindings(section, run, menu, (message) => sent.push(message));
  preset.value = 'close';
  preset.onchange();
  assert.match(hints.preset.textContent, /F for melee/);
  assert.match(
    reference.innerHTML,
    /Melee attack<\/th><td>F<.*Repair Tool in hand \/ Put away<\/th><td>4<.*Tap Q, then a number/,
  );
  assert.match(reference.innerHTML, /Grenades hit \/ bounce<\/th><td>V<.*Starfarer<\/th><td>Tab \/ I</);
  menu.prefs = { ...menu.prefs, volume: 0.42 };
  mode.value = 'hold';
  mode.onchange();
  assert.match(hints.mode.textContent, /Hold Q/);
  assert.match(reference.innerHTML, /Melee attack<\/th><td>F<.*Hold Q \+ number/);
  preset.value = 'classic';
  preset.onchange();
  assert.match(
    reference.innerHTML,
    /Wheel \/ X \/ Tab \/ 1 \/ 2.*Melee attack<\/th><td>B<.*Draw \/ Sheathe blade<\/th><td>Z<.*Hold Q \+ number.*Starfarer<\/th><td>I</,
  );
  mode.value = 'bad';
  mode.onchange();
  assert.equal(saved.length, 3);
  assert.deepEqual(
    sent,
    saved.map((entry) => ({ kind: 'prefs', prefs: readPrefs(entry, false) })),
  );
  const restored = readPrefs(saved[2]!, false);
  assert.deepEqual(restored, { ...original, keyPreset: 'classic', ordnanceMode: 'hold', volume: 0.42 });
  assert.match(
    pausedCard(run, restored),
    /<option value="classic" selected>Classic<.*<option value="hold" selected>Hold</s,
  );
});

test('canvas help names the actual ordnance gesture and the key released to throw', () => {
  const defaults = freshPrefs(false);
  for (const field of ['drill', 'raum', 'mission'] as const) {
    assert.match(playingLabels(defaults)[field], /Tap Q, then/);
    assert.match(playingLabels({ ...defaults, ordnanceMode: 'hold' })[field], /Hold Q and/);
  }
  assert.match(playingLabels(defaults).mission, /Release the number to throw/);
});
