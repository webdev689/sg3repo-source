import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Run } from '../run.ts';
import { gearPosition, gearRow } from '../arms/hud.ts';
import { painter, C } from '../arms/painter.ts';
import { equipment, equipmentTarget, fieldStrip, gearSlots, stripTarget } from './gear.ts';
import { edges, REF_SCREEN } from './screen.ts';
import { fragClock } from '../../platform/itemFacts.ts';

function yard() {
  return {
    step: 'pad',
    action: 'idle',
    frags: 2,
    p: { x: 0, z: -88 },
    ordnance: 'locked',
    aim: 0,
    dead: 0,
    support: {
      selected: 0,
      available: [false, true, true, true],
      cooldown: [0, 0, 0, 0],
      strikes: 1,
      flight: null,
      target: null,
      crate: null,
      impact: null,
    },
  } as Run;
}
const field = { medkit: [1, 0, 2, 0, 1], plate: [99], credits: 78, alloy: 4 };
const haul = { field, bank: { ...field, medkit: [50] } };

test('Utility follows the field pack only and practice cannot borrow from the save', () => {
  const run = yard();
  assert.equal(equipment(run, { haul })?.stock, 4);
  assert.equal(equipment(run, { haul, practice: true })?.stock, 0);
  const empty = equipment({ ...run, utilityEmpty: true }, { haul });
  assert.deepEqual([empty?.stock, empty?.utility, empty?.inspect, empty?.frags], [0, false, false, 2]);
  assert.equal(equipment(run, {})?.stock, 0);
  assert.equal(equipment(run, { drill: true })?.frags, Infinity);
  run.step = 'search';
  assert.equal(equipment(run, { haul }), null);
});
test('a last throw keeps the live fuse visible until detonation, including across a step change', () => {
  const run = yard();
  run.frags = 0;
  run.action = 'frag';
  assert.ok(equipment(run, {})?.drawing);
  run.frag = { age: 0.5 } as Run['frag'];
  run.action = 'idle';
  run.step = 'chase';
  assert.equal(equipment(run, {})?.fuse, fragClock.fuse - 0.5);
  run.frag = { age: fragClock.fuse } as Run['frag'];
  assert.equal(equipment(run, {}), null);
  run.step = 'pad';
  assert.equal(equipment(run, {})?.frags, 0);
  assert.equal(equipment(run, {})?.fuse, null);
});
test('one small control strip follows active inputs in the lower right corner', () => {
  const run = { ...yard(), context: 'deployment' as const };
  for (const e of [
    edges(REF_SCREEN),
    edges({ width: 935, height: 432, safe: [0, 18, 7, 21] }),
    edges({ width: 768, height: 512, safe: [12, 27, 18, 19] }),
  ]) {
    for (const mode of ['keys', 'touch', 'pad'] as const) {
      const strip = fieldStrip(run, {}, e, mode);
      assert.ok(strip.x >= 269 + e.l);
      assert.ok(Math.abs(strip.x + strip.width * strip.scale - (755 + e.r)) <= 0.5);
      assert.equal(strip.y + strip.height, 419 + e.b);
      assert.equal(stripTarget(strip, 384 + e.x, 24 + e.t), null);
      assert.deepEqual(
        strip.cells.map((c) => c.key),
        mode === 'touch' ? [''] : mode === 'keys' ? ['M', 'I'] : ['VIEW', 'START'],
      );
      let left = 3;
      for (const cell of strip.cells) {
        const x = strip.x + (left + cell.width / 2) * strip.scale;
        assert.equal(stripTarget(strip, x, strip.y + 12), cell.target);
        left += cell.width;
      }
    }
  }
});
test('the field strip relabels melee actions without moving or changing their click targets', () => {
  const run = { ...yard(), context: 'deployment' as const, gun: 'Lobber' as const };
  const edge = edges(REF_SCREEN);
  const keys = (keyPreset: 'standard' | 'close' | 'classic') => {
    const strip = fieldStrip(run, {}, edge, 'keys', false, { keyPreset });
    let x = 3;
    return strip.cells.slice(0, 2).map((cell) => {
      const target = stripTarget(strip, strip.x + (x + cell.width / 2) * strip.scale, strip.y + 12);
      x += cell.width;
      return [cell.key, target];
    });
  };
  for (const keyPreset of ['standard', 'classic', 'close'] as const) {
    const list = fieldStrip(run, {}, edge, 'keys', true, { keyPreset });
    assert.deepEqual(
      list.cells.map(({ label }) => label),
      ['CODEX', 'STARFARER'],
    );
  }
  assert.deepEqual(keys('standard'), [
    ['V', 'b'],
    ['3', 'z'],
  ]);
  assert.deepEqual(keys('close'), [
    ['F', 'b'],
    ['3', 'z'],
  ]);
  assert.deepEqual(keys('classic'), [
    ['B', 'b'],
    ['Z', 'z'],
  ]);
});

test('the lower strip leaves orbitals to their own tab, including during a cooldown', () => {
  const run = { ...yard(), context: 'deployment' as const },
    edge = edges(REF_SCREEN);
  const labels = () => fieldStrip(run, {}, edge, 'keys').cells.map((c) => c.label);
  assert.deepEqual(labels(), ['CODEX', 'STARFARER']);
  run.support!.selected = 2;
  assert.deepEqual(labels(), ['CODEX', 'STARFARER']);
  run.support!.selected = 0;
  run.support!.available.fill(false);
  run.support!.cooldown = [0, 8.2, 10, 0];
  assert.deepEqual(labels(), ['CODEX', 'STARFARER']);
  run.support!.flight = { slot: 2, age: 0.6, x: 4, z: 4 };
  assert.deepEqual(labels(), ['CODEX', 'STARFARER']);
  run.p.motion = { ledge: 1.5 } as NonNullable<Run['p']['motion']>;
  assert.deepEqual(labels(), ['CODEX', 'CLIMB']);
});

test('boost shortcut follows the same exhaustion gate as movement', () => {
  const run = yard();
  run.p.motion = { kind: 'jump', charge: 1, ledge: 0 } as NonNullable<Run['p']['motion']>;
  run.p.stam = 20;
  run.p.tired = true;
  const shortcut = () => fieldStrip(run, { boostPack: true }, edges(REF_SCREEN), 'keys').cells[1]?.label;
  assert.equal(shortcut(), 'PAUSE');
  run.p.tired = false;
  assert.equal(shortcut(), 'BOOST');
  const line = { who: 'Dorset command', text: 'Fleetfall. Get clear.', born: 0, end: 3 };
  run.note = { ...line, command: { serial: 1, distress: false } };
  assert.equal(shortcut(), 'BOOST');
  run.note = line;
  assert.equal(shortcut(), 'PAUSE');
});

test('the intro keeps supply counts and points to pause without offering inaccessible inventory shortcuts', () => {
  const run = yard();
  const edge = edges(REF_SCREEN);
  assert.equal(equipment(run, { haul })?.stock, 4);
  assert.equal(equipment(run, { haul })?.inspect, false);
  assert.equal(equipment({ ...run, context: 'deployment' }, { haul })?.inspect, true);
  const hurt = { ...run, p: { ...run.p, hp: 60 } };
  assert.equal(equipment(hurt, { haul })?.inspect, true, 'the healing key is named once it heals');
  assert.equal(equipment(hurt, {})?.inspect, false, 'and not with no patch to use');
  for (const mode of ['keys', 'pad'] as const) {
    const shortcut = fieldStrip(run, { haul }, edge, mode).cells.at(-1)!;
    assert.equal(shortcut.label, 'PAUSE');
    assert.equal(shortcut.key, mode === 'keys' ? 'P' : 'START');
    assert.equal(shortcut.target, 'p');
  }
});
test('practice hides utility and replaces the field shortcut with ordinary pause', () => {
  const run = yard(),
    edge = edges(REF_SCREEN);
  for (const file of [{ practice: true }, { drill: true }] as const) {
    assert.equal(equipment(run, { ...file, haul })?.utility, false);
    for (const mode of ['keys', 'pad'] as const) {
      const shortcut = fieldStrip(run, file, edge, mode).cells.at(-1)!;
      assert.equal(shortcut.label, 'PAUSE');
      assert.equal(shortcut.key, mode === 'keys' ? 'P' : 'START');
      assert.equal(shortcut.target, 'p');
    }
  }
  assert.equal(equipmentTarget(edge, 203, 353, true, true, true, false), null);
  assert.equal(equipmentTarget(edge, 203, 401, true, true, true, false), 'g');
});

test('the gun, utility and throw hit areas match the inset artwork', () => {
  const e = edges({ width: 936, height: 432, safe: [0, 25, 8, 21] });
  const target = (x: number, y: number, on = true) => equipmentTarget(e, x + e.l, y + e.b, on, on, on);
  assert.equal(target(21, 353), 'x');
  assert.equal(target(136, 400), 'r');
  assert.equal(target(203, 353), 'f');
  assert.equal(target(203, 401), 'g');
  assert.equal(target(203, 379), null);
  assert.equal(target(224, 407), 'g');
  assert.equal(target(225, 407), null);
  assert.equal(target(239, 352), null);
  assert.equal(target(203, 401, false), null);
  assert.equal(target(21, 354, false), null);
});

test('the recruit gets a throw control with the demolition case, until the seal gives way', () => {
  const run = yard();
  run.step = 'search';
  run.frags = 0;
  run.rack = { supply: { x: -1.65, z: 304 }, broken: -1, near: -1, taken: -1, slots: [] };
  assert.equal(equipment(run, {}), null);
  run.frags = 1;
  assert.equal(equipment(run, {})?.frags, 1);
  assert.equal(equipment(run, { haul })?.utility, false);
  assert.equal(equipment(run, { drill: true }), null);
  run.rack = { ...run.rack, broken: 0 };
  assert.equal(equipment(run, {}), null);
});

test('a confirmed field slot displays its own count, including zero, instead of the patch balance', () => {
  const run = yard();
  for (const stock of [0, 1, 3]) {
    const utility = { held: false, stock, item: { kind: 'ammoCrate', grade: 1, phase: 'idle', ms: 0 } } as const;
    assert.equal(equipment({ ...run, utility }, { haul })?.stock, stock);
    assert.equal(equipment({ ...run, utility }, { haul, practice: true })?.stock, 0);
  }
});

test('custom keys follow the strip through climbing and boarding without changing its hit targets', () => {
  const run = { ...yard(), context: 'deployment' as const, gun: 'Lobber' as const };
  const prefs = { customKeys: { standard: { melee: 'Space', jump: 'V', codex: 'L', inventory: 'N' } } };
  for (const e of [edges(REF_SCREEN), edges({ width: 935, height: 432, safe: [0, 18, 7, 21] })]) {
    const read = (state: typeof run) => {
      const strip = fieldStrip(state, {}, e, 'keys', false, prefs);
      let left = 3;
      return strip.cells.map((cell) => {
        const x = strip.x + (left + cell.width / 2) * strip.scale;
        left += cell.width;
        return [cell.key, stripTarget(strip, x, strip.y + 10)];
      });
    };
    assert.deepEqual(read(run), [
      ['Space', 'b'],
      ['3', 'z'],
      ['L', 'm'],
      ['N', 'i'],
    ]);
    assert.deepEqual(
      read({ ...run, p: { ...run.p, motion: { ledge: 1 } as NonNullable<Run['p']['motion']> } }).at(-1),
      ['V', ' '],
    );
    assert.deepEqual(read({ ...run, ride: { id: 1 } as NonNullable<Run['ride']> }), [
      ['M', 'm'],
      ['I', 'i'],
    ]);
  }
});

test('in flight the HUD reads the active reserve and clock without implying another charge is equipped', () => {
  const drone = { kind: 'medDrone', x: 1, y: 2, z: 3, yaw: 0, grade: 1, left: 22.5, remaining: 65.4 } as const;
  const item = { kind: drone.kind, grade: drone.grade, phase: 'idle', ms: 0 } as const;
  const run = { ...yard(), drone, utility: { item, stock: 0, held: false } };
  const kit = equipment(run, { haul });
  assert.equal(kit?.stock, 0);
  assert.equal(kit?.flight, drone);
  assert.equal(kit?.inspect, false);
  assert.equal(equipment({ ...run, drone: { ...drone, kind: 'supportDrone' } }, { haul })?.flight, undefined);
  assert.equal(equipment({ ...run, drone: { ...drone, spent: 7 } }, { haul })?.flight, undefined);
});

test('device keycaps follow the active control scheme and disappear once the charge has been spent', () => {
  const e = edges({ width: 935, height: 432, safe: [0, 18, 7, 21] });
  const { x, y } = gearPosition(e, false);
  const run = { ...yard(), context: 'deployment' as const };
  const prefs = { customKeys: { standard: { utility: 'L' } } };
  const pen = painter({ rect() {}, icon() {} }, { glyphs: {} });
  const readings: string[] = [];
  const add = (label: string, _u: number, v: number) => {
    if (v < y + gearRow.height) readings.push(label);
  };
  const brush = { ...pen, text: add, mask: (u: number, v: number) => add('arrow', u, v) };
  for (const kind of ['ammoCrate', 'medDrone', 'supportDrone'] as const) {
    const item = { kind, grade: 1, phase: 'idle', ms: 0 } as const;
    for (const mode of ['keys', 'pad', 'touch'] as const) {
      for (const stock of [0, 1]) {
        readings.length = 0;
        const kit = equipment({ ...run, utility: { item, held: false, stock } }, { haul })!;
        gearSlots(brush, kit, e, mode, () => {}, prefs);
        assert.deepEqual(readings, [
          ...(stock && mode !== 'touch' ? [mode === 'keys' ? 'L' : 'arrow'] : []),
          String(stock),
        ]);
        assert.equal(equipmentTarget(e, x + 12, y + 15, true, true, false, kit.utility), 'f');
      }
    }
  }
});

test('the drone clock, remaining charge and capacity bar follow the equipped grade on every HUD', () => {
  for (const kind of ['medDrone', 'supportDrone'] as const) {
    const medical = kind === 'medDrone';
    const remaining = medical ? 75 : 45;
    const drone = { kind, grade: 2, x: 1, y: 2, z: 3, yaw: 0, left: 4.2, remaining };
    const item = { kind, grade: 2, phase: 'idle', ms: 0 } as const;
    const kit = equipment({ ...yard(), drone, utility: { item, stock: 0, held: false } }, { haul })!;
    for (const mode of ['keys', 'touch', 'pad'] as const) {
      const e = edges(REF_SCREEN);
      const { y } = gearPosition(e, false);
      const pen = painter({ rect() {}, icon() {} }, { glyphs: {} });
      const labels: [string, string][] = [],
        bars: number[] = [];
      const text = (s: string, _u: number, v: number, ink = '') => {
        if (v < y + gearRow.height) labels.push([s, ink]);
      };
      const box = (_u: number, v: number, w: number) => {
        if (v === y + gearRow.height - 4) bars.push(w);
      };
      gearSlots({ ...pen, text, box }, kit, e, mode, () => {});
      assert.deepEqual(labels, [
        ['5s', C.warn],
        [String(remaining), medical ? C.teal : C.gold],
      ]);
      assert.deepEqual(bars, [36, 18]);
    }
  }
});
