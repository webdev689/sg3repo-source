import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DistrictMesh } from './districtMesh.ts';
import type { City } from './raumData.ts';
import { library } from './unionJoinery.ts';

test('every drawer of the frigate’s library is on its cabinet', () => {
  for (const side of [-1, 1]) {
    const mesh = new DistrictMesh({ blocks: [], lights: [] } as Partial<City> as City, 'north', () => [0, 0, 0, 0]);
    library(mesh, side, '#6f9fc9');
    const vertices = mesh.finish();
    for (let i = 0; i < vertices.length; i += 12)
      if (vertices[i + 1]! < 0.8) assert.ok(Math.abs(vertices[i + 2]! - 7.54) < 2.06);
  }
});
