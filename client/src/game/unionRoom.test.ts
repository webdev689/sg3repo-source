import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { act, createRegistry, register, view } from '../../../shared/union/registry.ts';
import type { UnionView } from '../../../shared/union/types.ts';
import type { City } from '../gpu/raumData.ts';
import { unionLink } from '../net/unionLink.ts';
import { CommanderView } from './commanderView.ts';
import type { HomeFrame } from './homeInput.ts';
import { UnionRoom } from './unionRoom.ts';

const city: City = {
  ...{ tex: {}, blocks: [], parts: [], glows: [], lights: [], movers: [], people: [], flora: [] },
  cutData: { clips: [], periods: { idle: 1, walk: 1, read: 1 }, aliases: {}, once: [], samples: '', poses: '' },
};

/** A frigate with two aboard, drawn by a stand-in scene that keeps the escorts each frame was given. */
function room(context: TestContext) {
  const state = createRegistry(1);
  const names = ['River', 'Iona', 'Xan'];
  for (const name of names) register(state, { id: name, name, ai: name !== 'River', credits: 7000, foundry: 'Jovian' });
  act(state, 'River', { type: 'apply' });
  act(state, 'River', { type: 'found', name: 'High Tide', tag: 'TIDE', sigil: { base: 1, mark: 2, tint: 3 } });
  act(state, 'River', { type: 'pledge', credits: 6000 });
  act(state, 'River', { type: 'frigate' });
  for (const id of names.slice(1)) {
    act(state, id, { type: 'request', tag: 'TIDE' });
    act(state, 'River', { type: 'admit', id });
  }
  act(state, 'River', { type: 'board' });
  act(state, 'Iona', { type: 'board' });
  let known: UnionView;
  const read = () => (known = JSON.parse(JSON.stringify(view(state, 'River'))) as UnionView);
  read();
  context.mock.method(unionLink, 'current', () => known);
  const wings: unknown[] = [];
  const deck = new UnionRoom({
    city,
    draw: (...[, , , , , , , , , , , wing]: unknown[]) => void wings.push(wing),
  } as unknown as ConstructorParameters<typeof UnionRoom>[0]);
  const ctx = new Proxy({} as OffscreenCanvasRenderingContext2D, {
    get: (_none, key) => (key === 'measureText' ? () => ({ width: 10 }) : () => undefined),
    set: () => true,
  });
  const frame = { time: 90, dt: 0.05, x: 0, z: 0, turn: 0, tilt: 0, steady: true } as HomeFrame;
  const eyes = new CommanderView();
  const draw = (time = 90) => {
    deck.draw({ width: 1280, height: 720 } as GPUTexture, ctx, { ...frame, time }, eyes);
    return wings.at(-1);
  };
  return { state, read, draw };
}

test('a read of the register that changes nobody aboard leaves the escorts at the window as they were built', (context) => {
  const { state, read, draw } = room(context);
  const first = draw();
  assert.ok(first);
  read();
  assert.equal(draw(91), first);
  act(state, 'Xan', { type: 'board' });
  read();
  const joined = draw(92);
  assert.notEqual(joined, first);
  assert.ok((joined as Float32Array).length > (first as Float32Array).length);
});
