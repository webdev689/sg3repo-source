import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GRAVITY } from '../../../../generated/messages/ts/flight.ts';
import type { Host, Player, Volley } from '../run.ts';
import { setFrame, type Finger, type Frame } from './frame.ts';
import { damageFilm, feedback } from './feedback.ts';
import { steers, touchHud } from './touch.ts';
import { escape, lockAdvice } from './bulwark.ts';
import { confirmed, feetAt, injuries, rifleLanes, swipes } from './signals.ts';
import { fieldClock, relayGuard, ringOrder, ringRadius, ringZ, routeMarker, threatRange } from './guidance.ts';
import { edges, REF_SCREEN, screenOf } from './screen.ts';
import { lockBounds } from './warning.ts';

const player = { x: 0, y: 1.61, z: -60, yaw: 0, stam: 90, vx: 0, vz: 0 } as Player;

const rifleman = {
  kind: 'soldier',
  t: 0,
  hp: 3,
  x: 0,
  z: -80,
  age: 0.34,
  status: 'attack',
  wind: true,
  dealt: false,
  rifle: { class: 'light', aim: [0, 1.25, -60], suppressed: 0, reloading: false, charge: 0.5 },
} as Host;

test('the rifle cue closes on the firing bearing and drops when the pilot steps out of the burst', () => {
  const scene = { step: 'pad', host: [rifleman], p: player, dead: 0 } as const;
  const lanes = (p: Player) => rifleLanes({ ...scene, host: [rifleman], p });
  const front = lanes(player);
  assert.equal(front.length, 1);
  assert.equal(Math.abs(front[0]!.yaw), 0);
  assert.equal(front[0]!.progress, 0.5);
  assert.equal(front[0]!.firing, false);
  assert.equal(lanes({ ...player, yaw: Math.PI / 2 })[0]!.yaw, -Math.PI / 2);
  assert.equal(lanes({ ...player, x: 1.2 }).length, 0);
  assert.equal(lanes({ ...player, z: -58 }).length, 1);
  const fire = { ...rifleman, wind: false, age: 0.9, dealt: true };
  const paired = rifleLanes({ ...scene, step: 'siege', host: [rifleman, fire] });
  assert.equal(paired.length, 1);
  assert.equal(paired[0]!.firing, true);
  assert.equal(paired[0]!.progress, 1);
  assert.equal(
    rifleLanes({
      ...scene,
      p: { ...player, yaw: Math.PI },
      host: [
        { ...fire, x: 1 },
        { ...fire, x: -1 },
      ],
    }).length,
    1,
  );
  assert.deepEqual(
    swipes(player, [rifleman], () => false),
    [],
  );
});

test('suppression, interrupted sight, reload, death and Fletcher retire the attack cue immediately', () => {
  const scene = { step: 'pad' as const, host: [rifleman], p: player, dead: 0 };
  for (const change of [
    { hp: 0 },
    { t: -0.01 },
    { status: 'walk' as const },
    { wind: false },
    { rifle: { ...rifleman.rifle!, suppressed: 0.1 } },
    { rifle: { ...rifleman.rifle!, reloading: true } },
  ]) {
    assert.deepEqual(rifleLanes({ ...scene, host: [{ ...rifleman, ...change }] }), []);
  }
  assert.deepEqual(rifleLanes({ ...scene, dead: 1 }), []);
  assert.deepEqual(rifleLanes({ ...scene, step: 'strafe' }), []);
  assert.deepEqual(rifleLanes({ ...scene, step: 'breach' }), []);
});

test('the wrist and HUD wait for the full relay patrol without counting bodies', () => {
  const body = { ...rifleman, hp: 0, status: 'death' as const };
  assert.equal(relayGuard([body]), false);
  assert.equal(relayGuard([body, { ...rifleman, t: -0.2 }]), true);
  assert.equal(relayGuard([body, rifleman]), true);
});

test('hit confirmation follows the exact round even when the shoulder trail survives a later hit', () => {
  const boss = { kind: 'bulwark', echo: [{ born: 1, was: 16 }, null, null] } as unknown as Host;
  const event = { t: 1.1, hit: 1 - 5.2 * 0.1, host: [boss], hitKind: 'hit' as const };
  assert.equal(confirmed(event), 'weak');
  boss.shattered = 1;
  assert.equal(confirmed(event), 'break');
  assert.equal(confirmed({ ...event, t: event.t + 1 / 60 }), 'hit');
  assert.equal(confirmed({ ...event, hitKind: 'guard' }), 'guard');
  assert.equal(confirmed({ ...event, hitKind: 'kill' }), 'kill');
  assert.equal(confirmed({ ...event, hit: 0 }), '');
});

test('damage arcs rotate with the view, merge across the rear seam and exclude expired damage', () => {
  const event = {
    p: player,
    t: 2,
    hurt: 1,
    from: 0.5,
    incoming: [
      { born: 1, bearing: 0, loss: 55 },
      { born: 1.7, bearing: 3.1, loss: 4.4 },
      { born: 1.9, bearing: -3, loss: 6.2 },
      { born: 2, bearing: Math.PI / 2, loss: 7 },
    ],
  };
  const report = injuries(event);
  assert.equal(report.loss, 17.6);
  assert.equal(report.marks.length, 2);
  assert.equal(report.marks[0]!.yaw, -3);
  const turned = injuries({ ...event, p: { ...player, yaw: Math.PI / 2 } });
  assert.deepEqual(turned.marks[1], { yaw: 0, power: 1, loss: 7 });
  assert.deepEqual(injuries({ ...event, hurt: 0 }), { loss: 0, marks: [] });
});

test('a swipe predicts the first live blow from a bearing, respecting cover and enemy reach', () => {
  const bite = { kind: 'skitter', x: 0, z: -61, hp: 3, t: 8, age: 0.1, status: 'attack' } as Host;
  const urgent = { ...bite, age: 0.3 };
  const husk = { ...bite, kind: 'husk' as const, x: -2, z: -60 };
  const crowd = [bite, urgent, husk, { ...bite, x: 1.8, z: -60 }, { ...husk, z: -63 }];
  const cues = swipes(player, crowd, () => false);
  assert.equal(cues.length, 2);
  assert.equal(cues[0]!.progress, 0.3 / 0.45);
  assert.equal(cues[1]!.yaw, -Math.PI / 2);
  assert.equal(swipes(player, crowd, (enemy) => enemy.kind === 'husk').length, 1);
  for (const change of [{ age: 0.45 }, { dealt: true }, { hp: 0 }, { t: -0.01 }]) {
    assert.equal(swipes(player, [{ ...bite, ...change }], () => false).length, 0);
  }
});

const point = { x: 0, z: -60 };
const strike: Volley = { radius: 1.8, power: 13, start: 0, finish: 1.5, phase: 0, tracks: [[point, point]] };

test('the floor decal contains every lock and its outline, including zero-length strike discs', () => {
  const samples: Volley[] = [
    strike,
    {
      ...strike,
      tracks: [
        ...strike.tracks,
        [
          { x: 4, z: -66 },
          { x: -8, z: -61 },
        ],
      ],
    },
  ];
  for (const volley of samples) {
    const { x, z, size } = lockBounds(volley);
    for (const p of volley.tracks.flat()) {
      const r = volley.radius + 0.21;
      assert.ok(p.x - r >= x && p.x + r <= x + size);
      assert.ok(p.z - r >= z && p.z + r <= z + size);
    }
  }
});

test('the movement guide points away from the wall and avoids escaping one lane into another', () => {
  const wall = { x: 7.4, z: -60 };
  assert.equal(escape({ ...strike, tracks: [[wall, wall]] }, { ...player, ...wall }, 1, false), -Math.PI / 2);
  const cross: Volley = {
    ...strike,
    radius: 1,
    phase: 5,
    tracks: [
      [
        { x: 0, z: -64 },
        { x: 0, z: -56 },
      ],
      [
        { x: -4, z: -60 },
        { x: 4, z: -60 },
      ],
    ],
  };
  assert.equal(escape(cross, player, 1, false), 0.75 * Math.PI);
  assert.equal(escape({ ...cross, radius: 2 }, player, 1, false), null);
});

test('a sidestep cue requires enough time to move out of the strike at the current pace', () => {
  assert.equal(escape(strike, player, 0.6, false), Math.PI / 2);
  assert.equal(escape(strike, player, 0.6, true), null);
  assert.equal(escape(strike, player, 0.3, false), null);
  assert.equal(escape(strike, { ...player, vx: -3.95 }, 0.5, false), -Math.PI / 2);
});

test('the low wave calls for a jump that clears it and never promises a late or mistimed jump', () => {
  const wave = { ...strike, phase: 3 };
  const check = (seconds: number, motion: Partial<NonNullable<Player['motion']>>) =>
    lockAdvice(wave, { ...player, motion } as Player, wave.finish - seconds, 'JUMP');
  const deck = { kind: 'ground', height: 0, tick: 0, velocity: 0 } as const;
  assert.equal(check(0.62, deck).action, 'JUMP SOON');
  assert.equal(check(0.42, deck).action, 'JUMP');
  assert.equal(check(0.1, deck).action, 'JUMP');
  assert.equal(check(0.05, deck).action, 'MOVE');
  const start = { ...player, motion: { ...deck, kind: 'jump', tick: 15, velocity: 7 } } as Player;
  assert.ok(Math.abs(feetAt(start, 0.3) - 1.05) < 1e-8);
  const apex = { kind: 'jump', height: 1.05, tick: 33, velocity: 0 } as const;
  assert.equal(check(0.2, apex).safe, true);
  assert.equal(check(0.4, apex).action, 'MOVE');
});

test('a boost clears the wave and a bite until descent, including a ceiling interrupt', () => {
  const wave = { ...strike, phase: 3 };
  const skitter = { kind: 'skitter', t: 1, age: 0.25, status: 'attack', hp: 1, x: 0, z: -61 } as Host;
  const boost = (tick: number, height: number, velocity: number, clipped = false) =>
    ({ ...player, motion: { kind: 'boost', tick, height, velocity, clipped } }) as Player;
  const volley = (p: Player) => [lockAdvice(wave, p, 1.3, 'JUMP').safe, swipes(p, [skitter], () => false).length];
  assert.deepEqual(volley(boost(45, 1.75, 0)), [true, 0]);
  assert.deepEqual(volley(boost(66, 25.7 * (1.05 / 24), -3)), [false, 1]);
  assert.deepEqual(volley(boost(32, 1.21, -4.4, true)), [false, 1]);
  const airborne = boost(15, 1.05, 0);
  assert.ok(Math.abs(feetAt(airborne, 0.5) - 2.8) < 1e-8);
  assert.ok(Math.abs(feetAt(airborne, 1.05) - 1.05) < 1e-8);
  assert.ok(feetAt(airborne, 1.15) < 1.05);
});

test('the arc of a bite that lands as a jump ends shows for all of its windup, however high the floor is', () => {
  const slab = { x: 0, y: 27.9, z: 0, w: 8, h: 0.2, d: 8, yaw: 0, ceiling: true };
  const ground = (solids: object[], bridge = 25) => ({
    ...{ solids, stands: () => true },
    height: (_x: number, _z: number, from = Infinity) => (from < bridge ? 25 : bridge),
  });
  for (const [where, floor, world] of [
    ['the wreck’s level deck', 0, {}],
    ['a raised deck of the wreck', 2.4, { ramps: [{ x0: -9, x1: 9, z0: -9, z1: 9, y0: 2.4, y1: 2.4 }] }],
    ['a mission’s ground', 25, { field: ground([]) }],
    ['the upper floor of a house', 28, { field: ground([slab]) }],
    ['the ground under a bridge', 25, { field: ground([], 31) }],
  ] as const) {
    let arcs = 0;
    const ctx = new Proxy(
      {},
      {
        get: (_, name) => (_x: number, _y: number, radius: number) => void (name === 'arc' && radius === 58 && arcs++),
      },
    );
    for (let tick = 0; tick < 27; tick++) {
      // It is begun 0.35 s into a jump that lasts 0.6 s.
      const since = 0.35 + tick / 60 - 0.3;
      const height = floor + Math.max(0, 0.5 * GRAVITY * (0.3 * 0.3 - since * since));
      const motion = { height, kind: height > floor ? 'fall' : 'ground', velocity: -GRAVITY * since, tick: 21 + tick };
      const husk = { kind: 'husk', hp: 5, t: 3, x: 0, z: -1.2, lift: floor, age: tick / 60, status: 'attack' };
      const run = { t: 9, hurt: 0, hit: 0, cover: [], walls: [], ramps: [], craters: [], step: 'operation' };
      setFrame({
        ...{ ctx, prefs: {}, profile: {}, screen: REF_SCREEN, ...world },
        run: { ...run, ...world, host: [husk], p: { x: 0, y: height + 1.6, z: 0, yaw: 0, hp: 80, motion } },
      } as unknown as Frame);
      feedback();
    }
    // One of the two is the arc, and the other its track.
    assert.equal(arcs, 2 * 27, where);
  }
});

test('the rifle warning follows body height, spent rounds and partial magazines', () => {
  const count = (p: Player, burst: number, rounds: number) =>
    rifleLanes({
      step: 'pad',
      host: [{ ...rifleman, wind: burst === 0, dealt: burst > 0, rifle: { ...rifleman.rifle!, burst, rounds } }],
      p,
      dead: 0,
    })[0]?.remaining ?? 0;
  assert.equal(count(player, 0, 24), 3);
  assert.equal(count(player, 1, 23), 2);
  assert.equal(count(player, 2, 22), 1);
  assert.equal(count(player, 0, 1), 1);
  assert.equal(count(player, 1, 0), 0);
  assert.equal(count({ ...player, y: 3.2 }, 0, 3), 0);
  assert.equal(count({ ...player, y: 0.84 }, 0, 3), 0);
  assert.equal(count({ ...player, y: 1.12 }, 1, 2), 2);
  assert.equal(count({ ...player, y: 1.12 }, 2, 1), 0);
  assert.equal(count({ ...player, z: -56.95 }, 1, 2), 0);
});

test('the marksman threatens only his line, a long burst counts its last three and a raised blade its reach', () => {
  const scene = { step: 'pad' as const, dead: 0 };
  const lanes = (kind: 'heavy' | 'scout', p: Player) =>
    rifleLanes({ ...scene, p, host: [{ ...rifleman, rifle: { ...rifleman.rifle!, class: kind } }] });
  assert.equal(lanes('heavy', player)[0]!.remaining, 9);
  assert.equal(lanes('scout', player)[0]!.remaining, 1);
  assert.equal(lanes('heavy', { ...player, x: 0.7 }).length, 1);
  assert.equal(lanes('scout', { ...player, x: 0.7 }).length, 0);
  const blade = { ...rifleman, z: -62, rifle: { ...rifleman.rifle!, blade: true } };
  assert.deepEqual(rifleLanes({ ...scene, p: player, host: [blade] }), []);
  assert.equal(swipes(player, [blade], () => false)[0]!.progress, 0.34 / 0.85);
  assert.equal(swipes(player, [{ ...blade, z: -63 }], () => false).length, 0);
});

test('Fletcher hands off to the inner ring, distinct from the larger charging circle', () => {
  assert.equal(ringZ, -101);
  assert.equal(ringRadius('pad'), 3.45);
  assert.equal(ringRadius('strafe'), 2.38);
  assert.equal(ringOrder('strafe', 2.38), 'Return to the ring');
  assert.equal(ringOrder('strafe', 2.37), 'Hold at the ring');
  assert.deepEqual(fieldClock('siege', 0), { progress: 0, seconds: '23' });
  assert.deepEqual(fieldClock('siege', 10), { progress: 10 / 23, seconds: '13' });
  assert.deepEqual(fieldClock('strafe', 0), { progress: 0, seconds: '6.3' });
  assert.equal(fieldClock('strafe', 5.6).seconds, '0.7');
  assert.deepEqual(fieldClock('strafe', 6.3), { progress: 1, seconds: '0.1' });
});

test('a Shrike passing overhead keeps its true range until the pilot looks up', () => {
  const edge = edges(REF_SCREEN);
  const high = { x: 320, y: -38, depth: 3 };
  assert.equal(threatRange(edge, high, 3, 4), 5);
  assert.equal(threatRange(edge, high, 0, 4), 4);
  assert.equal(threatRange(edge, { ...high, y: 138 }, 3, 4), undefined);
  const behind = { ...high, depth: -2 };
  assert.equal(threatRange(edge, behind, 3, 4), 5);
  assert.equal(threatRange(edge, behind, 3), undefined);
  assert.equal(threatRange(edge, behind, 8), 8);
});

test('map pins clear pause, the radio, action buttons and weapon sights on phones and desktop', () => {
  for (const screen of [
    REF_SCREEN,
    screenOf({ width: 640, height: 360, ratio: 1 }),
    screenOf({ width: 2532, height: 1170, ratio: 3, safe: [0, 47, 21, 47] }),
    screenOf({ width: 2048, height: 1536, ratio: 2 }),
  ]) {
    const edge = edges(screen);
    for (const touch of [true, false])
      for (const radio of [true, false]) {
        const options = { touch, radio, armed: true, hostile: true };
        const right = routeMarker(edge, { depth: -1, x: 0, y: 0 }, Math.PI, options);
        assert.equal(right.off, true);
        assert.equal(right.x, 736 + edge.r);
        if (touch) assert.ok(right.y - 8 > 97 + edge.t);
        for (let x = 0; x < edge.w; x += 3)
          for (const y of [0, 100, 183, 216, edge.h]) {
            const m = routeMarker(edge, { depth: 1, x, y }, x - edge.w / 2, options);
            const top = m.y - 9,
              bottom = m.y + (touch ? 9 : 25);
            assert.ok(m.left >= edge.l && m.right <= 768 + edge.r);
            if (m.right > 384 + edge.x - 74 && m.left < 384 + edge.x + 74) assert.ok(bottom < 216 + edge.y - 74);
            if (!touch) continue;
            if (radio && m.right > 155 + edge.x && m.left < 613 + edge.x) assert.ok(top > 121 + edge.t);
            if (m.right > 715 + edge.r) assert.ok(top > 97 + edge.t);
            if (m.right > 652 + edge.r && m.left < 706 + edge.r) assert.ok(top > 100 + edge.t);
            if (m.right > 551 + edge.r && m.left < 676 + edge.r) assert.ok(bottom <= 163 + edge.b);
          }
      }
  }
});

// Exercise both actual HUD passes with a recording pen. Apply translation to the status
// text so tests catch a plate returning to the row drawn over by the squad.
function drawHits(
  state: Record<string, unknown>,
  prefs: Record<string, unknown> = {},
  screen = REF_SCREEN,
  drill = false,
  move?: Finger,
) {
  let x = 0,
    y = 0;
  const stack: [number, number, number][] = [];
  const labels: { value: string; x: number; y: number }[] = [];
  const arcs: { x: number; y: number; radius: number; span: number; alpha: number }[] = [];
  const films: number[] = [];
  const gradient = { addColorStop() {} };
  const ctx = {
    globalAlpha: 1,
    save() {
      stack.push([x, y, this.globalAlpha]);
    },
    restore() {
      [x, y, this.globalAlpha] = stack.pop()!;
    },
    translate(dx: number, dy: number) {
      x += dx;
      y += dy;
    },
    scale() {},
    rotate() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    stroke() {},
    fill() {},
    createRadialGradient: () => gradient,
    createLinearGradient: () => gradient,
    fillRect(_a: number, _b: number, w: number, h: number) {
      if (w === 1 && h === 1) films.push(this.globalAlpha);
    },
    fillText(value: string, dx: number, dy: number) {
      labels.push({ value, x: x + dx, y: y + dy });
    },
    arc(dx: number, dy: number, radius: number, from: number, to: number) {
      arcs.push({ x: x + dx, y: y + dy, radius, span: to - from, alpha: this.globalAlpha });
    },
  };
  const run = { step: 'breach', host: [], t: 4, p: { ...player, hp: 75 }, aim: 1, hurt: 0, ...state };
  const touches = new Map(move ? [[1, move]] : []);
  setFrame({ ctx, screen, run, prefs, profile: { drill }, touches, touchMode: !!move } as unknown as Frame);
  damageFilm();
  feedback();
  assert.deepEqual(stack, []);
  return { labels, arcs, films };
}

test('a large hit and a burst on one bearing get a wider arc and a longer hold, measured against full health', () => {
  const read = (hits: number[], maxHp = 100, age = 0.45) =>
    drawHits({
      hurt: 1 - 1.54 * age,
      soldier: { maxHp, low: false },
      incoming: hits.map((loss, i) => ({ bearing: 0.1 * i, born: 4 - age - (hits.length - i - 1) * 0.05, loss })),
    });
  const graze = read([7]);
  const slam = read([30]);
  const burst = read([10, 12, 8]);
  assert.ok(slam.arcs[0]!.span > graze.arcs[0]!.span);
  assert.ok(slam.arcs[0]!.alpha > graze.arcs[0]!.alpha);
  assert.deepEqual(burst.arcs, slam.arcs);
  assert.deepEqual(
    burst.labels.map((label) => label.value),
    ['−30 HP'],
  );
  assert.deepEqual(read([15], 100).arcs, read([18], 120).arcs);
  assert.deepEqual(read([30], 100, 0.66).arcs, []);
  const { marks } = injuries({
    from: null,
    p: player,
    t: 4,
    hurt: 1,
    incoming: [
      { bearing: 0, born: 4, loss: 7 },
      { bearing: 1, born: 4, loss: 23 },
      { bearing: 1, born: 4.2, loss: 65 },
      { bearing: 2, born: 4, loss: 0 },
    ],
  });
  assert.deepEqual(
    marks.map((m) => m.loss),
    [7, 23],
  );
});

test('low health stays visible without animation or flash, clear of the squad and the blast arrow even in ADS', () => {
  const prefs = { steady: true, damageFlash: 0, hitMarkers: false, damageNumbers: false };
  const injury = { hurt: 1, incoming: [{ bearing: 0, born: 4, loss: 31 }] };
  const low = { p: { ...player, hp: 38 }, soldier: { maxHp: 110, low: true } };
  assert.deepEqual(drawHits(injury, prefs).films, []);
  assert.ok(drawHits(injury).films[0]! > drawHits(injury, { steady: true }).films[0]!);
  for (const screen of [
    REF_SCREEN,
    screenOf({ width: 2532, height: 1170, ratio: 3, safe: [0, 47, 21, 47] }),
    screenOf({ width: 2048, height: 1536, ratio: 2 }),
    screenOf({ width: 3440, height: 1440, ratio: 1 }),
  ]) {
    const edge = edges(screen);
    const hit = drawHits({ ...injury, ...low }, prefs, screen);
    const held = drawHits(low, prefs, screen);
    assert.deepEqual(hit.films, held.films);
    assert.deepEqual(
      hit.labels.map((l) => l.value),
      ['LOW HP', '−31 HP'],
    );
    assert.deepEqual(held.labels, hit.labels.slice(0, 1));
    assert.deepEqual(held.arcs, []);
    for (const label of hit.labels) {
      const left = label.x - (label.value === 'LOW HP' ? 18 : 30);
      assert.ok(left > edge.l + 223);
      assert.ok(left + 59 < 384 + edge.x - 90);
    }
    const fading = drawHits({ ...low, ...injury, t: 4.55, hurt: 0.153 }, prefs, screen);
    assert.deepEqual(
      hit.arcs.map((a) => a.radius),
      fading.arcs.map((a) => a.radius),
    );
    assert.ok(hit.arcs.every((a) => a.radius >= 42 && a.radius <= 46));
  }
  assert.deepEqual(drawHits({ p: { ...player, hp: 35 } }).labels, []);
  assert.deepEqual(
    drawHits({ p: { ...player, hp: 34 } }).labels.map((l) => l.value),
    ['LOW HP'],
  );
});

test('both health plates clear the floating stick throughout a drag and stay together as the loss fades', () => {
  const low = { step: 'operation', p: { ...player, hp: 23 }, ammo: {} };
  const hit = { ...low, hurt: 1, incoming: [{ bearing: 0, born: 4, loss: 15 }] };
  for (const screen of [
    REF_SCREEN,
    screenOf({ width: 2532, height: 1170, ratio: 3, safe: [0, 47, 21, 47] }),
    screenOf({ width: 2048, height: 1536, ratio: 2 }),
    screenOf({ width: 3440, height: 1440, ratio: 1 }),
  ]) {
    const e = edges(screen);
    const normal = drawHits(hit, {}, screen).labels;
    const x = 261 + e.x;
    for (const y of [196 + e.y, 236 + e.y, 260 + e.y, 305 + e.y]) {
      const finger = { k: 'move', x, y, u: x, v: y };
      const held = drawHits(low, {}, screen, false, finger).labels;
      assert.ok(steers(x));
      for (const dy of [-60, 0, 60]) {
        const { labels, arcs } = drawHits(hit, {}, screen, false, { ...finger, v: y + dy });
        assert.deepEqual(labels.slice(0, 1), held);
        assert.equal(labels[1]!.y - labels[0]!.y, 22);
        assert.equal(labels[0]!.x, normal[0]!.x);
        const start = arcs.length;
        touchHud();
        const stick = arcs.slice(start, start + 2);
        assert.equal(stick[0]!.x, x);
        for (const disk of stick) {
          assert.ok(disk.y + disk.radius < labels[0]!.y - 13 || disk.y - disk.radius > labels[1]!.y + 6);
        }
      }
    }
    const thumb = { k: 'move', x: 80 + e.l, y: 269 + e.b, u: 105 + e.l, v: 240 + e.b };
    assert.deepEqual(drawHits(hit, {}, screen, false, thumb).labels, normal);
  }
});

test('a handoff, drill or protected stage cannot keep warning about a previous injury', () => {
  const hit = { p: { ...player, hp: 11 }, hurt: 1, incoming: [{ bearing: 0, born: 4, loss: 20 }] };
  const empty = { labels: [], arcs: [], films: [] };
  for (const next of [
    { dead: 1 },
    { paused: true },
    { squad: { fall: {} } },
    { step: 'search' },
    { step: 'wake' },
    { p: { hp: 0 } },
  ])
    assert.deepEqual(drawHits({ ...hit, ...next }), empty);
  assert.deepEqual(drawHits(hit, {}, REF_SCREEN, true), empty);
  const ride = drawHits({ ...hit, step: 'operation', ride: { id: 1 } });
  assert.deepEqual(
    ride.labels.map((l) => l.value),
    ['−20%'],
  );
});
