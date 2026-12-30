import assert from 'node:assert/strict';
import { test } from 'node:test';
import { roomLines } from './roomLines.ts';

test("the mission's line shows only while the campaign's room has nothing to say", () => {
  const said: unknown[] = [];
  const lines = roomLines((line) => void said.push(line));
  lines.mission(null);
  lines.mission('rejoining');
  lines.mission('rejoining');
  lines.campaign('crowded');
  lines.mission('roomFull');
  lines.campaign(null);
  lines.mission(null);
  assert.deepEqual(said, ['rejoining', 'crowded', 'roomFull', null]);
});

test('a squad disagreement survives a welcome before the next frame and yields to campaign failures', () => {
  const said: unknown[] = [];
  const lines = roomLines((line) => void said.push(line));
  lines.campaign('crowded');
  lines.disagreed();
  lines.mission(null);
  lines.frame(10, true);
  assert.deepEqual(said, ['crowded']);
  lines.campaign(null);
  lines.frame(2, true);
  lines.mission('disagreed');
  lines.mission(null);
  assert.deepEqual(said, ['crowded', 'disagreed']);
  lines.frame(1, true);
  assert.deepEqual(said, ['crowded', 'disagreed', null]);
  lines.disagreed();
  lines.frame(0, false);
  assert.deepEqual(said.slice(-2), ['disagreed', null]);
});
