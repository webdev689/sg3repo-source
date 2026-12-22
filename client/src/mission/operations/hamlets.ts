// Housing built around a common service lane. Flood marks, snow roofs and sun screens
// change the profile of a colony even beyond the distance at which a window reads.

import { cityHeights, cityLots, tower, cityStreet } from './cityBlocks.ts';
import { random } from './land.ts';
import { bone, coal, frame, lamp, orange, rust, steel, trim, yellow } from './siteKit.ts';
import { asphalt, char, glass, sides, type Colony } from './colony.ts';

function dwelling(c: Colony, x: number, z: number, broken: boolean) {
  const { box, quad, tri, world, paint, accent, wallTint, rnd, bar } = c;
  const stilts = world === 'mire',
    snow = world === 'tern',
    hot = world === 'rusk' || world === 'bastion';
  const base = stilts ? 1.85 : 0.43,
    h = base + (rnd() > 0.72 ? 6.45 : 3.4);
  const ridge = snow ? 3.6 : hot ? 0.38 : 1.31;
  const metal = broken ? 0x63504a : rnd() < 0.53 ? paint : steel;
  // The plinth sits below the floor beams. Broad contact shade under the
  // sill and an uneven run of paving connect the front step to the lane.
  const detail = random(Math.round(x * 83 + z * 109));
  c.mat(x, z, 10.5, 8.1, 0x393935);
  if (!stilts) box(x, 0.093, z, 9.33, 0.21, 7.17, 0x353638);
  const start = z + 3.93 + (stilts ? 2.68 : 0.66);
  const door = x - 2.24;
  if (!broken) {
    for (let j = 0; j < 4; j++) {
      const t = j / 4,
        target = 6.2 * Math.sign(x);
      const u = door + (target - door) * t;
      const v = door + (target - door) * (t + 0.244);
      const dz = 0.33 * t;
      quad(
        [u, 0.062, start + dz],
        [v, 0.062, start + dz + 0.08],
        [v, 0.062, start + dz + 1.3],
        [u, 0.062, start + dz + 1.22],
        j === 1 ? 0x686051 : 0x716c61,
      );
    }
  }
  for (const side of sides) {
    for (const end of sides) {
      box(x + side * 4.35, h * 0.5, z + end * 3.35, 0.51, h + 0.08, 0.52, frame);
      if (stilts) {
        bar([x + side * 4.35, 0, z + end * 3.35], [x + side * 2.4, base, z + end * 3.35], 0.13, rust);
        box(x + side * 4.35, 0.46, z + end * 3.35, 0.54, 0.92, 0.55, 0x323933);
        box(x + side * 4.35, 0.95, z + end * 3.35, 0.58, 0.09, 0.59, 0x736c54);
      }
    }
    box(x + side * 4.57, (base + h) / 2, z, 0.24, h - base - 0.06, 6.7, metal);
    for (let i = -2; i <= 2; i++)
      box(x + side * 4.71, (base + h) / 2, z + i * 1.18, 0.12, h - base - 0.12, 0.094, frame);
  }
  box(x, base - 0.14, z, 9.83, 0.32, 7.54, frame);
  box(x, base + (h - base) / 2, z, 8.95, h - base, 7, broken ? 0x6d5d52 : wallTint);
  box(x, h - 0.34, z, 9.42, 0.39, 7.31, metal);
  for (let i = 0; i < 2; i++) {
    const y = base + 1.86 + i * 3.08;
    if (y > h) break;
    for (const end of sides) {
      box(x + 1.67, y, z + end * 3.53, 4.57, 1.43, 0.2, coal);
      // Glazing sits within the existing dark frame. The visible front
      // face alone is enough for the inset glass.
      for (let j = 0; j < 4; j++) {
        const u = x + 0.13 + j * 1.02,
          v = z + end * 3.695;
        const colour = broken || rnd() < 0.36 ? coal : rnd() < 0.1 ? lamp : glass;
        if (colour !== coal)
          quad(
            [u - 0.435, y - 0.525, v],
            [u + 0.435, y - 0.525, v],
            [u + 0.435, y + 0.525, v],
            [u - 0.435, y + 0.525, v],
            colour,
          );
      }
      box(x + 1.67, y + 0.81, z + end * 3.8, 4.59, 0.14, 0.85, metal);
      if (broken) box(x + 1.69, y, z + end * 3.74, 4.23, 0.32, 0.12, rust, 0, 0, 0.31);
    }
  }
  box(x - 2.24, base + 1.29, z + 3.59, 2.24, 2.62, 0.21, coal);
  box(x - 2.24, base + 1.2, z + 3.71, 1.91, 2.37, 0.11, metal);
  box(x - 1.64, base + 1.26, z + 3.8, 0.12, 0.38, 0.13, trim);
  box(x - 2.24, base + 2.7, z + 3.74, 1.65, 0.12, 0.14, broken ? rust : lamp);
  const steps = stilts ? 8 : 2;
  for (let i = 0; i < steps; i++)
    box(x - 2.24, (base * (steps - i - 0.5)) / steps, z + 3.9 + i * 0.34, 2.4, base / steps, 0.37, steel);
  if (hot || rnd() < 0.67) c.awning(x, base + 2.97, z + 3.59, 8.54, hot ? 3.5 : 2.12, broken ? rust : accent);
  for (const s of sides) {
    const p = x + s * 5.35;
    quad(
      [x, h + ridge, z - 4.17],
      [p, h, z - 4.17],
      [p, h, z + 4.17],
      [x, h + ridge, z + 4.17],
      snow ? 0xcedde2 : metal,
    );
    box(p, h - 0.15, z, 0.22, 0.32, 8.49, frame);
    tri([x, h + ridge, z + s * 3.57], [x - 5.35, h, z + s * 3.57], [x + 5.35, h, z + s * 3.57], metal);
    for (let j = -2; j <= 2; j++) bar([x, h + ridge, z + j * 2], [p, h, z + j * 2], 0.071, snow ? trim : frame, 3);
  }
  box(x, h + ridge, z, 0.23, 0.19, 8.48, metal);
  box(x + 2.79, h + 0.82, z - 2.17, 0.76, 3.9, 0.91, steel);
  box(x + 2.79, h + 2.78, z - 2.17, 1.08, 0.3, 1.16, frame);
  if (world === 'bastion' || world === 'briar') {
    const tilt = Math.atan2(ridge, 5.35);
    for (let i = 0; i < 4; i++)
      box(x - 2.62, h + ridge * 0.52 + 0.21, z - 2.8 + i * 1.8, 4.27, 0.09, 1.64, 0x203b53, 0, 0, tilt);
    for (const s of sides) box(x - 2.62 + s * 1.55, h + ridge * (0.51 + s * 0.29) + 0.1, z, 0.14, 0.26, 7.12, frame);
  }
  // Tie the floor count to the facade. The rain heads leave streaks on
  // the cladding and the boarding varies without rerolling the next house.
  for (const side of sides) {
    const u = x + side * 4.16;
    const length = 0.39 + detail() * 0.79;
    tri(
      [u - 0.12, h - 0.57, z + 3.527],
      [u + 0.15, h - 0.57, z + 3.527],
      [u - 0.05, h - 0.57 - length, z + 3.527],
      broken ? 0x402b23 : 0x706456,
    );
    const jamb = x + side * 4.715;
    for (let j = -2; j <= 2; j++) {
      const v = z + j * 1.18 + 0.28;
      const l = 0.51 + detail() * 1.51;
      tri(
        [jamb, h - 0.55, v - 0.098],
        [jamb, h - 0.55, v + 0.18],
        [jamb, h - 0.55 - l, v - 0.018],
        broken ? 0x352421 : 0x494036,
      );
    }
  }
  if (broken) c.breach(x + 2.4, z + 2.6, 9 + rnd() * 6, 6);
  else {
    // Raised rain barrel, roof leader, basin and intake, with an
    // enamelled bay marker on the opposite door jamb.
    const u = x + 5.19,
      v = z + 3.32;
    bar([u, h, v], [u, 1.24, v], 0.122, frame, 4);
    box(u, 0.71, v, 1.14, 1.48, 1.31, metal);
    box(u, 1.39, v, 1.24, 0.18, 1.42, frame);
    box(u, 0.52, v, 1.21, 0.2, 1.35, accent);
    box(x - 3.84, base + 1.96, z + 3.64, 0.68, 0.65, 0.18, accent);
    for (let i = 0; i < 1 + Math.floor(detail() * 3); i++)
      box(x - 4.03 + i * 0.18, base + 1.96, z + 3.75, 0.09, 0.35, 0.07, bone);
    if (!snow) {
      box(x + 1.32, base + 0.56, z + 3.64, 2.9, 0.42, 0.36, steel);
      for (let i = 0; i < 3; i++) box(x + 0.46 + 0.84 * i, base + 0.56, z + 3.85, 0.58, 0.18, 0.1, coal);
    }
  }
}

function waterTower(c: Colony, x: number, z: number) {
  const { box, bar, drum, skin, paint, accent, wallTint } = c;
  for (const s of sides)
    for (const t of sides) {
      bar([x + 3.2 * s, 0, z + 3.2 * t], [x + 2.15 * s, 10, z + 2.15 * t], 0.26, frame);
      bar([x + 3.2 * s, 0.1, z + 3.2 * t], [x - 2.15 * s, 10, z + 2.15 * t], 0.12, rust);
      bar([x + 3.2 * s, 0.1, z + 3.2 * t], [x + 2.15 * s, 10, z - 2.15 * t], 0.12, steel);
      box(x + 3.2 * s, 0.31, z + 3.2 * t, 1.17, 0.79, 1.17, steel);
    }
  drum(x, z, -0.2, 10, 0.45, paint);
  drum(x, z, 9.69, 10.14, 4.41, frame);
  skin(x, z, 10, 15.5, 3.94, 3.94, paint, wallTint);
  drum(x, z, 11.97, 12.61, 3.97, accent);
  skin(x, z, 15.48, 17.06, 4.11, 0.55, steel, trim);
  drum(x, z, 17.05, 17.37, 0.7, frame);
  // Inspection gallery and feed pipe continue down to the pump housing.
  drum(x, z, 10.07, 10.31, 4.89, frame, 12);
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6,
      b = ((j + 1) * Math.PI) / 6;
    const u = x + 4.68 * Math.sin(a),
      v = z + 4.68 * Math.cos(a);
    bar([u, 10.23, v], [u, 11.41, v], 0.075, steel, 3);
    if (j !== 1) bar([u, 11.31, v], [x + 4.68 * Math.sin(b), 11.31, z + 4.68 * Math.cos(b)], 0.1, accent, 3);
  }
  box(x, 1.81, z, 5.3, 3.78, 4.72, paint);
  box(x, 3.72, z, 5.89, 0.41, 5.01, frame);
  box(x, 1.44, z + 2.4, 3.71, 2.92, 0.24, steel);
  for (let i = 0; i < 4; i++) box(x, 0.61 + i * 0.57, z + 2.55, 3.47, 0.11, 0.16, char);
  drum(x, z, 17.35, 20, 0.09, frame, 4);
  box(x, 19.91, z, 0.27, 0.3, 0.27, orange);
  for (const s of sides) bar([x + 3.2 + s * 0.44, 0, z + 3.44], [x + 2.15 + s * 0.44, 10, z + 2.39], 0.068, frame);
  for (let j = 0; j < 22; j++) box(x + 3.2 - j * 0.049, 0.32 + j * 0.46, z + 3.44 - j * 0.049, 0.91, 0.067, 0.11, bone);
}

function market(c: Colony, x: number, z: number) {
  const { box, bar, quad, tri, rnd, paint, accent } = c;
  for (const s of sides)
    for (const t of sides) bar([x + s * 3.4, 0, z + t * 1.91], [x + s * 3.4, 2.86, z + t * 1.91], 0.091, frame);
  for (let i = 0; i < 7; i++)
    for (const side of sides) {
      const a = x - 3.78 + 1.08 * i,
        b = z + side * 2.18;
      quad([a, 2.81, b], [a + 1.08, 2.81, b], [a + 1.08, 3.56, z], [a, 3.56, z], i % 2 ? bone : paint);
      tri([a, 2.81, b], [a + 1.08, 2.81, b], [a + 0.54, 2.48, b], i % 2 ? bone : accent);
    }
  box(x, 0.51, z + 0.64, 6.8, 1.1, 1.9, frame);
  box(x, 1.05, z + 0.64, 7, 0.17, 2.01, trim);
  for (let i = 0; i < 9; i++)
    box(x - 2.81 + i * 0.66, 1.29, z + rnd(), 0.51, 0.33, 0.75, i % 3 ? rust : paint, rnd() * 0.33);
}

export function hamlet(c: Colony, ruined: boolean) {
  const { box, bar, rnd, accent, cable, light, stain } = c;
  stain(0, -7, 22, 17, 0x57514a, 0.014);
  waterTower(c, 0, -23);
  for (const side of sides) {
    const x = side * (14.4 + rnd() * 1.8);
    for (const z of [-19, -3, 13]) dwelling(c, x, z + rnd() * 2, ruined && z < 11);
    light(side * 6.9, 17, 7.1, ruined);
    bar([side * 6.9, 0, -12], [side * 6.9, 7.29, -12], 0.122, frame);
    cable([side * 6.9, 6.7, 17], [side * 6.9, 7.29, -12], 1.24);
    cable([side * 6.9, 7.29, -12], [0, 12, -23], 1.15);
    c.fence(side * 14.67 - 6, 24.7, 4, ruined);
    c.caseLine(side * 14 - 1.8, 22, 3);
    if (ruined) {
      c.breach(side * 24.2, -3, 16 + rnd() * 8, 12);
      c.breach(side * 11.4, 8.78, 6, 6);
      c.rubble(side * 23, 8.9, 5.52, 8, 23, 2.41);
    } else {
      // Raised beds, two water rails and a cart with empty flats.
      for (let j = 0; j < 4; j++) {
        const u = side * (23.4 + 1.67 * j);
        box(u, 0.25, 0, 1.43, 0.52, 19.2, 0x514338);
        for (let i = 0; i < 9; i++) box(u, 0.54, -8.13 + i * 2.03, 1.21, 0.23, 1.72, rnd() < 0.3 ? 0x725b39 : 0x58643e);
      }
      for (const z of [-9, 9]) {
        bar([side * 21.4, 0.63, z], [side * 30, 0.63, z], 0.14, steel);
        for (const x of [21.89, 29.8]) box(side * x, 0.39, z, 0.24, 0.84, 0.36, accent);
      }
      // A small rail cart stands where the provisioning run stopped.
      const cart = side * 25.6;
      box(cart, 0.82, 14, 4.76, 0.51, 2.71, frame);
      box(cart, 1.25, 14, 4.33, 0.55, 2.44, c.paint);
      for (const end of sides) {
        for (const t of sides) {
          const u = cart + end * 1.49,
            v = 14 + t * 1.29;
          bar([u, 0.48, v], [u, 0.48, v + t * 0.33], 0.51, coal, 7);
          bar([u, 0.48, v + t * 0.29], [u, 0.48, v + t * 0.42], 0.26, steel, 5);
        }
        box(cart, 1.67, 14 + end * 1.24, 4.57, 0.41, 0.17, accent);
      }
    }
  }
  cable([-6.9, 6.61, 17], [6.9, 6.61, 17], 0.91);
  for (let i = 0; i < 12; i++) {
    if (ruined && i > 3 && i < 9) continue;
    const t = (i + 0.5) / 12,
      x = 13.8 * t - 6.9,
      y = 6.61 - 3.64 * t * (1 - t);
    c.tri([x - 0.38, y, 17], [x + 0.38, y, 17], [x, y - 0.87, 17.3], i % 2 ? accent : bone);
  }
  // Set two strips of compacted soil into the yard. Interrupted tyre
  // impressions fade just before the market, keeping the vehicle lane open.
  for (const side of sides) {
    for (let j = 0; j < 15; j++) {
      const w = -4 + j * 2.51,
        t = w + 2.51;
      const lane = (q: number) => side * (1.06 + 0.15 * Math.sin(q * 0.23)) + 0.36 * Math.sin(q * 0.19);
      const a = lane(w),
        b = lane(t);
      c.quad(
        [a - 0.44, 0.047, w],
        [a + 0.44, 0.047, w],
        [b + 0.44, 0.047, t],
        [b - 0.44, 0.047, t],
        j % 4 === 2 ? 0x413c34 : 0x4b4337,
      );
    }
  }
  if (ruined) c.breach(0, -13, 21, 14);
  else market(c, 0, -10);
}

export function district(c: Colony) {
  const { box, bar, rnd, light, accent, paint, cable } = c;
  box(0, -0.26, 0, 107, 0.61, 81, asphalt);
  box(0, -0.26, 50.25, 9, 0.61, 19.5, asphalt);
  // Shattered lane ends just before the supply road.
  for (let j = 0; j < 9; j++)
    box(j - 4, -0.26, 60.75, 0.94, 0.54, 1.5 + 2.2 * Math.sin(j * 1.73) ** 2, asphalt, 0.04 * Math.cos(j));
  const roofs = cityHeights(c.seed);
  for (const [i, { x, z }] of cityLots.entries()) {
    tower(c, x, z, roofs[i]!, (z < 0 && x !== 16) || (z === 0 && x < 0));
  }
  for (const side of sides) {
    for (const x of [6.21, 26.8, 30.7]) {
      for (const z of [-30, 0, 29]) box(x * side, 0.155, z, 0.28, 0.28, 18.5, trim);
    }
    for (let i = -8; i < 9; i++) {
      box(3.91 * side, 0.086, i * 5, 0.165, 0.025, 2.4, rnd() < 0.42 ? trim : bone);
      if (i % 3 === 0) light(side * 5.91, 5 * i, 8.05, i < 0);
    }
    for (const z of [-17, 16]) box(side * 27, 0.069, z, 46, 0.021, 0.26, yellow);
    for (let j = 0; j < 4; j++) box(side * 2.9, 0.086, 45 + j * 4, 0.23, 0.02, 2.1, trim);
    if (side < 0) c.fence(-22.91, 40.7, 5, true);
    c.rubble(side * 18, 19, 9.4, 2.42, 29, 1.61);
    // A suspended walkway with a ripped lower run and a slack power umbilical.
    const a = side * 15.9;
    box(a, 13.92, 8.71, 4.8, 5.7, 2.64, paint);
    box(a, 13.92, 10.1, 3.7, 3.7, 0.21, coal);
    box(side * 11.4, 11.87, 10.61, 11.51, 0.71, 3.69, frame);
    for (let i = 0; i < 5; i++) box(side * (6.2 + 2.16 * i), 12.73, 12.27, 0.16, 1.89, 0.16, trim);
    box(side * 10.91, 13.57, 12.27, 9.7, 0.18, 0.17, accent);
    bar([a, 17.4, 7.4], [side * 6.1, 11.98, 12.19], 0.146, steel);
  }
  cityStreet(c);
  cable([-6.2, 12.94, 12.27], [6.2, 12.94, 12.27], 3.15, 0.13);
  // An entire bay has folded into the neighbouring street, leaving floor plates exposed.
  for (let j = 0; j < 8; j++) {
    const x = 37.1 + j * 0.27;
    box(x, 1.11 + 1.61 * j, 0, 16, 0.52, 16.2, steel, j * 0.049, 0, -0.17 - j * 0.033);
    box(x, 1.88 + 1.59 * j, -2, 12, 1.47, 10, frame, j * 0.03, 0, -0.21);
  }
  // Cracks spread from the failed bays through empty parking stalls.
  const cracks = random(4322);
  for (const side of sides) {
    for (let i = 0; i < 11; i++) {
      let x = side * (42 + cracks() * 4),
        z = -13 + cracks() * 27;
      let w = 0.62;
      for (let k = 0; k < 6; k++) {
        const u = x - side * (2 + cracks() * 4),
          v = z + (cracks() - 0.5) * 4;
        const y = 0.058 + 0.001 * i;
        c.quad([x, y, z], [x, y, z + w], [u, y, v + w * 0.79], [u, y, v], 0x28282a);
        x = u;
        z = v;
        w *= 0.79;
      }
    }
    for (const x of [9, 19, 30, 44]) {
      const u = side * x;
      box(u, 0.22, -20.18, 3.29, 0.42, 0.71, frame);
      box(u, 0.39, -20.18, 3.36, 0.18, 0.77, accent);
    }
  }
  c.rubble(37, 0, 10.25, 14, 97, 3.46);
  c.rubble(28, 9, 8, 5, 52, 2.3);
  c.breach(-37, 2, 29.7, 16);
  c.breach(-30, -1, 18, 11);
  c.rubble(-39, 0, 9.5, 15, 54, 3.1);
  for (const x of [-17, 17])
    for (const z of [-14, 15]) {
      for (let j = 0; j < 8; j++) box(x - 4.12 + j * 1.18, 0.097, z, 0.51, 0.019, 3.28, bone);
    }
}
