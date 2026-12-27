import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ART } from '../platform/art.ts';
import { ArmorySound, armoryEvent, pickFor, unwhistled } from './armorySound.ts';
import { type Catalog, fetchCatalog, fitting, nextOption, sightLabels, picture } from './fieldArmory.ts';
import type { ArmoryChoice } from '../platform/armory.ts';
import { drawStarfarer } from './starfarerArt.ts';
import { campaignWeapon } from './weaponInspection.ts';

const stage = process.env['STARGRIM_REFERENCE'];
test('handguns are iron only, Rouge and the three long scopes keep distinct glass', () => {
  for (const gun of ['Carmine', 'Undertow', 'Equinox', 'Marshal'])
    for (const variant of [8, 9]) assert.deepEqual(sightLabels(gun, variant), ['Irons']);
  assert.equal(sightLabels('Rouge', 4).length, 3);
  for (const weapon of ['Solstice', 'Oracle']) assert.equal(sightLabels(weapon, 5).length, 4);
  assert.deepEqual(sightLabels('Longwatch', 5), ['2.25× sniper', 'Red dot', '2× prism']);
});

test('the authored sounds keep the interval and pan of each layer and discard a stale attack', async () => {
  const header = new TextEncoder().encode(
    JSON.stringify({
      takes: { a: [0, 2] },
      events: {
        fireMarshal0: [
          ['a', 0, 1, 1],
          ['a', 70, 0.5, 0.9, 0.25],
        ],
      },
    }),
  );
  const bytes = new ArrayBuffer(8 + header.length);
  new DataView(bytes).setUint32(0, header.length, true);
  new Uint8Array(bytes, 4).set(header);
  new DataView(bytes).setInt16(4 + header.length, -16384, true);
  const load = () => Promise.resolve(bytes);
  const pcm = new Float32Array(2);
  const audio = { currentTime: 1, createBuffer: () => ({ getChannelData: () => pcm }) } as unknown as BaseAudioContext;
  const kit = new ArmorySound();
  const calls: number[][] = [];
  const fire = (current: boolean) =>
    kit.play(
      audio,
      load,
      'fireMarshal0',
      2,
      0,
      () => current,
      (sample, when, pan) => calls.push([when, pan, sample.gain, sample.rate]),
    );
  await fire(false);
  assert.deepEqual(calls, []);
  await fire(true);
  assert.equal(pcm[0], -0.5);
  assert.deepEqual(calls, [
    [2, 0, 1, 1],
    [2.07, 0.25, 0.5, 0.9],
  ]);
  assert.equal(armoryEvent('bladeLight2Saturnian'), true);
  assert.equal(armoryEvent('dorsetReload'), false);
});

test('all fitted models have matching R5 icons and sound cues', { skip: !stage }, () => {
  const book = JSON.parse(readFileSync(resolve(stage!, ART['mission/arms/catalog'][0]), 'utf8')) as Catalog;
  const sounds = readFileSync(resolve(stage!, ART['mission/arms/cues'][0]));
  const { events } = JSON.parse(sounds.subarray(4, 4 + sounds.readUInt32LE()).toString()) as {
    events: Record<string, unknown[]>;
  };
  const icons = new Set<string>();
  let current: ArmoryChoice = { foundry: 'Crimson', variant: 0, sight: 0 };
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 5; j++) {
      const gun = book.founders[current.foundry].arms[j]!;
      for (const bit of [0, 1]) {
        for (const event of ['fire' + gun + bit, 'reload' + gun + bit]) {
          assert.ok(events[event]?.length);
          assert.ok(armoryEvent(event));
        }
        for (const label of sightLabels(gun, current.variant)) {
          const sprite = picture(book, gun, current.sight);
          assert.notEqual(sprite, 'none');
          icons.add(sprite);
          assert.ok(fitting(book, current).includes(label));
          current = nextOption(book, current, 7);
        }
        assert.equal(current.sight, 0);
        current = nextOption(book, current, 5);
      }
      current = nextOption(book, current, 3);
    }
    current = nextOption(book, current, 1);
  }
  assert.equal(Object.keys(book.icons).length, 20);
  // Three sights a gun, and a fourth on each of the three sniper rifles.
  assert.equal(Object.values(book.icons).flat().length, 63);
  // The inspector offers a subset of the views. The catalog must match every issued sight in the held atlas too.
  type SideViews = Record<string, { views: { icon: string }[] }>;
  const atlas = JSON.parse(readFileSync(resolve(stage!, ART['mission/arms/firearms'][0]), 'utf8')) as SideViews;
  assert.deepEqual(Object.keys(book.icons).sort(), Object.keys(atlas).sort());
  for (const [weapon, gun] of Object.entries(atlas)) {
    const pictures = book.icons[weapon]!;
    assert.equal(pictures.length, gun.views.length, weapon);
    for (const [index, view] of gun.views.entries()) {
      assert.ok(view.icon && pictures[index] === view.icon, weapon + ' sight ' + index);
    }
  }
  // A long gun is drawn whole with every part it takes. Crimson's cells are changed by hand (fittedLayers.ts).
  for (const [foundry, { arms }] of Object.entries(book.founders))
    for (const [family, weapon] of arms.slice(0, 4).entries())
      for (const sight of family === 2 ? '0123' : '012')
        for (const rail of '012')
          for (const feed of foundry === 'Crimson' ? '0' : '012')
            assert.ok(book.fits![`${weapon}/${sight}${rail}${feed}`], weapon + sight + rail + feed);
  assert.equal(icons.size, 54);
  assert.equal(Object.keys(events).length, 120);
  for (const event of Object.keys(events)) assert.ok(armoryEvent(event), event);
});

test("the owner's picks play for the Dorset guns' parts and the blades, and the rest keep the kit's takes", () => {
  for (const kept of ['Sentry', 'Barrage', 'Marshal-swing', 'heavyCrimson', 'light1Jovian', 'Furrow', 'Claret-vent'])
    assert.equal(pickFor(kept), undefined, kept);
  assert.equal(pickFor('Longwatch'), 'freesound/shot.Longwatch');
  assert.equal(pickFor('Sentry-release'), 'freesound/reload.magOut');
  assert.equal(pickFor('Sentry-clear'), '');
  assert.equal(pickFor('Marshal-loader'), 'freesound/reload.loader');
  for (const maker of ['Crimson', 'Jovian', 'Saturnian', 'Dorset'])
    assert.equal(pickFor('shard' + maker), 'freesound/blade.impact');
});

/** A Longwatch whose shot has a pick, which `load` fetches, heard as the buffer and the speed of each take. `more` is
 *  what its clock has besides. */
function longwatch(load: () => Promise<ArrayBuffer>, more: object = {}) {
  const takes = { Longwatch: [0, 1], 'Longwatch-clear': [0, 1] };
  const events = {
    fireLongwatch0: [
      ['Longwatch', 0, 0.8, 1.2],
      ['Longwatch-clear', 90, 1, 1],
    ],
  };
  const header = new TextEncoder().encode(JSON.stringify({ takes, events }));
  const sheet = new ArrayBuffer(6 + header.length);
  new DataView(sheet).setUint32(0, header.length, true);
  new Uint8Array(sheet, 4).set(header);
  const [pick, own] = [{ pick: true }, { getChannelData: () => new Float32Array(1) }];
  const audio = {
    currentTime: 1,
    createBuffer: () => own,
    decodeAudioData: () => Promise.resolve(pick),
    ...more,
  } as unknown as BaseAudioContext;
  const kit = new ArmorySound();
  const heard: unknown[] = [];
  const fire = () =>
    kit.play(
      audio,
      (name) => (name === 'mission/arms/cues' ? Promise.resolve(sheet.slice(0)) : load()),
      'fireLongwatch0',
      1,
      0,
      () => true,
      (sample) => heard.push([sample.buffer, sample.rate]),
    );
  return { fire, heard, pick, own };
}

test('a pick plays at its own pitch once decoded, and one that fails is asked for again only after a while', async ({
  mock,
}) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  let [asks, offline] = [0, true];
  const load = () => (asks++, offline ? Promise.reject(Error('offline')) : Promise.resolve(new ArrayBuffer(1)));
  const { fire, heard, pick, own } = longwatch(load);
  for (let shot = 0; shot < 6; shot++) await fire();
  assert.deepEqual(heard.splice(0), Array(6).fill([own, 1.2]), "each shot is the kit's take meanwhile");
  assert.equal(asks, 1);
  offline = false;
  mock.timers.tick(10_000);
  await fire();
  assert.deepEqual([heard, asks], [[[pick, 1]], 2]);
});

test("a pick that is late leaves each shot the kit's take, and is asked for once", async () => {
  let asks = 0;
  let arrive = (_bytes: ArrayBuffer) => {};
  const load = () => {
    asks++;
    return new Promise<ArrayBuffer>((resolve) => (arrive = resolve));
  };
  const { fire, heard, pick, own } = longwatch(load);
  await fire();
  await fire();
  assert.deepEqual(heard, [
    [own, 1.2],
    [own, 1.2],
  ]);
  assert.equal(asks, 1);
  arrive(new ArrayBuffer(1));
  await fire();
  assert.deepEqual(heard[2], [pick, 1]);
  assert.equal(asks, 1);
});

test('on an offline clock, which waits, a shot is always its pick', async () => {
  const slow = () => new Promise<ArrayBuffer>((resolve) => setTimeout(() => resolve(new ArrayBuffer(1)), 60));
  const { fire, heard, pick } = longwatch(slow, { startRendering: () => {} });
  await fire();
  assert.deepEqual(heard, [[pick, 1]]);
});

test("the heavy strike loses its wind-up's whistle and keeps its body and its blow", () => {
  const tone = (pitch: (time: number) => number) => {
    let phase = 0;
    return Float32Array.from({ length: 0.8 * 24_000 }, (_unused, index) => {
      phase += pitch(index / 24_000) / 24_000;
      return Math.sin(2 * Math.PI * phase);
    });
  };
  const power = (wave: Float32Array, from: number, to: number) =>
    wave.subarray(from * 24_000, to * 24_000).reduce((sum, value) => sum + value * value, 0) / ((to - from) * 24_000);
  const whistle = unwhistled(
    'heavyJovian',
    tone((time) => 445 * Math.exp(-4.1 * (time - 0.14))),
  );
  assert.ok(power(whistle, 0.1, 0.3) < 0.02);
  assert.ok(
    power(
      unwhistled(
        'heavyJovian',
        tone(() => 100),
      ),
      0.1,
      0.25,
    ) > 0.3,
  );
  assert.ok(Math.abs(power(whistle, 0.45, 0.75) - 0.5) < 0.05);
  const light = tone(() => 445);
  assert.equal(unwhistled('light1Jovian', light), light);
});

test('a weapon rack or a figure whose download stalls gives up in time, and the next opening asks again', async (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const stalls = context.mock.method(globalThis, 'fetch', (_address: string, options?: RequestInit) => {
    return new Promise<Response>((_resolve, reject) =>
      options?.signal?.addEventListener('abort', () => reject(new Error('stalled'))),
    );
  });
  const canvas = { getContext: () => ({}) } as unknown as HTMLCanvasElement;
  const figure = () => drawStarfarer(canvas, { seed: 1, faction: 'Dorset', bionics: [], points: 0 }, 'body');
  for (const open of [fetchCatalog, figure]) {
    for (const opening of ['the first', 'the next']) {
      stalls.mock.resetCalls();
      const loading = open();
      const refused = assert.rejects(loading, /stalled/);
      assert.ok(stalls.mock.callCount() > 0, `${opening} opening asks`);
      // The stall, the wait before the second try, and the stall of that.
      for (const passed of [30_000, 2000, 30_000]) {
        context.mock.timers.tick(passed);
        await new Promise(setImmediate);
      }
      await refused;
    }
  }
});

test('a modular serial displays sustained cadence, handling, ammunition and perks in the field', () => {
  const armory = {
    foundry: 'Dorset' as const,
    weapon: 'Marshal',
    sight: 2,
    variant: 9,
    archetype: 'burst' as const,
    tuning: { recoil: 20, spread: 12 },
    under: 'grip' as const,
    feed: 'light' as const,
    skin: 'glacier' as const,
    perks: ['Deadeye'],
    damage: 28,
    mag: 12,
    capacity: 150,
    rounds: 7,
    loadedRounds: 12,
    reserve: 138,
    rpm: 270,
    interval: 60 / 270 / 2.25,
    reload: 1.5,
    commit: 1.5,
    pressure: 0,
    heat: 0,
    range: 21,
    shot: -1,
  };
  const detail = campaignWeapon({
    foundry: armory.foundry,
    name: armory.weapon,
    icon: 2,
    mag: armory.mag,
    ammo: armory.rounds,
    feed: 'Rounds',
    active: true,
    action: 'idle',
    armory,
  });
  for (const shown of [
    'Marshal',
    '7 / 12',
    '138',
    '270 RPM',
    '21 m',
    '−20% recoil',
    '−12% spread',
    'Burst',
    'Optic',
    'Grip',
    'Light Mag',
    'Glacier finish',
    'Deadeye',
  ])
    assert.ok(detail.includes(shown), shown);
  assert.doesNotMatch(detail, /No XP|Equip &amp; resume/);
});
