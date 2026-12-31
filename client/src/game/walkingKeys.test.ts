import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { InputEvent } from '../platform/input.ts';
import type { Choice } from '../platform/messages.ts';
import type { Step } from '../rules/mission.ts';
import { controls, hear } from './controls.ts';
import { key, runAt, shellAt, VIEW } from './shellForTests.ts';
import { holderOf, WalkingKeys } from './walkingKeys.ts';

/** A key by where it sits on the keyboard, as the browser names it. */
const typed = (code: string, name: string, down = true): InputEvent => ({ ...key(name, down), code }) as InputEvent;
const [walk, stop] = [typed('KeyW', 'w'), typed('KeyW', 'w', false)];
const still = { x: 0, z: 0, turn: 0, sprint: false };

interface Frame {
  readonly choices?: Choice[];
  /** The galaxy map has the input, or the player is elsewhere. */
  readonly chart?: boolean;
  readonly away?: boolean;
}

/** The player at `step`, each of whose frames takes the input and then a tick, as the game's do. */
function playerAt(step: Step) {
  const { shell } = shellAt(step),
    walking = new WalkingKeys(shell);
  const frame = (events: readonly InputEvent[] = [], { choices = [], chart = false, away = false }: Frame = {}) => {
    // The map lets go of what the walk had, and takes every key itself.
    if (chart) shell.release();
    else if (!away) hear(shell, events, VIEW, 0);
    for (const choice of choices) shell.choose(choice);
    walking.frame(events, holderOf(shell, away, chart));
    const { x, z, turn, sprint } = chart || away ? still : controls(shell, null);
    shell.wrist.advance(1, shell.run!, shell.playable(), true);
    if (shell.take().acts?.includes('pause')) shell.stepped({ ...shell.run!, paused: !shell.run!.paused }, []);
    return { x, z, turn, sprint };
  };
  return { shell, frame };
}

/** Each screen over a walk, by its input as it opens, while it is up and as it closes. */
const resume: Frame = { choices: [{ kind: 'resume' }] };
const screens: [name: string, step: Step, opens: InputEvent[], up: Frame, closes: [InputEvent[], Frame]][] = [
  ['the galaxy map', 'orbit', [key('m')], { chart: true }, [[key('b')], { chart: true }]],
  ['the pause menu aboard', 'orbit', [key('p')], {}, [[], resume]],
  ['the pause menu on a mission', 'operation', [key('p')], {}, [[], resume]],
  ['the Codex', 'operation', [key('m')], {}, [[key('m')], {}]],
];

test('a walking key still down as a screen over the walk closes is heard at once, until it is let go', () => {
  const shift = typed('ShiftLeft', 'Shift');
  const cases: [what: string, before: InputEvent[], under: InputEvent[], walks: Partial<typeof still>][] = [
    ['held from before', [walk], [], { z: 1 }],
    ['pressed under it', [], [walk], { z: 1 }],
    ['held from before, with Shift pressed under it', [walk], [shift], { z: 1, sprint: true }],
    ['a turn', [typed('ArrowLeft', 'ArrowLeft')], [], { turn: -1 }],
    ['let go under it', [walk], [stop], {}],
    ['let go under another name, with Option down', [walk], [typed('KeyW', '∑', false)], {}],
    ['the keyboard lost under it', [walk], [{ kind: 'blur' }], {}],
    ['let go while Cmd was down', [walk], [typed('MetaLeft', 'Meta', false)], {}],
  ];
  for (const [name, step, opens, up, closes] of screens)
    for (const [what, before, under, walks] of cases) {
      // The page keeps a key pressed under its own menu from the game.
      if (name.startsWith('the pause menu') && under.some((event) => event.kind === 'key' && event.down)) continue;
      const { shell, frame } = playerAt(step);
      frame(before);
      frame(opens, up);
      frame(under, up);
      assert.ok(up.chart || shell.route || shell.wrist.active, `${name} is up`);
      frame(...closes);
      assert.deepEqual(frame(), { ...still, ...walks }, `${name}: ${what}`);
      const lifted = ['KeyW', 'ShiftLeft', 'ArrowLeft'].map((code) => typed(code, '∑', false));
      assert.deepEqual(frame(lifted), still, `${name}: ${what}, then let go`);
    }
});

test('no other key comes back as a screen closes, the press that closed it least of all', () => {
  for (const [name, step, opens, up, closes] of screens) {
    const { shell, frame } = playerAt(step);
    frame([key('j'), key('k'), key('c'), walk]);
    frame(opens, up);
    frame(...closes);
    frame();
    assert.deepEqual([...shell.pressed], ['w'], name);
  }
});

test('nothing held through a film, a scan or a fall is carried into the walk after it', () => {
  const { shell, frame } = playerAt('orbit');
  const between: Record<string, () => void> = {
    'a scan to somewhere new': () => void frame([], { away: true }),
    'a film': () => {
      shell.stepped(runAt('crossing'), []);
      frame();
    },
    'a fall': () => {
      shell.stepped(runAt('operation', { dead: true }), []);
      frame();
    },
  };
  for (const [what, passes] of Object.entries(between)) {
    frame([walk], { chart: true });
    passes();
    shell.stepped(runAt('orbit'), []);
    assert.deepEqual(frame(), still, what);
    frame([], { chart: true });
    assert.deepEqual(frame(), still, `${what}, nor by a screen that comes after it`);
  }
});

test('a walking key still down once the screen, the scan or the mouse has let it go walks on by its repeats', () => {
  const again: InputEvent = { ...typed('KeyW', 'w'), repeat: true } as InputEvent;
  const lets: [what: string, events: InputEvent[], up: Frame][] = [
    ['pressed under a scan to somewhere new', [walk], { away: true }],
    ['the browser takes the mouse back', [{ kind: 'lock', held: false }], {}],
    ['the keyboard is lost and comes back', [{ kind: 'blur' }], {}],
  ];
  for (const [what, events, up] of lets) {
    const { frame } = playerAt('operation');
    if (!up.away) frame([walk]);
    frame(events, up);
    assert.deepEqual(frame(), still, what);
    assert.deepEqual(frame([again]), { ...still, z: 1 }, what);
    assert.deepEqual(frame([typed('KeyW', '∑', false)]), still, `${what}, then let go`);
    const held = ['KeyJ', 'KeyK', 'KeyC'].map(
      (code) => ({ ...typed(code, code.slice(3)), repeat: true }) as InputEvent,
    );
    assert.deepEqual(frame(held), still);
  }
});
