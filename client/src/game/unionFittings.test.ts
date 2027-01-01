import { FittingPreview } from '../gpu/unionPreview.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fittings, validPlacement } from '../../../shared/union/catalog.ts';
import type { Frigate, Placement } from '../../../shared/union/types.ts';
import { seatedAt } from '../gpu/courtAnnex.ts';
import { courtObstructed } from '../gpu/courtSight.ts';
import { diff, dot } from '../gpu/raumPath.ts';
import type { City } from '../gpu/raumData.ts';
import { buildUnionDeck, deckStations, type UnionDeck } from '../gpu/unionDeck.ts';
import { clear } from './courtGuide.ts';
import { deckArrival, deckStation, dutyAt, passengerPose } from './unionRoom.ts';

const sigil = { mark: 4, base: 3, tint: 7 };
const site: City = {
  tex: {},
  blocks: [],
  parts: [],
  glows: [],
  lights: [],
  movers: [],
  people: [],
  flora: [],
  cutData: { clips: [], periods: { idle: 1, walk: 1, read: 1 }, aliases: {}, once: [], samples: '', poses: '' },
};
function furnish(props: Placement[]): UnionDeck {
  const ship: Frigate = { level: 3, planet: 'raum', paint: 1, light: 2, foundry: 'Crimson', props: [] };
  for (const prop of props) {
    assert.ok(validPlacement(ship, prop.x, prop.z, prop.turn));
    ship.props.push(prop);
  }
  const deck = buildUnionDeck(site, ship, sigil);
  for (const station of deckStations) {
    const x = station.place === 'vendor' ? -11.95 : station.place === 'map' ? 11.9 : station.x;
    const z = station.z === 0 ? 0 : 10;
    const yaw = Math.atan2(station.x - x, z - station.z);
    assert.equal(deckStation({ x, z, yaw }, deck)?.place, station.place);
  }
  for (let i = 0; i < deck.vertices.length; i++) {
    if (!Number.isFinite(deck.vertices[i])) assert.fail('Invalid fitting vertex at ' + i);
  }
  return deck;
}

for (const turn of [0, 1, 2, 3]) {
  test('Quarter turn ' + turn + ' keeps both seat anchors, collisions and the observation rail aligned', () => {
    const props = fittings.map((kind, index) => ({
      kind,
      id: index + 1,
      turn,
      by: 'host',
      x: 2 * (index % 5) - 5,
      z: index < 5 ? -3 : 3,
    }));
    const deck = furnish(props);
    for (const prop of props) {
      const { kind, id, x, z } = prop;
      assert.equal(clear(deck.city.blocks, x * 2, z * 2), kind === 'rug');
      const seats = deck.seats.filter((seat) => seat.key.startsWith(id + '/'));
      assert.equal(seats.length, kind === 'sofa' || kind === 'bench' ? 2 : 0);
      for (const seat of seats) {
        const center = seatedAt(seat);
        assert.equal(seat.yaw, (turn * Math.PI) / 2);
        assert.ok(clear(deck.city.blocks, seat.x, seat.z));
        assert.ok(Math.abs(Math.hypot(center.x - x * 2, center.z - z * 2) - 0.42) < 0.002);
      }
    }
    assert.equal(courtObstructed(deck.sight, 0, 9.5, 0, -17), false);
  });
}

test('Any single furnishing filling every tile leaves all four stations and the perimeter walk open', () => {
  for (const kind of fittings) {
    const props: Placement[] = [];
    for (let x = -6; x <= 6; x++)
      for (let z = -4; z <= 4; z++)
        if (x && z) props.push({ kind, id: props.length + 1, x, z, turn: props.length % 4, by: 'host' });
    const deck = furnish(props);
    assert.equal(props.length, 96);
    for (let n = 0; n < 320; n++) {
      const pos = dutyAt(0, n * 0.5);
      assert.ok(clear(deck.city.blocks, pos.x, pos.z), kind);
    }
  }
});

test('a turned banner shows its sigil and every preview fits between the title and tray', () => {
  const ship: Frigate = { foundry: 'Jovian', level: 1, paint: 0, light: 0, planet: 'raum', props: [] };
  const room = buildUnionDeck(site, ship, sigil);
  const preview = new FittingPreview();
  for (const kind of fittings) {
    for (let turn = 0; turn < 4; turn++) {
      const { camera, vertices } = preview.compose(room, ship, sigil, { kind, id: 0, x: -6, z: 4, turn });
      if (kind === 'banner') assert.ok(Math.abs(camera.front[turn % 2 ? 0 : 2]) > 0.4);
      let top = 1,
        bottom = 0;
      for (let i = 0; i < vertices.length; i += 12) {
        const offset = diff([vertices[i]!, vertices[i + 1]!, vertices[i + 2]!], camera.eye);
        const depth = dot(offset, camera.front);
        assert.ok(depth > 0);
        const y = 0.5 - dot(offset, camera.up) / (2 * depth * Math.tan(camera.fov / 2));
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      assert.ok(top >= 0.19 && bottom <= 0.75, [kind, turn, top, bottom].join(' '));
    }
  }
});

test('a fitting preview hides its old location locally and keeps the saved deck and seat map unchanged', () => {
  const ship: Frigate = {
    foundry: 'Crimson',
    level: 1,
    paint: 1,
    light: 3,
    planet: 'raum',
    props: [
      { kind: 'sofa', id: 1, x: -1, z: -1, turn: 0, by: 'pilot' },
      { kind: 'plant', id: 2, x: 1, z: 1, turn: 0, by: 'pilot' },
    ],
  };
  const snapshot = structuredClone(ship);
  const room = buildUnionDeck(site, ship, sigil);
  const preview = new FittingPreview();
  const draft = { kind: 'sofa' as const, id: 1, x: 2, z: 3, turn: 1 };
  const trial = preview.compose(room, ship, sigil, draft);
  assert.equal(room.seats.length, 2);
  assert.equal(trial.deck.seats.length, 0);
  assert.ok(trial.vertices.every(Number.isFinite));
  assert.ok(trial.vertices.length > 2000);
  const occupied = preview.compose(room, ship, sigil, { ...draft, x: 1, z: 1 });
  assert.equal(occupied.deck, room);
  assert.ok(occupied.vertices.length < trial.vertices.length);
  assert.deepEqual(snapshot, ship);
  preview.clear();
});

test('A room reconnect retains a seat and camera only while the registered layout allows that pose', () => {
  const prop = { kind: 'sofa' as const, id: 1, turn: 1, by: 'host', x: 2, z: 2 };
  const deck = furnish([prop]);
  const seat = deck.seats[0]!;
  const gaze = { x: seat.x, z: seat.z, yaw: -1.1, pitch: 0.3 };
  const recall = { ...gaze, seat: seat.yaw };
  const resumed = deckArrival(deck, recall);
  assert.equal(resumed.seated, seat);
  const visitor = { ...seat, walking: false };
  assert.deepEqual(passengerPose(visitor, deck.seats), { ...visitor, ...seatedAt(seat), gesture: 'sit' });
  const walking = { ...visitor, walking: true };
  assert.equal(passengerPose(walking, deck.seats), walking);
  assert.deepEqual(resumed.player, { ...gaze, bob: 0 });
  const empty = deckArrival(furnish([]), recall);
  assert.equal(empty.seated, undefined);
  assert.deepEqual(empty.player, resumed.player);
  // A sofa has now been installed where the commander was standing.
  assert.deepEqual(deckArrival(deck, { ...gaze, x: 4, z: 4 }), deckArrival(deck));
});
