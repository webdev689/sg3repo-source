import assert from 'node:assert/strict';
import { test } from 'node:test';
import { counters } from '../platform/market.ts';
import type { EnvoyMenu } from '../platform/envoys.ts';
import type { InputEvent, Pad } from '../platform/input.ts';
import type { Choice, MenuSaid } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import { BOARD_SECONDS } from './boardHold.ts';
import { HOME_TIMING, type HomeFrame } from './homeInput.ts';
import { HomeRoute } from './homeRoute.ts';
import { fileOf, key, padOf, pointer, shellAt, VIEW } from './shellForTests.ts';

const leave = { kind: 'envoy', action: 'leave' } as const;
const next = { kind: 'envoy', action: 'next' } as const;
const speaker = { index: 2, name: 'Mara Solis', lines: ['The first tray.', 'A cutting from every tray.'] };

// Exercise the game worker's real Shell, HomeInput and HomeRoute. Only the
// renderer stands in for the physical counter on the other end of frame.meet.
async function visit(step: 'orbit' | 'meeting' = 'orbit', online = false, market?: EnvoyMenu['market'], seed?: number) {
  const first = step === 'meeting';
  const profile = fileOf({
    cleared: true,
    save: 'orbit',
    alias: 'Heron',
    ...(seed !== undefined && { intro: { seed, livery: 1, vessel: 'Silent Horizon', commander: true, kills: 17 } }),
  });
  const { shell, said, asked } = shellAt(step, { paused: first, age: 18.5, profile }, online);
  const messages: (EnvoyMenu | null)[] = [];
  const locks: boolean[] = [];
  const paints: string[] = [];
  const platform = {
    view: VIEW,
    pad: null as Pad | null,
    sound: { score() {} },
    menus(message: MenuSaid) {
      if (message.kind === 'envoy') messages.push(message.data);
    },
    lock(want: boolean) {
      locks.push(want);
    },
    fault(error: unknown) {
      throw error;
    },
  };
  const target = { width: VIEW.width, height: VIEW.height } as GPUTexture;
  const ctx = {
    save() {},
    restore() {},
    clearRect() {},
    fillRect() {},
    translate() {},
    scale() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    arc() {},
    fill() {},
    stroke() {},
    fillText(text: string) {
      paints.push(text);
    },
  } as unknown as OffscreenCanvasRenderingContext2D;
  let frame: HomeFrame | undefined;
  const home = new HomeRoute(platform as unknown as Platform, () =>
    Promise.resolve({
      // Even if the previous frame offered travel, the desk must absorb a hold.
      canBoard: () => true,
      draw(_target, _ctx, current) {
        frame = current;
        if (current.use)
          current.meet?.(market ? counters.indexOf(market.id) : speaker.index, speaker.name, speaker.lines, market);
      },
    }),
  );
  function draw(
    events: readonly InputEvent[] = [],
    choices: readonly Choice[] = [],
    elapsed = 1 / 60,
  ): HomeFrame | undefined {
    paints.length = 0;
    frame = undefined;
    home.step(shell, elapsed, events, choices);
    home.draw(target, ctx, {
      glyphs: new Proxy(
        {},
        {
          get(_target, key) {
            paints.push(String(key));
            return undefined;
          },
        },
      ),
    });
    return frame;
  }
  function land() {
    home.enter(shell);
    home.step(shell, 1.5, []);
    home.step(shell, HOME_TIMING.score, []);
    assert.ok(home.showsHome);
  }
  home.prepare('meeting');
  await Promise.resolve();
  land();
  return { home, shell, said, asked, messages, locks, paints, platform, draw, land };
}

test('the Court opens the addressed envoy for a commander alone or online and preserves the underlying visit', async () => {
  for (const step of ['meeting', 'orbit'] as const) {
    for (const online of [false, true]) {
      const { draw, messages, locks, paints, home, shell, asked } = await visit(step, online);
      shell.pressed.add('w');
      const opening = draw([key('e')]);
      assert.equal(opening?.use, true);
      assert.deepEqual(messages, [{ ...speaker, commander: 'Heron', localCrew: !online, steady: shell.prefs.steady }]);
      assert.deepEqual(locks, [false]);
      assert.equal(shell.pressed.size, 0);
      assert.equal(paints.length, 0);
      const speaking = draw([], [next]);
      assert.ok(speaking?.visitingEnvoy && speaking.nextLine);
      assert.equal(speaking.meet, undefined);
      assert.equal(draw()?.nextLine, false);
      assert.equal(messages.length, 1);
      assert.ok(!asked.includes('lock true'));
      const closing = draw([key('Escape'), key('e')], [leave]);
      assert.equal(asked.at(-1), 'lock true', 'the pointer is the walk’s again');
      assert.ok(closing?.back && !closing.visitingEnvoy && !closing.use);
      assert.deepEqual(messages.slice(1), [null]);
      assert.ok(paints.join('').includes('PAUSE'));
      assert.deepEqual(shell.take(), {});
      assert.equal(shell.paused, step === 'meeting');
      assert.ok(home.showsHome);
    }
  }
});

test('a commander brings the recovered recruit to an envoy, alone or online', async () => {
  for (const online of [false, true]) {
    const { draw, messages } = await visit('orbit', online, undefined, 83544);
    draw([key('e')]);
    assert.equal(messages[0]?.commander, 'Heron');
    assert.deepEqual(messages[0]?.survivor, { seed: 83544, points: 0, kills: 17 });
  }
});

test('the desk consumes keyboard, touch, pad, travel and Social until a fresh action after dismissal', async () => {
  const { home, shell, said, draw, platform, messages, paints } = await visit();
  const touch = [pointer('down', 'touch', 900, 400), pointer('up', 'touch', 900, 400)];
  assert.ok(draw(touch)?.touch);
  assert.equal(messages.length, 1);
  platform.pad = padOf([0, 3, 9, 10], [1, -1, 1, -1]);
  const busy = draw([key('w'), key('Shift'), key('ArrowRight'), key('n'), key('p'), key('e'), ...touch]);
  assert.ok(busy?.visitingEnvoy);
  assert.deepEqual([busy.x, busy.z, busy.turn, busy.tilt], [0, 0, 0, 0]);
  assert.ok(!busy.sprint && !busy.use && !busy.lock && !busy.back);
  assert.equal(paints.length, 0);
  assert.equal(draw([], [], BOARD_SECONDS + 1)?.departure, undefined);
  assert.equal(shell.route, '');
  assert.ok(!said.some((item) => item.kind === 'menu' && item.menu?.kind === 'paused'));
  platform.pad = padOf([0, 3, 9]);
  draw([key('n'), key('e'), key('p')], [leave]);
  const held = draw([key('n', true, true)], [], BOARD_SECONDS + 1);
  assert.ok(held && !held.use && !held.back && !held.visitingEnvoy);
  assert.equal(held.departure, undefined);
  assert.equal(draw([], [], BOARD_SECONDS + 1)?.departure, undefined);
  assert.equal(home.transferAge, -1);
  assert.equal(messages.length, 2);
  platform.pad = padOf();
  draw();
  platform.pad = padOf([0]);
  assert.equal(draw()?.use, true);
  assert.deepEqual(messages, [messages[0], null, messages[0]]);
});

test('a walking key still down as the desk is left walks on at once, and one let go or only pressed there', async () => {
  const walk = (down: boolean, repeat = false) => ({ kind: 'key', code: 'KeyW', key: 'w', down, repeat }) as const;
  for (const [there, after, z] of [
    [[], [], 1],
    [[walk(false)], [], 0],
    [[walk(false)], [walk(true, true)], 1],
  ] as const) {
    const { draw } = await visit();
    assert.equal(draw([walk(true)])?.z, 1);
    draw([key('e')]);
    assert.equal(draw([...there])?.z, 0);
    assert.equal(draw([], [leave])?.z, 0);
    assert.equal(draw([...after])?.z, z);
  }
});

test('reconnection dismisses the open envoy exactly once and clears the conversation on the next landing', async () => {
  const { home, shell, draw, land, messages } = await visit();
  draw([key('e')]);
  assert.ok(draw()?.visitingEnvoy);
  home.stop();
  home.stop();
  assert.ok(!home.active);
  assert.deepEqual(messages.slice(1), [null]);
  land();
  const resumed = draw([], [next, leave]);
  assert.ok(resumed && !resumed.visitingEnvoy && !resumed.nextLine && !resumed.back);
  assert.equal(messages.length, 2);
  draw([key('e')]);
  assert.equal(messages.length, 3);
  assert.deepEqual(messages[2], messages[0]);
  home.stop(shell);
  assert.equal(messages[3], null);
});

test('all market counters pass through the same interaction route and say whether this browser keeps the crew', async () => {
  for (const id of counters)
    for (const online of [false, true]) {
      const market = { id };
      const { draw, messages } = await visit('orbit', online, market);
      draw([key('e')]);
      assert.equal(messages[0]?.market?.id, id);
      assert.equal(messages[0]?.localCrew, !online);
      assert.ok(draw()?.visitingEnvoy);
      assert.ok(draw([], [leave])?.back);
      assert.equal(messages[1], null);
    }
});

test('the street and the desk use the same large-caption preference', async () => {
  for (const market of [undefined, { id: counters[0] }]) {
    const { shell, draw, messages } = await visit('orbit', false, market);
    shell.prefs = { ...shell.prefs, largeCaptions: true };
    assert.equal(draw([key('e')])?.largeCaptions, true);
    assert.equal(messages.at(-1)?.largeCaptions, true);
  }
});
