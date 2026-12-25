import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { REF_SCREEN } from '../mission/scene/screen.ts';
import type { InputEvent, Pad } from '../platform/input.ts';
import { controls, hear } from './controls.ts';
import { stationButton } from './deckStation.ts';
import { Operations, operationsWall } from './operations.ts';
import { fileOf, key, padOf, pointer, runAt, shellAt, VIEW } from './shellForTests.ts';
import { atWall, hitsWall } from './wallStation.ts';

const intro = { vessel: 'Night Watch', seed: 1, livery: 3, modules: 5, ordnance: { supply: 2 }, commander: true };
const stock = { credits: 0, alloy: 12, plate: [0, 0, 0, 0, 0], medkit: [0, 0, 0, 0, 0] } as const;
const haul = { bank: stock, field: { ...stock, alloy: 3 } };
const ship = () => fileOf({ cleared: true, save: 'orbit', planet: 'Raum', intro, haul });
/** Before the great screen, which is to port: at a yaw of a quarter turn to the left. */
const player = { ...runAt('orbit').p, x: -3.4, y: 1.61, z: 12.7, yaw: -Math.PI / 2, pitch: 0 };
const lens = { x: -3.4, y: 1.61, z: 12.7, yaw: -Math.PI / 2, pitch: 0.2, fov: 1.04 };

function deck({ profile = ship(), own = true, stood = player } = {}) {
  const { shell, said } = shellAt('orbit', { profile, p: stood });
  const platform = { view: VIEW, pad: null as Pad | null };
  const operations = new Operations(platform, { glyphs: {} }, () => own);
  operations.lens(lens);
  const frame = (...events: InputEvent[]) => {
    const left = operations.step(shell, REF_SCREEN, events);
    hear(shell, left, VIEW, 0);
    controls(shell, platform.pad);
    return left;
  };
  const words: string[] = [];
  const noop = () => undefined;
  const ctx = {
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    fillRect: noop,
    drawImage: noop,
    fillText: (value: string) => words.push(value),
  } as unknown as OffscreenCanvasRenderingContext2D;
  const prompt = () => {
    words.length = 0;
    operations.deckPrompt(ctx, REF_SCREEN, shell);
    return words.includes('OPERATIONS');
  };
  return { shell, said, platform, frame, prompt };
}

test('only an upright commander near the great screen and facing it can use it', () => {
  assert(atWall(operationsWall, player));
  assert(atWall(operationsWall, { ...player, z: 10.2, yaw: -Math.PI / 2 - 0.7 }));
  assert(!atWall(operationsWall, { ...player, yaw: 0 }));
  assert(!atWall(operationsWall, { ...player, yaw: Math.PI / 2 }));
  assert(!atWall(operationsWall, { ...player, x: -1.7 }));
  assert(!atWall(operationsWall, { ...player, z: 8.9 }));
  const motion = { kind: 'jump', low: false } as unknown as NonNullable<typeof player.motion>;
  assert(!atWall(operationsWall, { ...player, motion }));
});

test('a press reaches the glass only through its own four edges', () => {
  const [x, y] = [REF_SCREEN.width / 2, REF_SCREEN.height / 2];
  assert(hitsWall(operationsWall, lens, REF_SCREEN, x, y));
  assert(!hitsWall(operationsWall, { ...lens, pitch: -0.4 }, REF_SCREEN, x, y));
  assert(!hitsWall(operationsWall, { ...lens, pitch: 0.7 }, REF_SCREEN, x, y));
  assert(!hitsWall(operationsWall, { ...lens, z: 8 }, REF_SCREEN, x, y));
  assert(!hitsWall(operationsWall, { ...lens, yaw: Math.PI / 2 }, REF_SCREEN, x, y));
  assert(!hitsWall(operationsWall, lens, REF_SCREEN, -1, y));
});

test('use, the pad, the glass and the prompt all open the large screen over the deck', () => {
  const box = stationButton(REF_SCREEN, VIEW);
  const [across, down] = [VIEW.width / REF_SCREEN.width / VIEW.ratio, VIEW.height / REF_SCREEN.height / VIEW.ratio];
  const button = { x: (box.x + box.w / 2) * across, y: (box.y + box.h / 2) * down };
  const middle = { x: VIEW.width / VIEW.ratio / 2, y: VIEW.height / VIEW.ratio / 2 };
  const ways: ((on: ReturnType<typeof deck>) => void)[] = [
    ({ frame }) => frame(key('E')),
    ({ frame, platform }) => {
      platform.pad = padOf([0]);
      frame();
    },
    ...[button, middle].map(({ x, y }) => ({ frame }: ReturnType<typeof deck>) => {
      assert.deepEqual(frame(pointer('down', 'touch', x, y)), []);
      frame(pointer('up', 'touch', x, y));
    }),
  ];
  for (const [index, open] of ways.entries()) {
    const opened = deck();
    const { shell, said, prompt } = opened;
    assert(prompt());
    open(opened);
    assert.equal(shell.route, 'operations', String(index));
    assert.deepEqual(said.at(-1), {
      kind: 'menu',
      menu: {
        ...{
          kind: 'operations',
          planet: 'Raum',
          name: 'Night Watch',
          livery: 3,
          interior: 0,
          modules: 5,
          ordnance: { supply: 2 },
        },
        ...{ bank: { credits: 0, alloy: 12 }, touch: index > 1, pad: index === 1 },
        ...{ commander: 'Kestrel', online: true, settled: true },
        brought: ['gatling', 'supply', 'artillery', 'boost'],
      },
      prefs: shell.prefs,
    });
    assert(!prompt() && !shell.playable());
    assert.deepEqual(shell.take(), {}, 'opening it asks nothing of the room');
  }
});

test('another’s vessel, one from before the registry and a commander elsewhere have no large screen to open', () => {
  const legacy = fileOf({ cleared: true, save: 'orbit' });
  for (const { shell, frame, prompt } of [
    deck({ own: false }),
    deck({ profile: legacy }),
    deck({ stood: { ...player, z: 0 } }),
  ]) {
    assert(!prompt());
    frame(key('e'));
    assert.equal(shell.route, '');
  }
});
