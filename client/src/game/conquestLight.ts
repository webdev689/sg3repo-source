import { CHART_GLASS } from '../platform/vessel.ts';
// The projector is a drawing on the actual Keel glass. Its light, like the
// chart, uses only the pass's existing vertices, glows and colour ramp.
import type { Paint, XY } from './conquestTypes.ts';

const { sin, cos, PI } = Math;

export function halo(
  ui: Paint,
  x: number,
  y: number,
  w: number,
  h: number,
  ink: string,
  start = 0,
  end = 2 * PI,
  weight = 1,
) {
  const step = Math.ceil((end - start) * Math.sqrt(w) * 1.1);
  let last: XY = [x + w * cos(start), y + h * sin(start)];
  for (let i = 1; i <= step; i++) {
    const angle = start + (i * (end - start)) / step;
    const next: XY = [x + w * cos(angle), y + h * sin(angle)];
    ui.line(last[0], last[1], next[0], next[1], ink, weight);
    last = next;
  }
}

/** Static 768 x 480 table texture under the active lens. */
export function emitter(ui: Paint) {
  const x = 384,
    y = 240;
  ui.rect(0, 0, 768, 480, '#020912');
  ui.glow(x, y, 334, '#075db485');
  for (let i = -11; i <= 11; i++) {
    ui.line(x + 32 * i, 12, x + 32 * i, 468, '#5fb7ee19');
    if (Math.abs(i) < 8) ui.line(12, y + 32 * i, 756, y + 32 * i, '#5fb7ee19');
  }
  for (const radius of [42, 58, 122, 183, 190, 224])
    halo(ui, x, y, radius, radius, radius === 190 ? '#76f4ff9c' : '#7ae4f65e', 0, PI * 2, 2);
  for (let i = 0; i < 90; i++) {
    const angle = (2 * PI * i) / 90;
    const point = (radius: number): XY => [x + radius * cos(angle), y + radius * sin(angle)];
    ui.line(...point(194), ...point(i % 5 ? 200 : 214), '#8ee9fd92', 2);
    if (i % 15 === 0) {
      halo(ui, x, y, 169, 169, '#94f3f9ad', angle, angle + 0.44, 4);
      const [a, b] = point(122);
      ui.glow(a, b, 31, '#53e8ffe0');
      ui.circle(a, b, 4, '#bdf7ff');
    }
  }
  for (const side of [-1, 1]) {
    const port = x + side * CHART_GLASS.port;
    for (const offset of [-1, 1]) {
      const slit = y + offset * CHART_GLASS.slit;
      ui.line(port, slit, x + side * 229, slit, '#5ba7e779', 2);
      ui.line(x + side * 229, slit, x + side * 196, slit - offset * 33, '#5ba7e779', 2);
      for (let i = 0; i < 4; i++) {
        const lamp = port + side * (5 + i * 8);
        ui.line(lamp, slit - 5, lamp, slit + 5, i === 0 ? '#caf1ff' : '#458bbb', 4);
      }
    }
    ui.glow(port, y, 63, '#287ec79b');
    ui.line(port - side * 56, y, port + side * 7, y, '#7bd9ffc9', 2);
    ui.circle(port, y, 4, '#ebfaff');
  }
  ui.glow(x, y, 136, '#1479d6');
  ui.glow(x, y, 57, '#93eeff');
  for (const radius of [18, 21, 33]) halo(ui, x, y, radius, radius, '#affaffd1', 0, PI * 2, 2);
  ui.circle(x, y, 7, '#e0ffff');
}

/** A thin reference plane beneath the rotating globe. No surface target is moved. */
export function meridian(ui: Paint, x: number, y: number, radius: number, time: number) {
  ui.glow(x, y, radius * 1.71, '#187aeb56');
  const turn = time * 0.043;
  const ring = radius * 1.054;
  halo(ui, x, y, ring, ring, '#8edcff52');
  for (let i = 0; i < 4; i++) {
    const angle = turn + (i * PI) / 2;
    halo(ui, x, y, ring, ring, '#b6efffc5', angle, angle + 0.26, 1.7);
    halo(ui, x, y, ring, ring, '#a6e9ff9e', angle + 0.28, angle + 0.31, 1.7);
  }
  const marks = radius < 140 ? 48 : 96;
  for (let i = 0; i < marks; i++) {
    const angle = (i * PI * 2) / marks;
    const major = i % (marks / 12) === 0;
    const tip = major ? 1.102 : 1.072;
    ui.line(
      x + cos(angle) * ring,
      y + sin(angle) * ring,
      x + cos(angle) * radius * tip,
      y + sin(angle) * radius * tip,
      major ? '#b1edffc0' : '#97cafc5b',
    );
  }

  // The light well stays under the sphere as its surface turns. The sphere
  // occludes the upper ends of the beams when it is drawn next.
  const base = y + radius * 1.085;
  const width = radius * 0.43;
  const high = width * 0.13;
  ui.glow(x, base, width * 0.87, '#287fff69');
  for (const scale of [0.49, 0.75, 1, 1.055])
    halo(ui, x, base, width * scale, high * scale, scale === 1 ? '#94edffd6' : '#59b1f498');
  for (const side of [-1, 1]) {
    ui.triangle(
      [x + side * width, base],
      [x + side * radius * 0.82, y + radius * 0.41],
      [x, base],
      '#67bfff38',
      '#3090ed00',
      '#61dfff1a',
    );
    for (let i = 0; i < 7; i++) {
      const spread = (i + 1) / 7;
      ui.line(
        x + side * width * spread,
        base,
        x + side * radius * spread * 0.81,
        y + radius * 0.51,
        i === 6 ? '#8ad9ff7c' : '#79d5ff28',
      );
    }
  }
  ui.line(x - width * 0.47, base, x + width * 0.47, base, '#b8f5ffd1', 1.5);
}
