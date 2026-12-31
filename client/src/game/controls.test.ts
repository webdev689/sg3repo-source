import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spot, touchButtons } from '../mission/scene/touch.ts';
import { controls, hear } from './controls.ts';
import { key, padOf, painted, pointer, runAt, shellAt, VIEW } from './shellForTests.ts';

for (const [name, button] of Object.entries({ Start: 9, B: 1, A: 0 }))
  test(`the pad's ${name} that closes the pause menu does nothing in the game, and works again once let go`, () => {
    const { shell } = shellAt('pad', { frags: 2 }, false);
    controls(shell, padOf([9]));
    assert.deepEqual(shell.take(), { acts: ['pause'] });
    shell.stepped(runAt('pad', { paused: true, frags: 2 }), []);
    assert.equal(shell.route, 'paused');
    controls(shell, padOf([9]));
    controls(shell, padOf());
    // The page's menu heard the press first, and its choice comes with the pad's new state.
    shell.choose({ kind: 'resume' });
    shell.stepped(runAt('pad', { frags: 2 }), []);
    shell.take();
    for (let frame = 0; frame < 3; frame++) controls(shell, padOf([button]));
    assert.deepEqual(shell.take(), {});
    assert.equal(shell.route, '');
    controls(shell, padOf());
    assert.deepEqual(shell.take(), {}, 'nor as it is let go');
    controls(shell, padOf([9]));
    assert.deepEqual(shell.take(), { acts: ['pause'] });
  });

const turret = { pursuit: { tilt: [-0.52, 0.8], raiders: [] } } as unknown as Partial<ReturnType<typeof runAt>>;

test('a turret turns the look only as far as its gun tilts', () => {
  const { shell } = shellAt('chase', turret);
  shell.turn(0, -3);
  assert.equal(shell.facing()?.pitch, 0.8);
  shell.turn(0, 9);
  assert.equal(shell.facing()?.pitch, -0.52);
  const { shell: walker } = shellAt('pad');
  walker.turn(0, -3);
  assert.equal(walker.facing()?.pitch, 1.26);
});

test('in a turret a finger anywhere turns the look, and no hidden plate of the field HUD takes a press', () => {
  const { shell } = shellAt('chase', turret);
  painted(shell);
  // Where the move stick, the weapon plates and the Orbital tab are on foot.
  [
    [90, 330],
    [60, 400],
    [700, 24],
  ].forEach(([x, y], id) => {
    hear(shell, [pointer('down', 'touch', x! * 2, y! * 2, 0, id)], VIEW);
    assert.equal(shell.touches.get(id)?.k, 'turn', `${x}, ${y}`);
  });
  assert.deepEqual(shell.take(), {});
});

type Fields = NonNullable<Parameters<typeof runAt>[1]>;
const car = { id: 1, frame: 'panther', x: 0, z: 0, yaw: 0, hp: 40, full: 100, wrecked: null };
const carried = (held: boolean) => ({ held, stock: 1, item: { kind: 'repairTool', grade: 1 } });
const beside = (held = false) => ({ tool: true, vehicles: [car], utility: carried(held) }) as unknown as Fields;

test('a crate in reach is taken by a press beside a vehicle that a hold would open', () => {
  const door = (near: boolean) =>
    ({ hatch: { id: 1, does: 'wheel' }, support: { crate: { near } } }) as unknown as Fields;
  for (const near of [true, false]) {
    const { shell } = shellAt('operation', door(near), false);
    controls(shell, padOf([0]));
    const { acts } = shell.take();
    assert.deepEqual(
      [acts, controls(shell, padOf([0])).interact ?? false],
      near ? [['use'], false] : [undefined, true],
    );
  }
});

test('the utility slot’s key takes the Repair Tool out and puts it away, and Use is only a press beside a hull', () => {
  for (const held of [false, true]) {
    const { shell } = shellAt('repair', beside(held), false);
    hear(shell, [key('f'), key('f', false), key('e')], VIEW);
    assert.deepEqual([shell.take().acts, controls(shell, null).interact ?? false], [['utility', 'use'], false]);
    controls(shell, padOf([14]));
    assert.deepEqual(shell.take(), { acts: ['utility'] });
    controls(shell, padOf([3]));
    assert.deepEqual(shell.take(), { acts: ['switch'] }, 'Y still switches the gun at once');
  }
});

test('a finger works the tool by the slot, and by the trigger’s own button while it is out', () => {
  for (const held of [false, true]) {
    const { shell } = shellAt('repair', { ...beside(held), gun: 'Crimson', ammo: { Crimson: 20 } }, true);
    painted(shell);
    hear(shell, [pointer('down', 'touch', 195, 352)], VIEW);
    assert.deepEqual(shell.take(), { acts: ['utility'] });
    const names = touchButtons().map(([label]) => label);
    assert.deepEqual([names.includes('FIRE'), names.includes('REPAIR')], [!held, held]);
    if (!held) continue;
    hear(shell, [pointer('down', 'touch', ...spot(touchButtons().find(([name]) => name === 'REPAIR')!), 0, 7)], VIEW);
    assert.equal(controls(shell, null).fire, true);
  }
});

test('each field layout dispatches the named melee, utility, blade, fuse and inventory controls once', () => {
  for (const [keyPreset, melee, blade, utility, fuse, tab] of [
    ['standard', 'v', '3', 'f', 'b', 'paused'],
    ['close', 'f', '3', '4', 'v', 'paused'],
    ['classic', 'b', 'z', 'f', 'v', ''],
  ] as const) {
    const { shell } = shellAt('breach', { context: 'deployment', gun: 'Lobber', ...beside() });
    shell.prefs = { ...shell.prefs, keyPreset };
    const press = (k: string) => hear(shell, [key(k), key(k, true, true), key(k, false)], VIEW);
    for (const k of [melee, blade, utility, fuse]) press(k);
    assert.deepEqual(shell.take().acts, ['quick', 'blade', 'utility', 'fuse'], keyPreset);
    for (const k of ['v', '3', '4', 'b', 'z', 'f'])
      if (![melee, blade, utility, fuse].some((used) => used === k)) press(k);
    assert.deepEqual(shell.take(), {}, 'no stale shortcuts for ' + keyPreset);
    press('Tab');
    assert.equal(shell.route, tab, keyPreset);
    if (!tab) {
      assert.deepEqual(shell.take().acts, ['switch']);
      press('I');
      assert.equal(shell.route, 'paused');
    }
  }
});

test('Shift works with the weapon row, and holding an empty Q or T never selects gear', () => {
  const { shell } = shellAt('breach', beside());
  shell.prefs = { ...shell.prefs, keyPreset: 'close' };
  const row = (code: string, symbol: string) =>
    ({ kind: 'key', code, key: symbol, down: true, repeat: false }) as const;
  for (const modifier of ['q', 't']) {
    hear(shell, [key(modifier), row('Digit3', '#'), row('Digit4', '$'), key(modifier, false)], VIEW);
    assert.deepEqual(shell.take(), {});
  }
  hear(shell, [key('Shift'), row('Digit1', '!'), row('Digit2', '@'), row('Digit3', '#'), row('Digit4', '$')], VIEW);
  assert.deepEqual(shell.take().acts, ['primary', 'secondary', 'blade', 'utility']);
});

test('equipped boxes and drones take the utility key, pad and touch press even at full health', () => {
  for (const kind of ['ammoCrate', 'medDrone', 'supportDrone'] as const) {
    for (const stock of [0, 1]) {
      const { shell } = shellAt('operation', {
        context: 'deployment',
        p: { ...runAt('operation').p, hp: 100 },
        utility: { held: false, stock, item: { kind, grade: 1, phase: 'idle', ms: 0 } },
      });
      shell.prefs = { ...shell.prefs, customKeys: { standard: { utility: 'L' } } };
      painted(shell);
      hear(shell, [key('l')], VIEW);
      controls(shell, padOf([14]));
      hear(shell, [pointer('down', 'touch', 195, 352), pointer('up', 'touch', 195, 352)], VIEW);
      assert.deepEqual(shell.take(), stock ? { acts: ['utility', 'utility', 'utility'] } : {}, kind);
      assert.equal(shell.route, '');
    }
  }
});
