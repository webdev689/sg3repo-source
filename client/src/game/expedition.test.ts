import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Rally } from '../../../shared/rooms/rally.ts';
import type { MenuSaid } from '../platform/messages.ts';
import './deploymentForTests.ts';
import { KIT, shellAt } from './shellForTests.ts';

// Its soldiers' art is painted as it is read, on the canvases the import above stands in for.
const { Expedition } = await import('./expedition.ts');

const planned = { at: 'briar/walled-garden', kind: 'conquest', level: 1, drop: null, day: 20_000, won: 0 } as const;
const sides = { ours: 'Saturnian', theirs: 'Jovian', attacks: false, garrison: 'ours' } as const;
const came = { number: 3, at: planned.at, moved: -0.06, bar: 0.38, settled: undefined };

test('a page that is hidden on a mission has its room wait at once, as it draws no frame to pause in', () => {
  const held: boolean[] = [];
  const parts = {
    ...{ platform: { menus: () => undefined }, shell: shellAt('orbit').shell, guns: KIT.guns, war: null },
    squad: { rally: null, line: null, frame: () => undefined, holds: (set: boolean) => void held.push(set) },
  };
  const trip = new Expedition(parts as unknown as ConstructorParameters<typeof Expedition>[0]);
  trip.shown(true);
  assert.deepEqual(held, [], 'there is none to wait');
  trip.route.mission = { play: { company: { seat: 0, names: ['Harrow'], owners: [0] } } } as never;
  trip.shown(false);
  assert.deepEqual(held, []);
  trip.shown(true);
  assert.deepEqual(held, [true]);
});

test('what a mission did to its front is told once, however often the room says it, and the war is asked after', () => {
  const said: MenuSaid[] = [];
  const squad = { rally: null as Rally | null, line: null, frame: () => undefined };
  let stale = 0;
  const parts = {
    ...{ platform: { menus: (one: MenuSaid) => void said.push(one) }, shell: shellAt('orbit').shell, guns: KIT.guns },
    ...{ load: () => Promise.reject(new Error('not asked for')), file: () => null, options: () => ({}), squad },
    ...{ landing: () => undefined, leader: () => null, line: () => undefined, landed: () => undefined },
    ...{ left: () => undefined, war: { frame: () => undefined, stale: () => void stale++ } },
  };
  const trip = new Expedition(parts as unknown as ConstructorParameters<typeof Expedition>[0]);
  const heard = (told: typeof came | null) => {
    // Every message of the room's is read anew, so nothing in it is the same object as before.
    const start = { number: 3, planned: { ...planned, cause: { front: 1, sides } } };
    squad.rally = structuredClone({ told, start }) as unknown as Rally;
    trip.frame(true);
    return said.splice(0).map((one) => (one.kind === 'news' ? one.text : one.kind));
  };
  assert.deepEqual(heard(null), []);
  assert.deepEqual(heard(came), ['Front moved 6% your way. You hold 62%.']);
  for (let again = 0; again < 3; again++) assert.deepEqual(heard(came), []);
  assert.equal(stale, 1);
  assert.equal(heard({ ...came, number: 4, bar: 0.32 }).length, 1);
  assert.equal(stale, 2);
});
