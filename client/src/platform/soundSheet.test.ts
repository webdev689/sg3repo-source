import assert from 'node:assert/strict';
import { test } from 'node:test';
import { builtSheet } from '../../../vite.config.ts';
import sheet from './sounds.json' with { type: 'json' };

test('the built game has every row of the sound sheet, whole but for its notes to the tools', () => {
  const built = JSON.parse(builtSheet(JSON.stringify(sheet))) as typeof sheet;
  const notes = ['use', 'heard', 'hits', 'lasts', 'waits'];
  const plain = (rows: object) =>
    Object.entries(rows).map(([name, row]: [string, object]) => [
      name,
      Object.fromEntries(Object.entries(row).filter(([field]) => !notes.includes(field))),
    ]);
  assert.deepEqual(Object.keys(built), Object.keys(sheet));
  assert.deepEqual(Object.keys(built.sounds), Object.keys(sheet.sounds));
  const tables = ({ sounds, recorded, music, rooms }: typeof sheet) => [
    ...Object.values(sounds),
    recorded,
    music,
    rooms,
  ];
  assert.deepEqual(tables(built).map(Object.entries<object>), tables(sheet).map(plain));
});

test('a sound may take the name of a note', () => {
  const steps = { use: { use: 'A step', level: 1, hits: 2 }, hits: { use: 'A hit', level: 3 } };
  assert.deepEqual(JSON.parse(builtSheet(JSON.stringify({ sounds: { steps } }))), {
    sounds: { steps: { use: { level: 1 }, hits: { level: 3 } } },
  });
});
