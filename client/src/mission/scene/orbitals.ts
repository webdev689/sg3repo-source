// Four vessel hardpoints. Readiness, the selected payload and the support clock
// are all replicated by the room. Confirming a slot cannot start a cast.
import { armCommand, projection, type Wrist } from '../wrist.ts';
import { gold, ice, ink, rect, red, text, white } from './draw.ts';
import { Arms } from './elsewhere.ts';
import { ctx, padMode, run, touchMode } from './frame.ts';
import { clamp } from './shared.ts';

const rows = [
  {
    name: 'Gatling',
    color: gold,
    zone: 'Vault approach',
    detail: '72 rounds',
  },
  {
    name: 'Field supplies',
    color: '#80e2ae',
    zone: 'Raum surface',
    detail: '40 HP + frags',
  },
  {
    name: 'Kinetic strike',
    color: '#ff967c',
    zone: 'Raum surface',
    detail: 'Clear 8 m',
  },
  {
    name: 'Empty slot',
    color: '#7f96ab',
    zone: 'No payload',
    detail: 'Unassigned',
  },
] as const;
const dim = '#b9cad6';
function icon(index: number, x: number, y: number, size: number) {
  const tone = rows[index]!.color;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  if (index === 0) {
    const sprite = Arms.pickupArt('Gatling');
    if (sprite) ctx.drawImage(sprite, -50, -22, 100, 44);
  } else if (index === 1) {
    rect(-22, -13, 44, 30, '#304756');
    rect(-24, -16, 48, 5, '#728998');
    for (const side of [-1, 1]) {
      rect(side * 16 - 2, -15, 4, 32, '#9ab3b3');
      rect(side * 16 - 3, -12, 6, 5, '#274447');
    }
    rect(-8, -1, 16, 5, tone);
    rect(-2, -7, 5, 17, tone);
  } else if (index === 2) {
    ctx.strokeStyle = tone;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 12, 24, 6.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = -1; i < 2; i++) {
      const z = i * 10;
      ctx.save();
      ctx.translate(z, i === 0 ? 9 : 4);
      ctx.rotate(0.44);
      rect(-1, -28, 2, 26, '#bc695d');
      rect(-2, -14, 4, 13, tone);
      rect(-1, -7, 2, 6, white);
      ctx.restore();
    }
  } else {
    rect(-11, -1, 22, 2, tone);
    rect(-1, -11, 2, 22, tone);
  }
  ctx.restore();
}
function status(index: number): string {
  const support = run.support;
  if (!support || index === 3) return 'EMPTY';
  if (support.flight?.slot === index + 1 || (index === 0 && run.step === 'inbound')) return 'INBOUND';
  if (support.selected === index + 1) return 'ARMED';
  if (index === 1 && support.crate) return 'ON GROUND';
  if (index === 2 && !support.strikes && ['pad', 'siege'].includes(run.step)) return 'SPENT';
  const left = support.cooldown[index] ?? 0;
  if (left > 0) return Math.ceil(left) + ' S';
  if (support.available[index]) return 'READY';
  if (index === 0 && run.ammo.Gatling !== undefined) return 'DELIVERED';
  return 'LOCKED';
}
export function orbitals(w: Wrist) {
  const index = w.slot,
    spec = rows[index]!,
    support = run.support;
  const select = armCommand(support, index);
  const active = select === 'cancelOrbital';

  const x = projection.slots,
    y = projection.slotY;
  const focused = w.focus === 'orbitals';
  const accent = spec.color;
  rect(x + 3, 170, 237, 0.6, '#6cffff70');
  text('ORBITALS', x + 4, 189, 12.5, '#82fff4', 'left', 'Space');
  const prompt = touchMode
    ? ''
    : padMode
      ? focused
        ? '↑ ↓  SELECT'
        : 'RB  SELECT'
      : focused
        ? '↑ ↓  SELECT'
        : 'O  SELECT';
  text(prompt, 712, 188, 9.6, ice, 'right');
  rows.forEach(({ color }, i) => {
    const left = x + projection.stride * i + 2;
    const current = index === i,
      usable = !!armCommand(support, i);
    const label = status(i);
    const tint = current ? color : usable ? ice : '#a9cdcc';
    rect(left, y, 56, 53, current ? color + '2c' : '#43d9d409');
    rect(left, y + 52, 56, current ? 1.8 : 0.7, tint);
    if (current) {
      rect(left, y, 56, 0.75, color);
      for (const side of [left, left + 55]) rect(side, y, 1, 53, color);
    }
    ctx.save();
    if (!usable) ctx.globalAlpha *= 0.66;
    icon(i, left + 28, y + 18, i === 0 ? 0.52 : 0.73);
    ctx.restore();
    text(label, left + 28, y + 45, label.length > 7 ? 8 : 9.1, tint, 'center');
    const cd = support?.cooldown[i] ?? 0;
    if (cd > 0) rect(left, y + 51, 56 * clamp(1 - cd / (i === 1 ? 18 : 20)), 1.8, color);
  });
  text(spec.name, x + 4, 275, 13, white, 'left', 'Space');
  const info = select ? spec.detail : status(index) === 'LOCKED' ? spec.zone : status(index);
  text(
    info + (index === 2 && select ? '  /  ' + (support?.strikes ?? 0) + ' left' : ''),
    713,
    275,
    10.1,
    index === 2 && select ? red : dim,
    'right',
  );
  const label = select
    ? active
      ? 'DISARM'
      : 'ARM BEACON'
    : support?.flight
      ? 'BEACON IN FLIGHT'
      : index === 1 && support?.crate
        ? 'COLLECT SUPPLIES'
        : index === 3
          ? 'NO PAYLOAD'
          : index === 0 && run.ammo.Gatling !== undefined
            ? 'GATLING DELIVERED'
            : status(index) === 'LOCKED'
              ? 'OFFLINE'
              : status(index);
  const prefix = touchMode || !select || !focused ? '' : padMode ? '[A]  ' : '[E]  ';
  const top = projection.buttonY;
  rect(x + 2, top, 239, 39, select ? accent : '#4598a02d');
  if (!select) {
    rect(x + 2, top, 239, 0.6, '#82ced277');
    rect(x + 2, top + 39, 239, 0.6, '#82ced277');
  }
  text(prefix + label, 596, top + 24, 12.3, select ? ink : dim, 'center', 'Space');
}
