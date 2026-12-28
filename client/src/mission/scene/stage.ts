// The stage's props (`stage.js`): the stores on their stands, the embers of a ruptured cell, and the vault's two-leaf
// pressure seal.
import type { Camera } from '../render/g.ts';
import { prefs, g, run } from './frame.ts';
import { abs, cos, ease, hypot, min, pi, sin, stores } from './shared.ts';
import { ring } from './ring.ts';
import { dropLane } from './guidance.ts';
import { pressureGate } from './stations.ts';
import { hashFloat } from './smoke.ts';
import { fieldDrop } from './support.ts';
import { boostRelay } from './traversal.ts';

// The same store ids feed the ray test, pickup, render pass, scrap and intel.
/** The stores within reach of the camera `c`, inside or `out`. */
export function fieldSupplies(t: number, c: Camera, out: boolean) {
  if (!out && run.step === 'breach') {
    boostRelay();
    fieldDrop();
  }
  for (const m of stores) {
    if (m.out !== out || hypot(c.x - m.x, c.z - m.z) > 27) continue;
    const { x, z, id, type } = m,
      spent = id in run.used,
      aid = type === 'aid';
    const plank = (h: number, w: number, v: number, d: number, col: string, a = 0) => g.box(x, h, z, w, v, d, col, a);
    const drum = (a: number, b: number, r: number, col: string, n = 10) => g.rod([x, a, z], [x, b, z], r, col, n);
    g.cache('stand' + id, () => {
      drum(0.006, 0.02, aid ? 0.56 : 0.51, '#11131a', 14);
      drum(0.022, 0.042, 0.46, '#222935');
      drum(0.042, 0.099, 0.41, '#293542');
      drum(0.1, 0.113, 0.39, '#59636a');
      drum(0.114, 0.123, 0.33, '#101923');
      for (let j = 0; j < 6; j++)
        g.box(x + 0.37 * cos((j * pi) / 3), 0.089, z + 0.37 * sin((j * pi) / 3), 0.057, 0.06, 0.057, '#997e5e', 0.2);
    });
    if (spent) {
      if (aid) continue;
      // Three surviving vertical brackets and a sheared off intake.
      g.cache('spent' + id, () => {
        drum(0.099, 0.18, 0.26, '#302f31');
        for (let j = 0; j < 5; j++) {
          const a = (j * 2 * pi) / 5,
            h = 0.24 + hashFloat(id + j) * 0.41;
          g.rod(
            [x + 0.22 * cos(a), 0.1, z + 0.22 * sin(a)],
            [x + 0.36 * cos(a), h, z + 0.36 * sin(a)],
            0.04,
            '#6f4a3c',
            5,
          );
        }
      });
      const u = t - run.used[id]!;
      if (u < 1) g.glow(x, 0.56, z, 3.6, '#ff973e', 1 - u);
      if (u < 4)
        for (let j = 0; j < 10; j++) {
          const v = (u * 0.87 + j * 0.29) % 1;
          g.glow(
            x + cos(j * 2.14) * 0.25,
            0.25 + v * 1.15,
            z + 0.17 * sin(j * 1.76),
            0.51 * (1 + v),
            '#d45b2d',
            (1 - v) * (0.41 - u * 0.09),
          );
        }
      continue;
    }
    g.cache('supply' + id, () => {
      if (aid) {
        for (const [y, w, h, d, col] of [
          [0.19, 0.69, 0.14, 0.47, '#242e36'],
          [0.32, 0.73, 0.18, 0.5, '#3d625c'],
          [0.44, 0.72, 0.058, 0.51, '#182736'],
          [0.514, 0.74, 0.097, 0.52, '#849892'],
        ] as const)
          plank(y, w, h, d, col);
        for (const a of [-1, 1]) {
          g.box(x + a * 0.266, 0.348, z, 0.05, 0.44, 0.556, '#1b2a30');
          g.box(x + a * 0.266, 0.421, z + 0.282, 0.084, 0.09, 0.015, '#b1ab90');
          g.box(x, 0.35, z + a * 0.263, 0.181, 0.055, 0.016, '#d4f9cf');
          g.box(x, 0.35, z + a * 0.263, 0.055, 0.181, 0.018, '#d4f9cf');
        }
        plank(0.568, 0.24, 0.019, 0.067, '#d3ede1');
        plank(0.568, 0.067, 0.018, 0.24, '#d3ede1');
        return;
      }
      const r = 0.322;
      for (const [a, b, d, col] of [
        [0.11, 0.23, 0.34, '#1a242d'],
        [0.23, 1.07, r, '#953a25'],
        [1.07, 1.2, 0.27, '#ae6637'],
        [1.2, 1.31, 0.17, '#242833'],
        [1.31, 1.35, 0.19, '#d58b50'],
        [1.35, 1.4, 0.115, '#424a4b'],
      ] as const)
        drum(a, b, d, col);
      for (const [a, col] of [
        [0.23, '#535465'],
        [0.32, '#232a2f'],
        [0.39, '#cd7650'],
        [0.86, '#f4a05b'],
        [0.97, '#232a2f'],
        [1.04, '#60666b'],
      ] as const)
        drum(a, a + 0.045, 0.337, col);
      for (let j = 0; j < 5; j++) {
        const a = (j * 2 * pi) / 5 + 0.23;
        g.rod(
          [x + cos(a) * 0.315, 0.13, z + sin(a) * 0.315],
          [x + cos(a) * 0.315, 1.13, z + sin(a) * 0.315],
          0.044,
          '#2e3541',
          5,
        );
      }
      for (const k of [-1, 1]) {
        const front = z + k * 0.324;
        g.box(x, 0.626, front, 0.25, 0.24, 0.021, '#d39756', 0, 0, 0.785);
        g.box(x, 0.626, front + k * 0.014, 0.2, 0.2, 0.02, '#25222a', 0, 0, 0.785);
        g.box(x, 0.665, front + k * 0.031, 0.042, 0.097, 0.012, '#ffc475');
        g.box(x, 0.569, front + k * 0.031, 0.042, 0.038, 0.012, '#ffc475');
      }
    });
    const power = 0.68 + 0.24 * sin(t * 4 + id),
      color = aid ? '#7cf0c6' : '#ffa056';
    if (aid) plank(0.589, 0.26, 0.014, 0.031, color);
    else drum(1.382, 1.407, 0.089, color);
    g.glow(x, aid ? 0.6 : 1.4, z, aid ? 0.91 : 0.68, color, power);
  }
}
/** The embers and shrapnel of each ruptured cell, for eight seconds after. */
export function embers(t: number, _c: Camera, out: boolean) {
  for (const m of stores) {
    if (m.out !== out || m.type !== 'cell' || !(m.id in run.used)) continue;
    const u = t - run.used[m.id]!;
    if (u < 0 || u > 8) continue;
    if (u < 0.54) {
      const life = 1 - u / 0.54;
      if (!prefs.steady) g.light(m.x, 1, m.z, '#ff993d', 1.9 * life, 7.5, 'blast');
      ring(m.x, 0.115, m.z, 4.8 * ease(u / 0.54), '#ff7138', 27, 0.047 * life);
      g.glow(m.x, 0.81, m.z, 5.2, '#ff893a', 1.51 * life);
    }
    for (let i = 0; i < 29; i++) {
      const j = i + m.id * 40,
        a = j * 2.397,
        r = hashFloat(j),
        h = hashFloat(j + 14);
      const v0 = 1.63 + h * 5.2,
        flight = (v0 + Math.sqrt(v0 * v0 + 17.64)) / 12.6;
      let y = 0.7 + v0 * u - 6.3 * u * u;
      const b = u - flight,
        back = (v0 + 4.2) * 0.237,
        span = back / 6.3;
      if (b > 0) y = b < span ? back * b - 6.3 * b * b : 0;
      const len = (0.55 + 3.75 * r) * (1 - Math.exp(-u * 2.52));
      const x = m.x + cos(a) * len,
        z = m.z + sin(a) * len;
      if (!out && abs(x) > 2.56 && z > -53) continue;
      const w = (0.042 + 0.105 * h) * (1 - ease((u - 7) / 0.95));
      g.box(
        x,
        0.058 + y,
        z,
        w * 1.27,
        w * 0.45,
        w * (0.47 + r * 1.7),
        ['#833824', '#ca7331', '#3b4149', '#999589'][i % 4]!,
        a + min(u, flight + span) * 5,
        b < span ? a + u * 12 : 0.07,
      );
      if (u < 0.56 && i % 3 === 0) g.glow(x, y, z, 0.92, '#ffad64', 1 - u * 1.7);
    }
  }
}
/** The door's two leaves, `wide` apart from the middle and their latches drawn back by `unhook`. */
function leaves(wide: number, unhook: number, led: string) {
  for (const s of [-1, 1]) {
    const x = s * wide;
    const plate = (u: number, v: number, w: number, h: number, d: number, z: number, col: string, a = 0) =>
      g.box(x + s * u, v, z, w, h, d, col, 0, 0, s * a);
    plate(0, 2.03, 2.51, 4.16, 0.28, -80, '#18242e');
    for (let j = 0; j < 4; j++) {
      const y = 0.539 + j * 0.999;
      plate(0, y, 2.29, 0.954, 0.085, -79.835, '#485463');
      plate(0.01, y, 2.18, 0.855, 0.084, -79.789, j % 2 ? '#283a45' : '#31414d');
      for (const k of [-1, 1]) plate(k * 0.897, y, 0.063, 0.66, 0.032, -79.736, '#17212c');
      for (let k = 0; k < 3; k++) plate(0.64, y + 0.09 - 0.083 * k, 0.25, 0.039, 0.027, -79.737, '#101c27');
    }
    plate(-1.14, 2, 0.1, 4.08, 0.082, -79.703, '#131e28');
    for (let j = 0; j < 14; j++)
      plate(-1.14, 0.152 + j * 0.285, 0.097, 0.15, 0.02, -79.651, j % 2 ? '#bb8852' : '#956539', -0.36);
    for (const k of [-1, 1]) {
      plate(0.05, 2 + k * 1.58, 2.03, 0.167, 0.145, -79.615, '#16222d');
      plate(0.05, 2 + k * 1.56, 1.88, 0.081, 0.037, -79.522, '#73828a');
      for (let j = 0; j < 2; j++) plate(-0.62 + j * 1.2, 2 + k * 1.58, 0.18, 0.24, 0.19, -79.55, '#334354');
      plate(-0.14, 2 + k * 0.989, 1.71, 0.107, 0.08, -79.653, '#50616b', 0.24 * k);
    }
    plate(-0.45, 2, 0.905, 0.763, 0.16, -79.541, '#101d29');
    plate(-0.45, 2, 0.818, 0.636, 0.08, -79.441, '#364353');
    for (const k of [-1, 1]) {
      const u = -0.811 + 0.61 * unhook;
      plate(u, 2 + k * 0.194, 0.92, 0.153, 0.131, -79.36, '#c18547');
      plate(u - 0.252, 2 + k * 0.194, 0.232, 0.159, 0.141, -79.344, '#5c605c');
    }
    plate(-0.46, 2, 0.68, 0.067, 0.03, -79.33, led);
    for (let k = 0; k < 3; k++) g.box(s * (0.32 + k * 0.57), 4.25, -79.31, 0.34, 0.086, 0.04, led);
  }
}

// Heavy two-leaf pressure seal. Its latch drives, pistons and guide teeth
// stay independent of the static hull. All clearance follows run.door.
/** The vault's pressure seal, opening with `run.door`. */
export function aperture() {
  const move = run.door,
    open = ease((move - 0.13) / 0.87),
    unhook = ease(move / 0.18);
  const warm = move > 0;
  g.cache('seal-housing', () => {
    for (const j of [-1, 1]) {
      const x = 2.65 * j;
      g.box(x, 2.16, -79.79, 0.51, 4.32, 0.58, '#18232d');
      g.box(x, 2.12, -79.46, 0.36, 4.23, 0.08, '#46545c');
      g.box(x, 2.28, -79.395, 0.18, 3.32, 0.08, '#0a1823');
      for (let i = 0; i < 6; i++) g.box(x, 1.08 + i * 0.47, -79.32, 0.135, 0.388, 0.065, '#7e8482');
      for (let i = 0; i < 3; i++) g.box(x, 0.16 + i * 0.19, -79.29, 0.46, 0.078, 0.17, '#776347');
    }
    g.box(0, 4.37, -79.9, 5.7, 0.76, 0.77, '#202938');
    g.box(0, 4.1, -79.46, 5.28, 0.1, 0.2, '#677074');
    for (let i = 0; i < 23; i++) g.box((i - 11) * 0.202, 4.4, -79.45, 0.107, 0.28, 0.053, '#111a25', 0, 0, -0.25);
    for (let j = 0; j < 4; j++) g.box(0, 0.018, -80.45 + j * 0.21, 4.84, 0.018, 0.084, '#4b5356');
  });
  const led = warm ? '#9feade' : '#e49753';
  const wide = 1.25 + open * 2.65;
  // The leaves stand still but for the few seconds they take to open.
  const draw = () => leaves(wide, unhook, led);
  if (move === 0 || move === 1) g.cache('seal-leaves', draw, String(move), 'visible');
  else draw();
  for (const s of [-1, 1]) {
    g.glow(s * (wide - 0.46), 2, -79.26, 0.89, led, 0.54);
    if (warm) for (let k = 0; k < 3; k++) g.glow(s * (0.32 + k * 0.57), 4.25, -79.28, 0.61, led, 0.7);
  }
  if (warm && move < 1) {
    for (let i = 0; i < 22; i++) {
      const v = (move * 1.9 + i * 0.13) % 1;
      g.glow(
        (i % 2 ? 1 : -1) * (0.12 + open * 2.23 + 0.2 * sin(i)),
        0.07 + v * 2.75,
        -79.45 + v * 0.83,
        1.24,
        '#a3c8ce',
        (1 - v) * 0.29,
      );
    }
  }
  // The delivery collar is open behind the pilot. Mark its working range
  // on the deck and keep the forward interlock visible until collection.
  if (['survivors', 'throw', 'inbound', 'heavy', 'vault'].includes(run.step)) {
    const locked = run.step !== 'vault';
    g.cache(
      'drop-collar',
      () => {
        const { near, far } = dropLane;
        for (const side of [-1, 1]) {
          g.box(2.14 * side, 0.014, (near + far) / 2, 0.09, 0.014, near - far, '#bf853e');
          for (const z of [near, far]) g.box(1.65 * side, 0.015, z, 1.06, 0.014, 0.11, '#ffcc77');
        }
        if (!locked) pressureGate(g, -53.2, false);
      },
      locked ? 'drop' : 'enter',
    );
    if (locked) pressureGate(g, -53.2, true);
  }
  if (['awaken', 'boss', 'exit'].includes(run.step))
    g.cache('seal-inner', () => {
      g.box(0, 2.5, -51.7, 8.2, 5.1, 0.3, '#1a2731');
      for (let j = 0; j < 9; j++) {
        g.box(0, j * 0.6, -51.91, 8.2, 0.51, 0.12, '#31424b');
        for (const s of [-1, 1]) g.box(s * 0.22, j * 0.6, -52.03, 0.155, 0.39, 0.09, '#a9764c', 0, 0, -0.26);
      }
      for (const s of [-1, 1]) g.box(s * 1.34, 2.1, -52.04, 0.076, 2.68, 0.1, '#b06747');
    });
}
