import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GroundChart } from '../mission/operations/groundChart.ts';
import { REF_SCREEN, screenOf } from '../mission/scene/screen.ts';
import type { DirectorState } from '../rules/director.ts';
import { DirectorView, drawDirector } from './directorView.ts';

type Pen = OffscreenCanvasRenderingContext2D;
const chart = { picture: {}, west: 100, north: -300, metres: 800 } as GroundChart;
const group = {
  id: 8,
  order: 'patrol',
  count: 3,
  alert: true,
  fromX: 100,
  fromZ: -300,
  x: 500,
  z: 100,
  toX: 700,
  toZ: -100,
};
const status: DirectorState = {
  active: 47,
  limit: 48,
  groups: [
    { ...group, tier: 'live' },
    { ...group, id: 10, x: 800, tier: 'distant', alert: false },
    { ...group, id: 11, z: -220, tier: 'strategic', alert: false },
  ],
  regions: [
    { x: 110, z: 120, control: 'Alerted', strength: 9, reserve: 12 },
    { x: 450, z: 360, control: 'Cleared', strength: 0, reserve: 0 },
  ],
  pressure: [
    { seat: 0, x: 150, z: 0, value: 5 },
    { seat: 1, x: 154, z: 2, value: 5 },
    { seat: 2, x: 149, z: -3, value: 5 },
    { seat: 3, x: 820, z: -120, value: 8.2 },
  ],
};

function strokes() {
  const images: [unknown, number, number, number, number][] = [];
  const labels: string[] = [];
  const locations = new Map<string, [number, number]>();
  const positions: number[][] = [];
  const routes: number[][] = [];
  const ctx = new Proxy(
    {
      drawImage: (image: unknown, ...coords: number[]) =>
        images.push([image, ...(coords.slice(-4) as [number, number, number, number])]),
      translate: (...args: number[]) => positions.push(args),
      lineTo: (...args: number[]) => images.length && routes.push(args),
      fillText: (name: string, x: number, y: number) => {
        locations.set(name, [x, y]);
        labels.push(name);
      },
    },
    { get: (obj, key) => (Reflect.get(obj, key) as unknown) ?? (() => {}) },
  ) as unknown as Pen;
  return { ctx, images, labels, locations, positions, routes };
}

test('director plots true chart coordinates for every tier, group goals, region control, cap and seat wait', () => {
  const { ctx, images, labels, positions, routes } = strokes();
  drawDirector(ctx, chart, status);
  assert.equal(images.length, 1);
  const [picture, x, y, size] = images[0]!;
  assert.equal(picture, chart.picture);
  assert.deepEqual(positions.slice(0, 3), [
    [x + size / 2, y + size / 2],
    [x + size * 0.875, y + size / 2],
    [x + size / 2, y + size / 10],
  ]);
  assert.deepEqual(routes.slice(0, 2), [
    [x + size / 2, y + size / 2],
    [x + size * 0.75, y + size / 4],
  ]);
  for (const text of [
    'live',
    'distant',
    'strategic',
    'A',
    'C',
    '47 / 48',
    '9 / 12',
    '1·2·3',
    '4',
    'P4 9s',
    '#8 patrol',
    '500,100  →  700,-100 m',
  ])
    assert.ok(labels.includes(text), text);
  assert.equal(labels[labels.indexOf('alert') + 1], '1');
  labels.length = 0;
  drawDirector(ctx, chart, status, 3);
  assert.ok(labels.includes('#11 patrol'));
  labels.length = 0;
  drawDirector(ctx, chart, { ...status, active: 48, groups: [], pressure: [], regions: [] });
  assert.ok(labels.includes('48 / 48'));
  assert.equal(labels.includes('#8 patrol'), false);
  assert.equal(labels.includes('P4 9s'), false);
});

test('stacked commanders and collocated group IDs stay legible at the map edge in either layout', () => {
  for (const compact of [true, false]) {
    const { ctx, images, locations } = strokes();
    const pressure = [3, 0, 2, 1].map((seat) => ({ seat, x: seat < 2 ? 102 : 169, z: -300, value: 8 }));
    const groups = [89, 90].map((id) => ({ ...group, id, tier: 'live' as const, x: 102, z: -300 }));
    drawDirector(ctx, chart, { ...status, pressure, groups }, 0, compact);
    const [, left, top, side] = images[0]!;
    const occupied: [number, number, number][] = [];
    for (const [name, half] of [
      ['1·2·3·4', 20],
      ['89', 9],
      ['90', 9],
    ] as const) {
      const position = locations.get(name);
      assert.ok(position, name);
      const [x, y] = position;
      assert.ok(x >= left + half && x <= left + side - half && y >= top + 5 && y <= top + side - 5);
      for (const [otherX, otherY, otherHalf] of occupied)
        assert.ok(Math.abs(otherX - x) >= half + otherHalf || Math.abs(otherY - y) >= 10);
      occupied.push([x, y, half]);
    }
  }
});

test('no chart or callback on a release or closed deployment, one canvas, two surveys a second and no stale frame on rewind', (t) => {
  const previous = globalThis.OffscreenCanvas;
  t.after(() => {
    globalThis.OffscreenCanvas = previous;
  });
  let made = 0;
  globalThis.OffscreenCanvas = class {
    getContext = (kind: string) => {
      assert.equal(kind, '2d');
      made++;
      return strokes().ctx;
    };
  } as unknown as typeof OffscreenCanvas;
  let reads = 0,
    charts = 0;
  let result: DirectorState | null = status;
  const source = {
    play: {
      director: () => {
        reads++;
        return result;
      },
    },
    field: {
      get chart() {
        charts++;
        return chart;
      },
    },
  };
  const panel = new DirectorView();
  const { ctx, images } = strokes();
  panel.draw({ ...source, play: {} }, 20, ctx, REF_SCREEN, false);
  panel.draw(source, undefined, ctx, REF_SCREEN, false);
  panel.draw(undefined, 0, ctx, REF_SCREEN, false);
  assert.deepEqual([reads, charts, made, images.length], [0, 0, 0, 0]);
  for (let i = 0; i < 60; i++) panel.draw(source, i / 60, ctx, REF_SCREEN, false);
  assert.deepEqual([reads, charts, made, images.length], [2, 2, 1, 60]);
  result = null;
  // Rewind inside the last survey interval. A retry must drop old positions immediately.
  panel.draw(source, 0.75, ctx, REF_SCREEN, false);
  panel.draw(source, 0.8, ctx, REF_SCREEN, false);
  assert.deepEqual([reads, charts, made, images.length], [3, 2, 1, 60]);
  result = status;
  panel.draw({ ...source, play: { ...source.play } }, 0.8, ctx, REF_SCREEN, false);
  assert.deepEqual([reads, charts, made, images.length], [4, 3, 1, 61]);
  for (const [width, height] of [
    [812, 375],
    [1024, 768],
    [1440, 900],
    [2560, 1080],
  ] as const) {
    const view = screenOf({ width, height, ratio: 1, safe: [4, 28, 12, 32] });
    for (const touch of [false, true]) {
      panel.draw(source, 1, ctx, view, touch);
      const [, x, y, w, h] = images.at(-1)!;
      assert.ok(x >= view.safe[3] && y >= view.safe[0] && x + w < view.width / 2);
      assert.ok(y + h < view.height - view.safe[2] - (touch ? 206 : 0));
    }
  }
  assert.equal(made, 1);
});
