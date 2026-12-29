import assert from 'node:assert/strict';
import { test } from 'node:test';
import { titles } from '../../../shared/crew/titles.ts';
import { INSIDE, PLATE, SEALS } from './sealArt.ts';
import { SEAL, sealPixels } from './sealShield.ts';

const [width, height] = SEAL;
const colorsIn = (data: ImageData['data']) => {
  const found = new Set<string>();
  for (let pixel = 0; pixel < data.length; pixel += 4)
    if (data[pixel + 3]) found.add([...data.slice(pixel, pixel + 3)].join());
  return found;
};

test('every title has an emblem that fills the plate inside its rim, and draws nothing over it', () => {
  assert.deepEqual([PLATE.length, Math.max(...PLATE.map((row) => row.length))], [height, width]);
  assert.deepEqual(
    Object.keys(SEALS).map(Number),
    titles.map(({ id }) => id).sort((one, other) => one - other),
  );
  for (const [id, rows] of Object.entries(SEALS)) {
    const inside = (x: number, y: number) => PLATE[y]?.[x] === '.';
    for (const [y, row] of rows.entries())
      for (const [x, pixel] of [...row].entries()) {
        const spot = [x + INSIDE.left, y + INSIDE.top] as const;
        assert.equal(pixel !== ' ', inside(...spot), `${id}: ${spot.join()}`);
      }
    const drawn = rows.join('').replaceAll(' ', '').length;
    assert.equal(drawn, PLATE.join('').split('.').length - 1, `${id}: no hole at the end of a row`);
  }
});

test('a seal is gold on its title’s cloth once earned and the same drawing in gunmetal before', () => {
  const pictures = new Set<string>();
  for (const title of titles) {
    const [earned, not] = [sealPixels(title, true), sealPixels(title, false)];
    pictures.add(earned.join());
    const shape = (data: ImageData['data']) => data.filter((_part, index) => index % 4 === 3);
    assert.deepEqual(shape(earned), shape(not));
    const [lit, unlit] = [colorsIn(earned), colorsIn(not)];
    for (const gold of ['245,197,128', '251,231,190']) assert.ok(lit.has(gold) && !unlit.has(gold), title.name);
    const ink = [1, 3, 5].map((from) => parseInt(title.ink.slice(from, from + 2), 16)).join();
    assert.ok(lit.has(ink) && !unlit.has(ink), `${title.name}: its own light`);
    // Every letter of the drawing has a color: a pixel with none would leave the page showing through.
    const solid = [...PLATE.join('')].filter((pixel) => pixel !== ' ').length;
    assert.equal(shape(earned).filter((part) => part === 255).length, solid, title.name);
  }
  assert.equal(pictures.size, titles.length);
});
