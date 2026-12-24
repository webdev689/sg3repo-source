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
