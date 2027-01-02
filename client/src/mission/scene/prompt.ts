// What a key does now: one plate for every field prompt, with the command strip's bevel and raised keys. Words are in
// Space Grotesk and readings in DM Mono, as on the caption plate.
import { fieldMotion } from '../hudMotion.ts';
import { drawPilotGlyph } from '../../platform/pilotGlyph.ts';
import { C } from '../arms/painter.ts';
import type { Ctx } from './frame.ts';
import { fieldPen } from './gear.ts';
import type { Edges } from './screen.ts';

/** The shared lane above the command strip, between equipment and the right thumb. */
export function fieldLane(edge: Edges, touch: boolean) {
  return { center: 384 + edge.x, left: 233 + edge.l, right: (touch ? 511 : 584) + edge.r };
}

export interface PromptLook {
  /** Where the plate is centered, and the room it keeps to. */
  center: number;
  left: number;
  right: number;
  top: number;
  touch: boolean;
  /** 14 where the prompt is the only thing on the screen's foot. */
  size?: 12 | 14;
  tone?: string;
  /** The key only leads to the action: walk there first. */
  quiet?: boolean;
  /** A figure after the words. */
  reading?: string;
  /** The way to go, radians from ahead, drawn before the reading. */
  heading?: number;
  /** A rail along the foot, 0 to 1. */
  progress?: number;
  /** The named commander in the first step. An offset is only needed if more words follow the name. */
  pilot?: { part: 'action' | 'detail'; end?: number };
}

/** A line's parts, written as the wrist writes it: `E   Resupply · Health + grenades`, a wider gap between two keys. */
export function promptParts(line: string) {
  return line.split(/ {5,}/).map((step) => {
    const at = step.search(/ {3}/);
    const [action = '', ...detail] = step.slice(at < 0 ? 0 : at + 3).split(' · ');
    return { key: at < 0 ? '' : step.slice(0, at).toUpperCase(), action, detail: detail.join(' · ') };
  });
}

export function promptArrow(ctx: Ctx, x: number, y: number, heading: number, tone: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(5, 5);
  ctx.lineTo(0, 2.5);
  ctx.lineTo(-5, 5);
  ctx.closePath();
  ctx.fillStyle = tone;
  ctx.fill();
  ctx.restore();
}

/** A plate that can be up beside another fades by a `key` of its own. */
export function drawPrompt(ctx: Ctx, line: string, look: PromptLook, key = 'prompt') {
  fieldMotion.draw(ctx, key, () => plate(ctx, line, look), 5);
}
function plate(ctx: Ctx, line: string, look: PromptLook) {
  const { center, left, right, top, touch, size = 12, quiet, reading, heading, progress } = look;
  const steps = promptParts(line);
  const tone = look.tone ?? (steps.some((step) => step.key) ? C.teal : C.gold);
  const pen = fieldPen(ctx, { glyphs: {} });
  const plate = size * 2 + 2;
  const mid = plate / 2;
  const tall = size + 4;
  const runs: { width: number; gap: number; paint: (x: number) => void }[] = [];
  const measure = (words: string, px: number, face: string) => {
    ctx.font = `${px}px ${face}, sans-serif`;
    return Math.ceil(ctx.measureText(words).width);
  };
  const write = (words: string, px: number, face: string, color: string, gap: number) =>
    runs.push({
      width: measure(words, px, face),
      gap,
      paint(x) {
        ctx.font = `${px}px ${face}, sans-serif`;
        ctx.fillStyle = color;
        ctx.fillText(words, x, mid + px * 0.36);
      },
    });
  const rule = () => runs.push({ width: 1, gap: 9, paint: (x) => pen.box(x, mid - 6, 1, 12, C.lip) });
  const phrase = (step: number, part: 'action' | 'detail', words: string, px: number, color: string, gap: number) => {
    const pilot = step === 0 && look.pilot?.part === part ? look.pilot : undefined;
    write(words.slice(0, pilot?.end), px, 'Space', color, gap);
    if (pilot) {
      runs.push({ width: size, gap: 2, paint: (x) => drawPilotGlyph(ctx, x, mid - Math.round(size * 0.75), size) });
      if (pilot.end !== undefined) write(words.slice(pilot.end), px, 'Space', color, 0);
    }
  };

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  steps.forEach(({ key, action, detail }, i) => {
    if (i) rule();
    if (key) {
      const wide = Math.max(tall, measure(key, size - 2, 'Space') + 10);
      runs.push({
        width: wide,
        gap: 9,
        paint(x) {
          // A finger's button is drawn as the round button it names. A key stands out from the plate.
          if (touch) pen.bevel(x, mid - tall / 2, wide, tall, 5, quiet ? C.blue : C.teal, quiet ? C.steel : '#124347');
          else {
            pen.bevel(x, mid - tall / 2, wide, tall, 2, C.night, quiet ? C.steel : C.ice);
            pen.box(x + 2, mid + tall / 2 - 3, wide - 4, 2, quiet ? C.night : C.blue);
          }
          ctx.font = `${size - 2}px Space, sans-serif`;
          ctx.fillStyle = touch || quiet ? C.ice : C.night;
          ctx.textAlign = 'center';
          ctx.fillText(key, x + wide / 2, mid + (size - 2) * 0.36 - (touch ? 0 : 1));
          ctx.textAlign = 'left';
        },
      });
    }
    phrase(i, 'action', action, size, C.hot, key ? 7 : 9);
    if (detail) {
      rule();
      phrase(i, 'detail', detail, size - 1, C.cloud, 9);
    }
  });
  if (reading) {
    if (heading !== undefined) {
      rule();
      runs.push({ width: 10, gap: 9, paint: (x) => promptArrow(ctx, x + 5, mid, heading, tone) });
    }
    write(reading, size - 1, 'DM', tone, 9);
  }

  const width = runs.reduce((sum, run) => sum + run.gap + run.width, 10);
  const fit = Math.min(1, (right - left) / width);
  const span = width * fit;
  const x = Math.round(Math.max(left + span / 2, Math.min(right - span / 2, center)) - span / 2);
  ctx.translate(x, Math.round(top + (plate * (1 - fit)) / 2));
  ctx.scale(fit, fit);
  pen.bevel(0, 0, width, plate + (progress === undefined ? 0 : 4), 5, C.ink, C.glass, true);
  pen.box(6, 1, 21, 1, tone);
  let at = 0;
  for (const run of runs) {
    run.paint(at + run.gap);
    at += run.gap + run.width;
  }
  if (progress !== undefined) {
    ctx.fillStyle = C.steel;
    ctx.fillRect(7, plate - 1, width - 14, 3);
    ctx.fillStyle = tone;
    ctx.fillRect(7, plate - 1, (width - 14) * Math.max(0, Math.min(1, progress)), 3);
  }
  ctx.restore();
}
