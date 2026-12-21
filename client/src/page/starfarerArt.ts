// Sol Court's roster and field ID use the same face, faction uniform and fitted limbs.
import { load } from '../platform/portrait/atlas.ts';
import { badgeHeight, badgeWidth, badgeState, drawPortraitBadge } from '../platform/portrait/badge.ts';
import { portrait } from '../platform/portrait/head.ts';
import { C, painter } from '../platform/portrait/painter.ts';
import type { Condition } from '../platform/portrait/portraitMood.ts';
import { rankForService } from '../platform/serviceRank.ts';
import { starfarerHead, starfarerLook, factions } from '../platform/portrait/config.ts';
import { artAt } from '../platform/art.ts';

const emblems = ['pause/faction-0', 'pause/faction-1', 'pause/faction-2', 'pause/faction-3'] as const;

const width = 52,
  height = 67;

export function factionGlyph(faction: string): string {
  const emblem = emblems[factions.findIndex((name) => name === faction)];
  return emblem
    ? `<svg viewBox="0 0 128 128" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><image href="${artAt(emblem)}" width="128" height="128"/></svg>`
    : '';
}

// Each Sol Court crop has a five-byte header, then RGBA pixels in row order.
export function* starfarerStrips(bytes: Uint8ClampedArray<ArrayBuffer>) {
  for (let i = 0; i < bytes.length;) {
    const style = bytes[i++]!,
      x = bytes[i++]!,
      y = bytes[i++]!,
      w = bytes[i++]!,
      h = bytes[i++]!;
    const end = i + w * h * 4;
    if (!w || !h || style >= 48 || x + w > width || y + h > height || end > bytes.length)
      throw Error('Invalid Starfarer sprite crop');
    yield { style, x, y, w, h, rgba: bytes.subarray(i, end) };
    i = end;
  }
}

async function loadSheet(): Promise<OffscreenCanvas> {
  const response = await fetch(artAt('pause/starfarers'));
  if (!response.ok) throw Error('Starfarer sprites failed to load');
  const bytes = new Uint8ClampedArray(await response.arrayBuffer());
  if (!bytes.length) throw Error('Missing Starfarer sprite data');
  const sheet = new OffscreenCanvas(width * 8, height * 6);
  const ctx = sheet.getContext('2d')!;
  for (const { style, x, y, w, h, rgba } of starfarerStrips(bytes)) {
    const sprite = new ImageData(rgba, w, h);
    ctx.putImageData(sprite, (style % 8) * width + x, (style >> 3) * height + y);
  }
  return sheet;
}

let atlas: Promise<OffscreenCanvas> | undefined;
function spriteSheet(): Promise<OffscreenCanvas> {
  return (atlas ??= loadSheet().catch((error: unknown) => {
    // Concurrent panels share a single load. A failed request can retry on the next opening.
    atlas = undefined;
    throw error;
  }));
}

export interface PortraitCondition {
  hp: number;
  maxHp?: number;
  tired?: boolean;
  time?: number;
  hurt?: number;
  aim?: number;
  dead?: number;
  repair?: number;
  amount?: number;
  incoming?: Condition['incoming'];
}

type Subject = { seed: number; faction: string; bionics: readonly string[]; points: number };

/** The same 56 px head, 61 × 60 frame and live insignia as fieldVitals. Freeze on the mission tick. */
async function drawPhoto(canvas: HTMLCanvasElement, soldier: Subject, run: PortraitCondition) {
  await load();
  const {
    hp,
    tired = false,
    time = 0,
    aim = 0,
    dead = 0,
    hurt = 0,
    repair = -1,
    amount = 0,
    incoming = [],
    maxHp = 100,
  } = run;
  const face = portrait(starfarerLook(soldier.seed, soldier.faction), time, false, undefined, {
    p: { hp, tired },
    t: time,
    aim,
    dead,
    hurt,
    repair,
    amount,
    incoming,
  });
  framePortrait(
    canvas,
    { portrait: face, soldierRank: rankForService(soldier.points) },
    badgeState(hp, maxHp, hurt).accent,
  );
}

// The owner has a saved look and no field rank or damage state.
export async function drawCommanderFace(canvas: HTMLCanvasElement, look: Readonly<Record<string, number>>) {
  await load();
  framePortrait(canvas, { portrait: portrait(look, 0, false) }, C.gold);
}

function framePortrait(canvas: HTMLCanvasElement, identity: Parameters<typeof drawPortraitBadge>[4], accent: string) {
  canvas.width = badgeWidth;
  canvas.height = badgeHeight;
  // Composite on the same surface as the HUD. DOM canvas clips can antialias the bottom bevel differently.
  const badge = new OffscreenCanvas(badgeWidth, badgeHeight);
  const ctx = badge.getContext('2d')!;
  const target = canvas.getContext('2d');
  if (!target) throw Error('Starfarer portrait canvas unavailable');
  const pen = painter(
    {
      rect(x, y, w, h, colour) {
        ctx.fillStyle = colour;
        ctx.fillRect(x, y, w, h);
      },
      icon() {
        throw Error('An identity badge cannot contain a weapon icon');
      },
    },
    { glyphs: {} },
  );
  drawPortraitBadge(ctx, pen, 0, 0, identity, accent);
  target.drawImage(badge, 0, 0);
}

/** Only the full figure uses the 52 × 67 Sol Court sprite. */
export async function drawStarfarer(
  canvas: HTMLCanvasElement,
  soldier: Subject,
  mode: 'body' | 'portrait',
  condition: PortraitCondition = { hp: 100 },
): Promise<void> {
  if (mode === 'portrait') return drawPhoto(canvas, soldier, condition);
  canvas.width = width;
  canvas.height = height;
  const faction = factions.findIndex((name) => name === soldier.faction);
  const ctx = canvas.getContext('2d');
  if (!ctx || faction < 0) return;
  const sheet = await spriteSheet();
  const head = starfarerHead(soldier.seed, soldier.faction);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const layer = (style: number, x: number, y: number, w: number, h: number, mirror = false) => {
    ctx.save();
    if (mirror) {
      ctx.translate(width + 1, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(sheet, (style % 8) * width + x, (style >> 3) * height + y, w, h, x, y, w, h);
    ctx.restore();
  };
  layer(head, 0, 0, width, 15);
  layer(faction, 0, 15, width, height - 15);
  // The front-facing actor’s left is on screen right.
  for (const limb of soldier.bionics) {
    if (limb === 'left arm' || limb === 'right arm') layer(4, 34, 22, 7, 15, limb === 'right arm');
    if (limb === 'left leg' || limb === 'right leg') layer(41, 15, 42, 11, 22, limb === 'left leg');
  }
  ctx.restore();
}
