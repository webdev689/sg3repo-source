import assert from 'node:assert/strict';
import { test } from 'node:test';
import { panels, relayColors } from '../../platform/relay.ts';
import { drawSolRelay } from './pixels.ts';
import { type Group, joinedDeck, relaySign, shown, VERTEX_BYTES } from './frame.ts';
import { deckPieces } from './hangarPieces.ts';
import { HANGAR } from './kit.ts';
import { RELAY_WALL, relayWall } from './relayWall.ts';
import { built } from './fittings.ts';
import { tiersOf } from '../../platform/vesselModules.ts';

test('the illuminated relay sits inside the service cabinet footprint on every vessel and matches its operable plane', () => {
  const tiles = new Proxy({}, { get: () => ({ x: 0, y: 0, w: 64, h: 64 }) });
  const atlas = { size: [64, 64], tiles };
  const fitted = deckPieces.filter((piece) => piece === relayWall);
  assert.equal(fitted.length, 1);
  const { groups, buffer } = built({ groups: [] as Group[], buffer: new ArrayBuffer(0), atlas }, fitted, HANGAR);
  const group = groups[0]!;
  assert.equal(group.zone, 'passage');
  for (let fit = 0; fit < 64; fit++) assert.ok(shown(group, tiersOf(fit)));
  const { x, low, high, fore, aft } = RELAY_WALL;
  const mesh = new DataView(buffer);
  let screen = 0;
  for (let offset = 0; offset < buffer.byteLength; offset += VERTEX_BYTES) {
    const lateral = mesh.getFloat32(offset, true),
      y = mesh.getFloat32(offset + 4, true),
      z = mesh.getFloat32(offset + 8, true);
    assert.ok(lateral >= 1.676 && lateral <= 1.904 && z > -4.52 && z < -2.45);
    if (Math.abs(lateral - x) > 1e-6) continue;
    assert.equal(mesh.getUint8(offset + 19), 255);
    assert.ok(Math.min(Math.abs(y - low), Math.abs(y - high)) < 1e-6);
    assert.ok(Math.min(Math.abs(z - fore), Math.abs(z - aft)) < 1e-6);
    screen++;
  }
  assert.equal(screen, 6);
});

test('the four signs keep distinct silhouettes and shared colours inside the real relay tile', () => {
  const { w, h } = relaySign;
  const sky = { x: 2, y: 2, w: 768, h: 320 };
  const { tiles } = joinedDeck({ groups: [], atlas: { tiles: { sky } } }).atlas;
  const range = tiles['litRange']!;
  const relay = tiles['litSolRelay']!;
  assert.ok(relay.y >= range.y + range.h + 8);
  assert.ok(relay.x + w <= sky.x + sky.w && relay.y + h <= sky.y + sky.h);
  const raster = new Array<string>(w * h).fill('');
  const ink = {
    fillStyle: '',
    fillRect(x: number, y: number, width: number, height: number) {
      assert.ok(x >= 0 && y >= 0 && x + width <= w && y + height <= h);
      for (let j = y; j < y + height; j++) raster.fill(this.fillStyle, j * w + x, j * w + x + width);
    },
  };
  drawSolRelay(ink as unknown as OffscreenCanvasRenderingContext2D, w, h);
  const marks = panels.map((_panel, i) => {
    const accent = relayColors[i]!;
    const x = 13 + (i % 2) * 139,
      y = 56 + Math.floor(i / 2) * 49;
    let mask = '';
    for (let j = y; j < y + 34; j++)
      mask += raster
        .slice(j * w + x, j * w + x + 32)
        .map((value) => (value === accent ? '1' : '0'))
        .join('');
    assert.ok(mask.includes('1'));
    return mask;
  });
  assert.equal(new Set(marks).size, 4);
});
