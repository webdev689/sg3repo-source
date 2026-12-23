import assert from 'node:assert/strict';
import { test } from 'node:test';
import { courtTan } from '../gpu/courtFigures.ts';
import { residentPixel } from '../gpu/courtSeat.ts';
import { envoyApproach } from '../gpu/districtAlley.ts';
import type { Person } from '../gpu/raumData.ts';
import { diff, dot } from '../gpu/raumPath.ts';
import { districts } from '../../../shared/crew/districts.ts';
import { envoyView } from './envoyView.ts';

test('the four desks frame the speaking head and shoulders clear of the recruitment panel', () => {
  for (const [index, district] of districts.entries()) {
    const approach = envoyApproach(index);
    const side = Math.sign(approach.z);
    const [x, z] = [approach.x, approach.z + side * 2.6];
    const heading = side === 1 ? Math.PI : 0;
    const person: Person = {
      id: 'envoy-' + index,
      name: '',
      role: '',
      lines: [],
      outfit: index,
      track: [
        [x, z, heading, 'idle', 0],
        [x, z, heading + 0.47, 'glanceLeft', 0],
      ],
    };
    for (const aspect of [9 / 21, 9 / 16, 0.95, 1, 4 / 3, 16 / 9, 21 / 9, 32 / 9]) {
      const view = envoyView(person, aspect);
      const portrait = aspect < 1;
      const span = courtTan(view, aspect);
      const project = (across: number, rise: number) => {
        const offset = diff([x + across * residentPixel, 0.021 + rise * residentPixel, z], view.eye);
        const depth = dot(offset, view.front);
        assert.ok(depth > 0, district.name);
        return {
          x: 0.5 + dot(offset, view.right) / (2 * depth * span * aspect),
          y: 0.5 - dot(offset, view.up) / (2 * depth * span),
        };
      };
      const face = project(0, 54);
      assert.ok(Math.abs(face.x - (portrait ? 0.5 : 0.235)) < 0.01, district.name);
      assert.ok(face.y > 0.075 && face.y < (portrait ? 0.18 : 0.3), district.name);
      for (const edge of [-1, 1]) {
        const crown = project(7 * edge, 60);
        const shoulder = project(14 * edge, 43);
        assert.ok(crown.y > 0 && crown.y < face.y, district.name);
        assert.ok(shoulder.x > 0 && shoulder.x < (portrait ? 1 : 0.47), district.name);
        assert.ok(shoulder.y > face.y && shoulder.y < (portrait ? 0.36 : 0.75), district.name);
      }
    }
  }
});
