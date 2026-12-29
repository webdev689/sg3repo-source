// node tools/guns/check/reloadArt.cjs firearms-fine.json [relief.json]
// Exercise each actual tile at its atlas offset. A clock may address that
// tile repeatedly, and different sights can share the receiver's source.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const rig = require('../reloadRig.cjs');
const { READY } = require('../kit/poses.js');
const { stand, seen } = require('../kit/view.js');
const { reloadCamera } = require('../../../client/src/mission/arms/reloadCamera.ts');
const { rigs } = require('../../../client/src/mission/arms/reloadTransforms.ts');
const { refineReady } = require('../../../client/src/mission/arms/readyEdges.ts');
const { openRelief, reloadPlate } = require('../../../client/src/mission/arms/reloadPlate.ts');
const { metalTones } = require('../../../client/src/mission/arms/reloadLight.ts');
const tones = metalTones();
const table = (path) => JSON.parse(fs.readFileSync(path, 'utf8'));
const guns = table(process.argv[2]);
const sidecar = process.argv[3] && table(process.argv[3]);
const totals = {
  guns: 0,
  views: 0,
  exposures: 0,
  projections: 0,
  worstError: 0,
  clockCells: 0,
  poses: 0,
  ready: 0,
  tiles: 0,
  contacts: 0,
  guards: 0,
  alpha: 0,
  nonmetal: 0,
  metal: 0,
  matched: 0,
  changed: 0,
  subpixels: 0,
};
const bytes = (src) => new Uint8ClampedArray(src.buffer, src.byteOffset, src.byteLength);
async function check(name, g) {
  const { model, indices, frames, coordinates } = rig(name, g);
  const source = sidecar ? sidecar[name] : g.relief;
  assert.ok(source, name);
  assert.deepEqual(source.poses, indices, name);
  assert.deepEqual(rigs[name], { index: indices, transforms: coordinates }, name);
  const base = stand(model.ready || READY);
  for (const [i, index] of indices.entries()) {
    const project = reloadCamera(name, i),
      at = stand(model.moves.poses[frames[index]]);
    for (const q of [
      [0, 0, 0],
      [-0.014, 0.021, 0.33],
      [-0.06, 0, 0.072],
      [0.015, 0.018, 0.68],
    ]) {
      const p = project(...seen(base, q, 2)),
        v = seen(at, q, 2);
      totals.projections++;
      totals.worstError = Math.max(totals.worstError, Math.hypot(p[0] - v[0], p[1] - v[1]));
      assert.ok(totals.worstError < 0.02, name + ' camera registration');
    }
  }
  const film = await openRelief(source);
  const area = 384 * 232;
  assert.equal(film.length, frames.length * area);
  totals.guns++;
  totals.exposures += frames.length;
  const { data, info } = await sharp(Buffer.from(g.sheet, 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const sheet = new Uint32Array(data.buffer, data.byteOffset, data.length / 4);
  const jobs = new Map();
  for (const v of g.views) {
    totals.views++;
    for (const c of v.reload) totals.clockCells += c.cells.length;
    for (const [tick, part] of v.poses.entries()) {
      totals.poses++;
      const [id, left, top] = part;
      if (g.ready[id]) {
        totals.ready++;
        continue;
      }
      const covers = [v.hands[0].poses[tick], v.optic?.poses[tick]].filter(Boolean);
      const [l, t, w, h] = g.at[id];
      const mask = new Uint8Array(w * h);
      for (const [n, u, v] of covers) {
        const [a, b, c, d] = g.at[n];
        for (let y = Math.max(v, top); y < Math.min(v + d, top + h); y++)
          for (let x = Math.max(u, left); x < Math.min(u + c, left + w); x++)
            if (sheet[a + x - u + (b + y - v) * info.width] >>> 24) mask[x - left + (y - top) * w] = 1;
      }
      const start = area * indices[tick];
      const native = new Uint32Array(w * h);
      for (let y = 0; y < h; y++) {
        const j = l + (t + y) * info.width;
        native.set(sheet.subarray(j, j + w), y * w);
      }
      const tile = new Uint32Array(w * h * 4);
      refineReady(bytes(native), w, h, bytes(tile), mask);
      const original = tile.slice();
      reloadPlate(bytes(tile), 2 * w, left, top, mask, film, indices[tick]);
      let hits = 0,
        steps = 0;
      for (let i = 0; i < tile.length; i++) {
        const x = i % (2 * w),
          y = Math.floor(i / (2 * w)),
          guard = mask[(x >> 1) + (y >> 1) * w];
        const value = original[i],
          ink = tile[i];
        if (value >>> 24 !== ink >>> 24) throw Error(name + ' alpha ' + id);
        totals.alpha++;
        const mat = tones.get(value),
          flat = mat?.flat ?? value;
        if (guard) {
          totals.guards++;
          if (value) totals.contacts++;
          if (ink !== flat) throw Error(name + ' contact ' + id);
        }
        if (!mat) {
          if (value) totals.nonmetal++;
          if (ink !== value) throw Error(name + ' non-metal ' + id);
          continue;
        }
        if (guard || !mat.level) continue;
        totals.metal++;
        const u = x + 2 * left,
          v = y + 2 * top;
        const sample = u >= 0 && u < 384 && v >= 0 && v < 232 ? film[start + u + 384 * v] : 0;
        if (sample >> 3 !== mat.material + 1 || !(sample & 7)) continue;
        hits++;
        if (ink !== flat) steps++;
        const j = i - (x % 2) - (y % 2) * 2 * w;
        if (original[j] === value && tile[j] !== ink) totals.subpixels++;
      }
      if (!hits || !steps) throw Error(name + ' empty relief ' + tick);
      totals.matched += hits;
      totals.changed += steps;
      const job = jobs.get(id);
      // Firmament's hold/latch and Warden's empty/wait share one body.
      if (job && job.offset !== start)
        assert.deepEqual(
          film.subarray(job.offset, job.offset + area),
          film.subarray(start, start + area),
          name + ' shared body ' + id,
        );
      jobs.set(id, { offset: start });
    }
  }
  totals.tiles += jobs.size;
  console.log(name, frames.length, 'model exposures', jobs.size, 'receiver tiles');
}
(async () => {
  for (const [name, g] of Object.entries(guns)) await check(name, g);
  console.log(JSON.stringify(totals));
})();
