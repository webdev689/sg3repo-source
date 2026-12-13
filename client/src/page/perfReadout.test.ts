import assert from 'node:assert/strict';
import { test } from 'node:test';
import { perfAsked, perfLines } from './perfReadout.ts';

test('the readout says the frame, the work, the GPU where timed, and the faults heard', () => {
  assert.equal(
    perfLines({ frameMs: 16.66, worstMs: 21.04, cpuMs: 0.31, gpuMs: 0.12 }, 2),
    'frame 16.7 ms, worst 21.0 ms\ncpu 0.3 ms\ngpu 0.1 ms\nfaults 2',
  );
  assert.equal(perfLines({ frameMs: 8, worstMs: 9, cpuMs: 1, gpuMs: null }, 0).split('\n')[2], 'gpu not timed');
  assert.equal(perfLines(null, 1), 'measuring\nfaults 1', 'before the first measure');
});

test('the readout is asked for by perf among the address query names, and only so', () => {
  for (const search of ['?perf', '?a=1&perf', '?perf=1', '?perf&b']) assert.equal(perfAsked(search), true, search);
  for (const search of ['', '?perfume', '?a=perf', '?xperf']) assert.equal(perfAsked(search), false, search);
});
