import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boostIcon, ordnance, ordnanceIcon, pieceOf } from './ordnance.ts';
import { drawOrdnanceEmblem, EMBLEM_WIDTH, EMBLEM_HEIGHT, emblemOf } from './ordnanceEmblems.ts';
import { painter } from './portrait/painter.ts';

const dim = '#765432';
const choices = [...ordnance, pieceOf(3)!];

function badge(id: string, tint: string, small = false, gauge = false) {
  const width = small ? 16 : EMBLEM_WIDTH,
    height = small ? 14 : EMBLEM_HEIGHT;
  const pixels = Array<string>(width * height).fill('');
  function rect(x: number, y: number, w: number, h: number, ink: string) {
    assert.match(ink, /^#[\da-f]{6}$/i);
    assert.ok([x, y, w, h].every(Number.isInteger), id);
    assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= width && y + h <= height, id);
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) {
        assert.equal(pixels[j * width + i], '', id);
        pixels[j * width + i] = ink;
      }
  }
  if (small) {
    const pen = painter(
      {
        rect(x, y, w, h, ink) {
          rect(x - 21, y - 13, w, h, ink);
        },
        icon() {
          assert.fail('A badge must draw before the mission assets arrive.');
        },
      },
      { glyphs: {} },
    );
    if (gauge) boostIcon(pen, 21, 13, tint);
    else ordnanceIcon(pen, id, 21, 13, tint);
  } else {
    const ctx = {
      fillStyle: '',
      fillRect(x: number, y: number, w: number, h: number) {
        rect(x, y, w, h, this.fillStyle);
      },
    };
    assert.equal(
      drawOrdnanceEmblem(ctx, id, tint),
      choices.some((piece) => piece.id === id),
    );
  }
  return pixels;
}

for (const small of [false, true]) {
  test(`Every ${small ? 'watch' : 'desk'} icon reads by silhouette with colour disabled and takes its live tint`, () => {
    const silhouettes = new Set<string>();
    for (const { id, tint } of choices) {
      const normal = badge(id, tint, small);
      const muted = badge(id, dim, small);
      assert.ok(muted.includes(dim), id);
      assert.deepEqual(
        muted.map((ink) => (ink === dim ? tint : ink)),
        normal,
        id,
      );
      assert.ok(new Set(normal.filter(Boolean)).size >= 5, id);
      const outline = normal.map((ink) => (ink ? '#' : '.')).join('');
      assert.ok(!silhouettes.has(outline), id);
      silhouettes.add(outline);
    }
    for (const id of ['', 'unknown', 'constructor', '__proto__']) assert.ok(!badge(id, dim, small).some(Boolean));
  });
}

test('The Boost gauge and the watch agree and the thrust animation meets both nozzles', () => {
  const gauge = badge('boost', dim, true, true);
  assert.deepEqual(gauge, badge('boost', dim, true));
  for (const x of [2, 13]) assert.equal(gauge[9 * 16 + x], dim);
});

test('Field supplies retain the medical cross at both sizes', () => {
  for (const small of [false, true]) {
    const supply = badge('supply', dim, small);
    const width = small ? 16 : EMBLEM_WIDTH;
    const centre = small ? 8 * width + 8 : 27 * width + 27;
    const step = small ? 2 : 5;
    for (const column of [-step, 0, step])
      for (const row of [-step, 0, step]) {
        assert.equal(supply[centre + column + row * width] === dim, column === 0 || row === 0);
      }
  }
});

test('The pack has four lit refill cells as worn on the soldier’s back', () => {
  for (const small of [false, true]) {
    const plate = badge('pack', dim, small);
    const width = small ? 16 : EMBLEM_WIDTH;
    const lit = plate.flatMap((ink, i) => (ink === dim ? [i] : []));
    // Look for two separate columns in each of two separate rows of lamps.
    const rows = [...new Set(lit.map((i) => Math.floor(i / width)))];
    assert.equal(rows.filter((y) => !rows.includes(y - 1)).length, 2);
    for (const y of rows) {
      const strip = plate.slice(y * width, (y + 1) * width);
      assert.equal(strip.filter((ink, x) => ink === dim && strip[x - 1] !== dim).length, 2);
    }
  }
});

test('The unarmed Panther carries the field supply cross in place of the roof gun', () => {
  const green = pieceOf(2)!.tint;
  for (const small of [false, true]) {
    const carrier = badge('pantherSupply', dim, small);
    const armed = badge('panther', dim, small);
    const width = small ? 16 : EMBLEM_WIDTH;
    const centre = small ? 3 * width + 2 : 10 * width + 12;
    const step = small ? 1 : 2;
    for (const row of [-step, 0, step])
      for (const column of [-step, 0, step]) {
        const pixel = centre + row * width + column;
        assert.equal(carrier[pixel] === green, column === 0 || row === 0);
        assert.notEqual(armed[pixel], green);
      }
    const muzzle = small ? width + 15 : 8 * width + 48;
    assert.equal(carrier[muzzle], '');
    assert.ok(armed[muzzle]);
  }
});

test('Meerkats share a running gear silhouette but have three different gun profiles on the watch', () => {
  const auto = badge('meerkatAuto', dim, true);
  const cannon = badge('meerkatCannon', dim, true);
  const launcher = badge('meerkatLauncher', dim, true);
  for (const other of [cannon, launcher]) assert.deepEqual(other.slice(6 * 16), auto.slice(6 * 16));
  // Dotted ejected brass, a deep muzzle brake and an upward shot respectively.
  for (const x of [9, 11, 13]) {
    assert.equal(auto[16 + x], dim);
    assert.equal(cannon[16 + x], '');
  }
  const front = (pixels: string[]) => pixels.slice(0, 6 * 16).filter((ink, i) => ink && i % 16 === 15).length;
  assert.ok(front(cannon) > front(auto));
  assert.ok(launcher[15]);
  assert.equal(auto[15], '');
  assert.equal(cannon[15], '');
});

test('Both of the Fletcher’s guns leave three distinct streaks at each size', () => {
  for (const small of [false, true]) {
    const jet = badge('strafe', dim, small);
    const width = small ? 16 : EMBLEM_WIDTH;
    const first = small ? 8 : 26;
    for (const x of small ? [3, 11] : [13, 38]) {
      const rounds = jet.filter((_ink, i) => i >= first * width && i % width === x);
      assert.equal(rounds.filter((ink, y) => ink === dim && rounds[y - 1] !== dim).length, 3);
    }
  }
});

test('Each repeated draw reuses its own cached runs at either size', () => {
  for (const { id } of choices) {
    const small = emblemOf(id, 'small');
    const full = emblemOf(id, 'full');
    assert.ok(small && full && small.length < full.length, id);
    assert.equal(emblemOf(id, 'small'), small, id);
    assert.equal(emblemOf(id, 'full'), full, id);
  }
});
