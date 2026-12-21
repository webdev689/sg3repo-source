import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitWrist, mount } from './wristMount.ts';

function pixels(width: number, height: number) {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

test('the single strap has solid support past both ends of the square case', () => {
  // Opaque runs of the registered cell at 5 px intervals. Include the
  // narrowing at the wrist and the flare into the palm.
  const contour = [
    [90, 115],
    [86, 112],
    [82, 108],
    [79, 104],
    [75, 101],
    [72, 97],
    [68, 93],
    [65, 89],
    [63, 86],
    [60, 80],
    [53, 75],
    [45, 72],
    [39, 70],
  ] as const;
  const arm = pixels(260, 246);
  for (let x = 125; x < 185; x++) {
    const i = Math.floor((x - 125) / 5);
    const edge = (j: 0 | 1) => Math.round(contour[i]![j] + ((contour[i + 1]![j] - contour[i]![j]) * (x % 5)) / 5);
    for (let y = edge(0); y <= edge(1); y++) arm.data[4 * (y * arm.width + x) + 3] = 255;
  }
  const result = pixels(mount.width, mount.height);
  fitWrist(arm, result, undefined);
  // Include the crown, the case back and the exposed webbing on each side.
  for (let x = -13; x <= 13; x++) {
    const extent = Math.abs(x) <= 8 ? 14 : 11;
    for (let y = -extent; y <= extent; y++)
      assert.equal(result.data[((y + mount.y) * mount.width + mount.x + x) * 4 + 3], 255, `gap at ${x},${y}`);
  }
});

test('the forearm and metacarpals stay centred on the same axis through the cuff', () => {
  const arm = pixels(260, 246);
  arm.data.fill(255);
  for (const skin of [Array<number>(17).fill(0xffffffff), undefined]) {
    const result = pixels(mount.width, mount.height);
    fitWrist(arm, result, skin);
    const visible = (x: number, y: number) => result.data[((mount.y + y) * mount.width + mount.x + x) * 4 + 3] !== 0;
    for (let x = -mount.x; x <= 35; x++) {
      let upper = 0,
        lower = 0;
      while (upper < mount.y && visible(x, -upper)) upper++;
      while (lower < mount.y && visible(x, lower)) lower++;
      assert.ok(upper >= 13 && lower >= 13);
      assert.ok(Math.abs(upper - lower) < 4, `off-axis at ${x}`);
    }
    // The tucked fingers turn under the knuckles. The back of the hand
    // continues straight past the band, clear of the old grenade-grip gap.
    for (let x = 21; x <= 63; x++) assert.ok(visible(x, 0));
  }
});

test('the checking pose belongs to the selected arm and leaves the source untouched', () => {
  const arm = pixels(260, 246);
  arm.data.fill(137);
  const result = pixels(mount.width, mount.height);
  const pixel = (x: number) => result.data[(mount.y * mount.width + mount.x + x) * 4];
  for (const shade of [71, 192]) {
    fitWrist(arm, result, Array<number>(17).fill(0xff000000 + shade));
    assert.equal(pixel(-35), 137);
    assert.equal(pixel(45), shade);
  }
  assert.ok(arm.data.every((x) => x === 137));
});
