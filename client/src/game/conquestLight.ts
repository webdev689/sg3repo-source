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
  for (const radius of [122, 183, 190, 224])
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
  // Four feeds step down from the cold bus into a single optical well.
  for (const side of [-1, 1]) {
    for (const vertical of [-1, 1]) {
      const horizontal = (distance: number) => x + side * distance;
      ui.line(horizontal(276), y + vertical * 16, horizontal(146), y + vertical * 16, '#4fc4f9a1', 2);
      ui.line(horizontal(146), y + vertical * 16, horizontal(128), y + vertical * 34, '#4fc4f9a1', 2);
      ui.line(horizontal(128), y + vertical * 34, horizontal(69), y + vertical * 34, '#89f6fbc3', 2);
    }
  }
  // Stop the grid and traces at the outer edge of the housing. Each iris
  // blade catches the light on its leading edge. No second luminous origin.
  ui.circle(x, y, 76, '#020b14');
  ui.glow(x, y, 138, '#177fcc8c');
  for (const radius of [74, 59, 35]) halo(ui, x, y, radius, radius, '#79dfffab', 0, PI * 2, 2);
  for (let i = 0; i < 12; i++) {
    const start = (PI * i) / 6;
    const spoke = (radius: number, turn: number): XY => [
      x + radius * cos(start + turn),
      y + radius * sin(start + turn),
    ];
    const inner = spoke(37, 0.29),
      outer = spoke(56, 0.02);
    const tip = spoke(56, 0.48),
      foot = spoke(37, 0.75);
    ui.triangle(inner, outer, tip, '#4fc3dd', '#1e6b8f', '#12304a');
    ui.triangle(inner, tip, foot, '#4fc3dd', '#12304a', '#0e2d4d');
    ui.line(...inner, ...outer, '#a5f6ff', 2);
    halo(ui, x, y, 66, 66, i % 3 ? '#49baffad' : '#ffce7f', start + 0.055, start + 0.46, 5);
    if (i % 3 === 0) {
      ui.line(...spoke(81, 0), ...spoke(100, 0), '#80e3ff', 2);
      ui.line(...spoke(103, 0), ...spoke(107, 0), '#f4e6be', 3);
    }
  }
  ui.circle(x, y, 32, '#071827');
  ui.glow(x, y, 52, '#36b8ff');
  halo(ui, x, y, 24, 24, '#aeffff', 0, PI * 2, 2);
  ui.glow(x, y, 26, '#b5ffff');
  ui.circle(x, y, 8, '#e0ffff');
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

/** A thin optical rim with short alignment marks. The map still owns every pixel
 * of the sheet, including its targets and the native lower command bar. */
export function projectionRim(ui: Paint, width: number, height: number) {
  ui.rect(0, 0, width, 1, '#87f0fac0');
  ui.rect(0, height - 1, width, 1, '#87f0fac0');
  ui.rect(0, 1, 1, height - 2, '#5dc4e480');
  ui.rect(width - 1, 1, 1, height - 2, '#5dc4e480');
  const w = Math.min(34, Math.round(width * 0.032));
  for (const side of [-1, 1]) {
    const x = side < 0 ? 0 : width - w;
    for (const end of [-1, 1]) {
      ui.rect(x, end < 0 ? 0 : height - 2, w, 2, '#a2f5ff');
      ui.rect(side < 0 ? 0 : width - 2, end < 0 ? 0 : height - 13, 2, 13, '#a2f5ff');
    }
  }
  const mid = Math.round(width / 2);
  // The beam couples to the same centerline at every panel width. Keep all
  // alignment marks inside the existing frame, clear of the command bar.
  ui.gradient(mid - 44, height - 6, 88, 6, '#63ebff00', '#55dcff42');
  ui.rect(mid - 20, height - 2, 40, 2, '#bcf8ff');
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++)
      ui.rect(mid + side * (28 + 9 * i) - 3, height - 2, 6, 2, i === 2 ? '#ffce7f' : '#57cfe8');
    const edge = side < 0 ? 0 : width - 2;
    const center = Math.round(height / 2);
    for (const offset of [-8, 0, 8]) ui.rect(edge, center + offset - 2, 2, 5, '#acebff');
  }
}
