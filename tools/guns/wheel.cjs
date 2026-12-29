// node tools/guns/wheel.cjs <stage>    (uses the kit's Mesa renderer)
// Fit the same hands that hold a rifle around the v13 Panther rim. Save the visible
// skin and steel alone. In the mission the original wheel still turns behind them.
'use strict';
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

// Run the workbench's hand renderer with the approved supersampling and colour ramps.
function draw({ w, h, f, frames, turn, rim, center, wheel }, render) {
  const settings = { w, h, ss: 3, cols: 1, lines: 1 };
  // Less sky reaches the skin inside the cab. Keep the kit's key direction,
  // raising local relief on pad edges and knuckles before palette reduction.
  const light = Object.assign([...LOOKS], {
    0: 2.3,
    1: 3.6,
    2: 6.4,
    6: 2.5,
    8: 1.65,
    11: 1.2,
    12: 0.65,
    14: 6.1,
    15: 1.12,
    22: 0.9,
    23: 1.3,
    26: 2.6,
  });
  const reflected = light.map((k, i) => (i === 16 ? -k : k));
  const slots = w * h;
  const size = 1.14;
  const radius = 0.215;
  const angle = 0.279;
  // Palm across the rubber, thumb on the inner lip. The wheel's thick grip
  // runs from -27 to +30 degrees on each side. Its centre is 215 mm out.
  function pose(i, right) {
    const where = right ? frames.length - 1 - i : i;
    const [x, y, z] = rim[where];
    const arm = V.add(V.mul(x, -Math.cos(angle)), V.mul(y, Math.sin(angle)));
    const up = V.add(V.mul(x, Math.sin(angle)), V.mul(y, Math.cos(angle)));
    const axes = [arm, V.mul(z, -1), up];
    const mid = V.add(center, V.mul(arm, radius));
    const hold = {
      gap: (p) => {
        const d = V.sub(p, center);
        return Math.hypot(Math.hypot(V.dot(d, arm), V.dot(d, up)) - radius, V.dot(d, z)) - 0.028;
      },
      turn: (p) => axes.reduce((q, a, k) => V.add(q, V.mul(a, p[k])), [0, 0, 0]),
      back: (p) => axes.map((a) => V.dot(a, p)),
      mid,
      fist: 1,
      span: [0, 0],
      thumb: 0.039,
      size,
    };
    const m = { along: 0, round: 56, twist: 7, off: -0.5, arm: 0, fingers: 1 };
    const grip = regrip(GRIP, GRIP.from, m, [1.75, 0.46], hold);
    // The gun solver reaches along the barrel. Here the thumb hooks over
    // the inside of the rim, following targets in millimetres measured
    // outwards, away from the driver, and up the wheel. Keep bone lengths.
    const hand = skeleton(grip.pose),
      s = sense(hand, grip.at, hold);
    const curl = [
      [-29, -41, 40],
      [-41, -19, 36],
      [-39, -2, 24],
    ];
    let p = hand.joints.thumb[0];
    grip.pose.lay = curl.map((q, j) => {
      const target = s.fromGun(V.add(mid, hold.turn(V.mul(q, 0.001))));
      p = V.add(p, V.mul(V.unit(V.sub(target, p)), BONES.thumb[0][j] * SHAPE.reach));
      const d = V.sub(p, hand.wrist);
      return [V.dot(d, hand.along), V.dot(d, hand.side), V.dot(d, hand.back)];
    });
    return grip;
  }
  // Cut each fingertip where it curls behind the wheel. Use the real indexed
  // mesh at this angle, including the spokes. Perspective depth is reciprocal.
  function depths(i) {
    const z = new Float32Array(slots);
    const point = (j) => {
      const p = turn[i].reduce((p, axis, a) => V.add(p, V.mul(axis, wheel[j + a])), center);
      return [CX + (f * p[0]) / p[2], CY - (f * p[1]) / p[2], 1 / p[2]];
    };
    for (let j = 0; j < wheel.length; j += 9) {
      const [a, b, c] = [point(j), point(j + 3), point(j + 6)];
      const [x, y, v] = a,
        [dx, dy, dv] = V.sub(b, a),
        [ex, ey, ev] = V.sub(c, a),
        det = dx * ey - ex * dy;
      if (Math.abs(det) < 1e-8) continue;
      const start = (k) => Math.max(0, Math.floor(Math.min(a[k], b[k], c[k])));
      const end = (k) => Math.ceil(Math.max(a[k], b[k], c[k]));
      for (let r = start(1); r < Math.min(h, end(1)); r++)
        for (let u = start(0); u < Math.min(w, end(0)); u++) {
          const ax = u + 0.5 - x,
            ay = r + 0.5 - y,
            ku = (ax * ey - ex * ay) / det,
            kv = (dx * ay - ax * dy) / det;
          if (ku < 0 || kv < 0 || ku + kv > 1) continue;
          const d = 1 / (v + ku * dv + kv * ev);
          const k = r * w + u;
          if (!z[k] || z[k] > d) z[k] = d;
        }
    }
    return z;
  }
  const src = frames.map((_, i) => ({ rim: depths(i), hands: [pose(i, 0), pose(i, 1)] }));
  const colours = (material) =>
    SKINS[material].match(/.{6}/g).map((hex) => [0, 2, 4].map((n) => parseInt(hex.slice(n, n + 2), 16)));
  const blank = new Uint8Array(slots);
  const coat = { shade: () => [0, 255, 0], finish: [[], [[0, 0, 0]]] };
  return function sheet(steel) {
    const out = new Uint8Array(slots * 49);
    const skin = colours(steel ? 6 : 2);
    const indexes = new Map(skin.map((rgb, i) => [rgb.join(','), i + 1]));
    const rows = src.flatMap(({ hands }) =>
      hands.map(({ pose, at }, right) => {
        const row = handRow(pose, at, null, steel, { f, unit: HAND * size, hold: HOLD, right, sag: 1.1, keep: 1 });
        return [Array.from(row), right ? reflected : light, reach(row, steel, [0, 0], w, h), steel];
      }),
    );
    const pixels = render({
      ...settings,
      length: ROW,
      hands: rows,
      vertex: VERT,
      march: MARCH(settings),
      down: DOWN(settings),
      metal: METAL,
    });
    src.forEach(({ rim: z, hands }, i) => {
      const hand = { v: new Float32Array(slots), part: new Float32Array(slots), z: new Float32Array(slots) };
      hands.forEach(({ at }, right) => {
        const offset = (i * 2 + right) * slots * 4;
        const raw = pixels(offset);
        for (let p = 0; p < slots; p++)
          if (raw[4 * p] >= 0) {
            const k = right ? p + w - 1 - 2 * (p % w) : p,
              d = at[2] * (1 - raw[4 * p + 2] / f);
            if (hand.z[k] && hand.z[k] < d) continue;
            hand.v[k] = raw[4 * p];
            hand.z[k] = d;
            hand.part[k] = raw[4 * p + 3];
          }
      });
      const data = stack({ z, k: blank, s: blank, own: blank }, hand, skin, coat, stand(), w, h);
      for (let j = 0; j < slots; j++) {
        if (!data[4 * j + 3] || data[4 * j + 1] === 255) continue;
        const px = indexes.get(data.subarray(4 * j, 4 * j + 3).join(',')) ?? 1;
        const x = (i % 7) * w + (j % w),
          y = Math.floor(i / 7) * h + Math.floor(j / w);
        out[y * w * 7 + x] = px;
      }
    });
    return [SKINS[steel ? 6 : 2], out];
  };
}

async function main() {
  const root = '../../client/src/mission/';
  const {
    DRIVER: { seat, pitch, focal },
    GRIP_CELL,
  } = await import(root + 'vehicles/pantherSeat.ts');
  const { COLUMN, wheelTurn, wheelLean, decodeCabin, PICTURES } = await import(root + 'vehicles/cabin.ts');
  const { tilt, move, compose } = await import(root + 'field/pantherRig.ts');
  const bytes = fs.readFileSync(path.join(process.argv[2], 'derived/panther/cabin.bin'));
  const { wheel } = decodeCabin(Uint8Array.from(bytes).buffer, null);
  const xyz = Array.from(
    wheel.vertices.filter((_, i) => i % 8 < 3),
    (v, i) => v - COLUMN[i % 3],
  );
  const eye = (p) => {
    const [x, y, z] = move(tilt(-pitch), p);
    return [x, y, -z];
  };
  const frames = Array.from({ length: PICTURES[0] }, (_, i) => 1 - i / 24);
  const turn = frames.map((s) => wheelTurn(s).map(eye));
  const rim = frames.map((s) => compose(wheelTurn(s), wheelLean()).map(eye));
  const center = eye(COLUMN.map((v, i) => v - seat[i]));
  const source = ['skeleton', 'hand', 'view', 'gun', 'grip', 'shader', 'stack']
    .map((name) => fs.readFileSync(path.join(__dirname, 'page/src', name + '.js'), 'utf8'))
    .join('\n;');
  const bake = new Function('module', source + '\n;return ' + draw.toString())();
  const sheet = bake({ ...GRIP_CELL, f: 54 * focal, frames, turn, rim, center, wheel: xyz }, (spec) => {
    // A long bake resumes only for the exact same posed joints, shaders and render host.
    const inputText = JSON.stringify(spec);
    const host = path.join(__dirname, 'kit/wheel.py');
    const key = createHash('sha256').update(inputText).update(fs.readFileSync(host)).digest('hex');
    const file = path.join(__dirname, 'out', 'wheel-' + key + '.bin');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    execFileSync('python3', ['-B', host, file], { input: inputText, stdio: ['pipe', 'ignore', 'inherit'] });
    const input = fs.openSync(file, 'r');
    const raw = new Float32Array(spec.w * spec.h * 4);
    return (offset) => {
      const got = fs.readSync(input, raw, 0, raw.byteLength, offset * 4);
      if (got !== raw.byteLength) throw new Error('Missing driving hand');
      if (offset + raw.length === spec.hands.length * raw.length) fs.closeSync(input);
      return raw;
    };
  });
  const blocks = [];
  for (const steel of [0, 1]) {
    const [palette, pixels] = sheet(steel);
    const compressed = execFileSync(
      'python3',
      ['-c', 'import lzma,sys; sys.stdout.buffer.write(lzma.compress(sys.stdin.buffer.read()))'],
      { input: pixels },
    );
    const { w, h } = GRIP_CELL;
    const entries = ['00000000', ...palette.match(/.{6}/g).map((hex) => hex + 'ff')];
    blocks.push(
      [
        [steel ? 'steel' : 'skin', w * 7, h * 7].join(' '),
        entries.join(' '),
        ...compressed.toString('base64').match(/.{1,96}/g),
      ].join('\n'),
    );
  }
  fs.writeFileSync(path.join(__dirname, '../stargrim/wheel_sheets.txt'), blocks.join('\n\n') + '\n');
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
