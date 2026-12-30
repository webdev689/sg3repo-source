import { UiMotion } from '../platform/uiMotion.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { C } from '../mission/arms/painter.ts';
import { DECK_SECTIONS } from '../mission/keel/sections.ts';
import { screenOf } from '../mission/scene/screen.ts';
import type { Platform } from '../platform/platform.ts';
import { chartHull } from './chartHulls.ts';
import { courtCommands } from './courtControls.ts';
import type { Box } from './courtDirectory.ts';
import { GlassTap, stationButton } from './deckStation.ts';
import { chartShip } from './galaxyRoute.ts';
import { HomeRoute } from './homeRoute.ts';
import { fileOf, key, pointer, runAt, shellAt, VIEW } from './shellForTests.ts';
import { deckCards, deckControls } from './vesselHud.ts';

const screens = [
  { width: 1620, height: 960, ratio: 3, safe: [4, 18, 12, 32] },
  { width: 1400, height: 780, ratio: 2, safe: [0, 0, 0, 0] },
  { width: 2048, height: 1536, ratio: 2, safe: [25, 8, 18, 12] },
  { width: 1280, height: 720, ratio: 1, safe: [0, 0, 0, 0] },
  { width: 3440, height: 1440, ratio: 1, safe: [0, 0, 0, 0] },
] as const;
const modes = [
  { touch: false, padMode: false },
  { touch: false, padMode: true },
  { touch: true, padMode: false },
];
const profile = fileOf({
  cleared: true,
  save: 'orbit',
  intro: { vessel: 'Star of the Meridian', seed: 1, livery: 3, commander: true },
});
function walk(view = VIEW) {
  const { shell } = shellAt('orbit', { profile });
  const platform = { view, pad: null, menus() {}, sound: { score() {} } } as unknown as Platform;
  const vessel = { berth: 'Raum' };
  const home = new HomeRoute(platform, () => Promise.resolve({ canBoard: () => true, draw() {} }), vessel);
  return { shell, home, vessel };
}

test('deck location, controls and moving glass use the live file, section, held input and chart marker', (t) => {
  const { shell, home, vessel } = walk();
  const screen = screenOf(VIEW);
  const words: string[] = [],
    letters: string[] = [],
    images: OffscreenCanvas[] = [];
  const progress: number[] = [];
  const signal = {
    glyphs: new Proxy(
      {},
      {
        get(_target, name) {
          letters.push(String(name));
          return undefined;
        },
      },
    ),
  };
  const ink = {
    save() {},
    restore() {},
    translate() {},
    scale() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    fillText: (word: string) => words.push(word),
    measureText: (word: string) => ({ width: word.length * 5 }),
    drawImage: (image: OffscreenCanvas) => images.push(image),
    fillStyle: '',
    fillRect(_left: number, _top: number, width: number, height: number) {
      if (this.fillStyle === C.teal && height === 2) progress.push(width);
    },
  };
  const outline: number[][] = [];
  const saved = globalThis.OffscreenCanvas;
  t.after(() => {
    globalThis.OffscreenCanvas = saved;
  });
  globalThis.OffscreenCanvas = class {
    getContext = (kind: string) => {
      assert.equal(kind, '2d');
      return {
        fillStyle: '',
        beginPath() {},
        lineTo: (x: number, y: number) => outline.push([x, y]),
        fill() {
          assert.equal(this.fillStyle, C.gold);
        },
      };
    };
  } as unknown as typeof OffscreenCanvas;
  const ship = chartShip();
  assert.deepEqual(
    outline,
    chartHull('icon-ship')!.outline.map(([x, y]) => [12 + 24 * x, 12 + 24 * y]),
  );
  const paint = () => {
    words.length = letters.length = images.length = progress.length = 0;
    home.deckPrompt(ink as unknown as OffscreenCanvasRenderingContext2D, screen, shell, signal, ship);
    return letters.join('');
  };
  const actor = shell.run!.p;
  for (const [i, z] of [-6.15, 0, 10, 20.3].entries()) {
    shell.made(runAt('orbit', { profile, age: 13, p: { ...actor, z } }), []);
    const drawn = paint();
    assert.ok(drawn.includes(profile.intro!.vessel.toUpperCase()));
    assert.ok(drawn.includes('SOL COURTHOLDN'));
    assert.ok(drawn.includes('GALAXY MAP'));
    assert.ok(drawn.includes('VVIEWPPAUSE'));
    assert.ok(words.includes(DECK_SECTIONS[i]!.toUpperCase()));
    assert.ok(words.includes(profile.alias));
    assert.ok(words.includes('KEEL / RAUM ORBIT'));
    assert.deepEqual(images, [ship]);
  }
  home.deckInput(shell, screen, 0, [key('n')]);
  home.deckInput(shell, screen, 0.625, []);
  paint();
  assert.deepEqual(progress, [69]);
  home.deckInput(shell, screen, 0, [key('n', false)]);
  shell.made(runAt('orbit', { profile, p: { ...actor, z: -9.5, yaw: 0, pitch: -0.2 } }), []);
  assert.ok(!paint().includes('GALAXY MAP'));
  assert.deepEqual(progress, []);
  shell.turn(Math.PI, 0);
  assert.ok(paint().includes('GALAXY MAP'));
  vessel.berth = 'Nacre';
  assert.ok(paint().includes('GALAXY MAP') && !paint().includes('SOL COURT'), 'the table is marked over any planet');
  vessel.berth = 'Raum';
  shell.made(runAt('orbit', { profile: { ...profile, practice: true } }), []);
  assert.ok(!paint().includes('VIEW'));
  assert.ok(!paint().includes('SOL COURT'));
  assert.ok(!paint().includes('GALAXY MAP'));
  shell.made(runAt('meeting', { profile }), []);
  assert.equal(paint(), '');
  assert.deepEqual(words, []);
});

test('pause, glass and transfer use separate safe targets in the same layout as Sol Court', () => {
  for (const view of screens)
    for (const mode of modes) {
      const { shell, home } = walk(view);
      const screen = screenOf(view);
      const { strip, hit, ratio } = deckControls(screen, mode, view);
      const { pause, camera } = strip;
      const court = courtCommands(view, mode.touch, mode.padMode);
      assert.ok(Math.abs(pause.x + pause.w - court.pause.x - court.pause.w) < 1);
      assert.ok(pause.w >= court.pause.w && pause.w < court.pause.w + 4 * strip.scale);
      const table = stationButton(screen, view);
      const map = { x: table.x / ratio, y: table.y / ratio, w: table.w / ratio, h: table.h / ratio };
      const [top, right, bottom, left] = view.safe;
      for (const box of [camera, pause, hit, map]) {
        assert.ok(box.x >= left && box.x + box.w <= view.width / view.ratio - right + 1);
        assert.ok(box.y >= top && box.y + box.h <= view.height / view.ratio - bottom + 1);
        assert.ok(box.h >= 44 && box.w >= 44);
      }
      assert.ok(map.x + map.w <= camera.x || map.y + map.h <= camera.y);
      assert.ok(Math.abs(camera.x + camera.w - pause.x) < 0.01);
      const type = mode.touch ? 'touch' : 'mouse';
      const press = (box: Box, phase: 'down' | 'up' = 'down') =>
        pointer(phase, type, box.x + box.w / 2, box.y + box.h / 2);
      const tap = new GlassTap().read([press(map), press(map, 'up')], view, screen, () => false, false);
      assert.equal(tap.open, mode.touch ? 'touch' : 'keys');
      shell.touchMode = mode.touch;
      shell.padMode = mode.padMode;
      assert.deepEqual(home.deckInput(shell, screen, 0, [press(pause)]), []);
      assert.equal(shell.route, 'paused');
      assert.equal(home.active, false);
    }
});

test('the cards names keep clear of are along the top of every screen, inside it, and none over another', () => {
  for (const view of screens)
    for (const mode of modes) {
      const screen = screenOf(view);
      const cards = deckCards(screen, mode, view);
      for (const [index, { x, y, w, h }] of cards.entries()) {
        assert.ok(x >= 0 && y >= 0 && x + w <= screen.width + 1 && y + h < screen.height / 2, `${view.width} ${index}`);
        for (const other of cards.slice(index + 1)) {
          const apart = x + w <= other.x || other.x + other.w <= x || y + h <= other.y || other.y + other.h <= y;
          assert.ok(apart, `${view.width}: ${JSON.stringify([cards[index], other])}`);
        }
      }
    }
});

test('bridge HUD fades on and off across layouts, keeps its original location, and clears on reduced motion', () => {
  for (const display of screens)
    for (const mode of modes) {
      const { home, shell } = walk(display);
      const screen = screenOf(display);
      shell.padMode = mode.padMode;
      shell.touchMode = mode.touch;
      const motion = new UiMotion();
      const stack: number[] = [];
      const readings: number[] = [];
      const ink = {
        globalAlpha: 1,
        save() {
          stack.push(this.globalAlpha);
        },
        restore() {
          this.globalAlpha = stack.pop()!;
        },
        translate() {},
        scale() {},
        fillRect() {},
        createLinearGradient: () => ({ addColorStop() {} }),
        fillText(word: string) {
          if (word === profile.alias) readings.push(this.globalAlpha);
        },
        measureText: (word: string) => ({ width: word.length * 5 }),
      };
      const draw = (time: number, shown = true, steady = false) => {
        readings.length = 0;
        motion.begin(time, steady);
        if (shown)
          home.deckPrompt(
            ink as unknown as OffscreenCanvasRenderingContext2D,
            screen,
            shell,
            { glyphs: {} },
            undefined,
            undefined,
            false,
            motion,
          );
        motion.end();
        assert.equal(ink.globalAlpha, 1);
        assert.equal(stack.length, 0);
        return readings[0];
      };
      const start = draw(0)!;
      assert.ok(start > 0 && start < 1);
      assert.equal(draw(0.19), 1);
      draw(0.2, false);
      const fading = draw(0.24, false)!;
      assert.ok(fading > 0 && fading < 1);
      assert.equal(draw(0.34, false), undefined);
      assert.equal(draw(0.35, true, true), 1);
      assert.equal(draw(0.36, false, true), undefined);
    }
});
