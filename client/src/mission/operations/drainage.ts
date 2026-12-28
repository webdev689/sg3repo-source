import { surveyOffset, type Survey } from './watershed.ts';

// The visual survey reads the finished ground. Leave the grade, the map's seed and all placement masks alone.
// One unit per 4 m square. Split by the squared gradient, counting a diagonal as twice the squared distance.
export function drain(heights: Float32Array, count: number, area: Float32Array, survey?: Survey) {
  const edge = count - 1;
  const waiting = new Uint8Array(heights.length),
    queue = new Uint32Array(heights.length);
  // Only an inland point above water contributes. A dry border can receive but never return a flow.
  area.fill(0);
  // Natural cells retain the watershed result. Re-route the cells disturbed by a cut, fill or pad.
  // Keep a one-cell fringe of upstream donors. Each supplies its own natural catchment to the new grade.
  const changed = 2,
    donor = 1;
  if (survey) {
    const { bed, catchment } = survey;
    for (let j = 1; j < edge; j++) {
      const start = j * count,
        offset = surveyOffset(survey, count, j);
      for (let k = start + 1; k < start + edge; k++) {
        const y = heights[k]!;
        if (y <= 0) continue;
        const at = k + offset;
        if (bed[at] === y) {
          area[k] = (catchment[at]! * 0.5) ** 2;
          continue;
        }
        waiting[k] = changed;
        for (let row = k - count; row <= k + count; row += count) {
          waiting[row - 1] ||= donor;
          waiting[row] ||= donor;
          waiting[row + 1] ||= donor;
        }
      }
    }
  }
  let end = 0;
  for (let j = 1; j < edge; j++) {
    const start = j * count;
    for (let k = start + 1; k < start + edge; k++) {
      if (survey) {
        const kind = waiting[k];
        if (!kind) continue;
        waiting[k] = 0;
        if (kind === donor) {
          if (area[k]) queue[end++] = k;
          continue;
        }
      }
      const y = heights[k]!;
      if (y <= 0) continue;
      area[k] = 1;
      const north = k - count,
        south = k + count;
      let higher =
        +(heights[k - 1]! > y) +
        +(heights[k + 1]! > y) +
        +(heights[north]! > y) +
        +(heights[south]! > y) +
        +(heights[north - 1]! > y) +
        +(heights[north + 1]! > y) +
        +(heights[south - 1]! > y) +
        +(heights[south + 1]! > y);
      // A margin point has fewer potential contributors. Exclude each outer neighbour once.
      if (higher && (j === 1 || j === edge - 1 || k === start + 1 || k === start + edge - 1)) {
        higher = 0;
        for (let row = j > 1 ? -1 : 0; row <= (j < edge - 1 ? 1 : 0); row++)
          for (let col = k > start + 1 ? -1 : 0; col <= (k < start + edge - 1 ? 1 : 0); col++)
            if (heights[k + row * count + col]! > y) higher++;
      }
      if (higher) waiting[k] = higher;
      else queue[end++] = k;
    }
  }
  if (survey) {
    // The outer row can receive, but it cannot be enqueued as a donor.
    waiting.fill(0, 0, count);
    waiting.fill(0, edge * count);
    for (let k = count; k < edge * count; k += count) waiting[k] = waiting[k + edge] = 0;
  }
  const pass = (at: number, weight: number, share: number) => {
    if (weight > 0 && waiting[at]) {
      area[at]! += share * weight;
      if (--waiting[at] === 0) queue[end++] = at;
    }
  };
  // A cell can run only after every higher neighbour has drained into it. Closed basins keep their sediment.
  // Keep the eight falls in locals. No intermediate field of slopes or weights needs to be allocated.
  for (let n = 0; n < end; n++) {
    const k = queue[n]!,
      y = heights[k]!,
      up = k - count,
      down = k + count;
    const w = Math.max(0, y - heights[k - 1]!) ** 2,
      e = Math.max(0, y - heights[k + 1]!) ** 2,
      north = Math.max(0, y - heights[up]!) ** 2,
      south = Math.max(0, y - heights[down]!) ** 2,
      nw = Math.max(0, y - heights[up - 1]!) ** 2 * 0.5,
      ne = Math.max(0, y - heights[up + 1]!) ** 2 * 0.5,
      sw = Math.max(0, y - heights[down - 1]!) ** 2 * 0.5,
      se = Math.max(0, y - heights[down + 1]!) ** 2 * 0.5;
    const total = w + e + north + south + nw + ne + sw + se;
    if (!total) continue;
    const share = area[k]! / total;
    pass(k - 1, w, share);
    pass(k + 1, e, share);
    pass(up, north, share);
    pass(down, south, share);
    pass(up - 1, nw, share);
    pass(up + 1, ne, share);
    pass(down - 1, sw, share);
    pass(down + 1, se, share);
  }
}
