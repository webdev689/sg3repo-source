// Sol Court's roster and field ID use the same face, faction uniform and fitted limbs.
import { load, rig, skins } from '../platform/portrait/atlas.ts';
import { badgeHeight, badgeWidth, badgeState, drawPortraitBadge } from '../platform/portrait/badge.ts';
import { height as headHeight, nativeHead, wardrobe, width as headWidth } from '../platform/portrait/fieldHead.ts';
import { portrait } from '../platform/portrait/head.ts';
import { C, painter } from '../platform/portrait/painter.ts';
import type { Condition } from '../platform/portrait/portraitMood.ts';
import { rankForService } from '../../../shared/crew/serviceRank.ts';
import { starfarerLook, factions } from '../../../shared/crew/portrait.ts';
import { style, type Ramp } from '../../../shared/crew/look.ts';
import { artAt, fetchArt } from '../platform/art.ts';

import { emblems } from '../platform/envoys.ts';

const width = 52,
  height = 67;
/** Where a soldier's own head cell lies on the figure, so its chin meets the collar. */
export const headAt = [-22, -10] as const;
/** Which of the crew's skin tones the uniforms' bare skin is painted in. */
const uniformTone = 2;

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

const channels = (color: string) => [1, 3, 5].map((from) => parseInt(color.slice(from, from + 2), 16));

/** The skin a uniform leaves bare, its neck and a Crimson's arms, is painted in one tone of the crew's, `drawn`. Each
 *  texel on that ramp takes the same place on the recruit's own, `worn`; cloth is on neither. */
export function toned(rgba: Uint8ClampedArray, drawn: Ramp, worn: Ramp): void {
  const [from, onto] = [drawn.map(channels), worn.map(channels)];
  for (let i = 0; i < rgba.length; i += 4) {
    const red = rgba[i]!,
      above = from.findIndex((color, index) => index > 1 && color[0]! >= red);
    // Below the ramp's second color it is as dark as any seam.
    if (!rgba[i + 3] || above < 0 || red < from[1]![0]! - 3) continue;
    const [low, high] = [from[above - 1]!, from[above]!],
      part = (red - low[0]!) / (high[0]! - low[0]!);
    const along = (ramp: number[][], channel: number) =>
      ramp[above - 1]![channel]! + part * (ramp[above]![channel]! - ramp[above - 1]![channel]!);
    if ([1, 2].some((channel) => Math.abs(along(from, channel) - rgba[i + channel]!) > 10)) continue;
    for (const channel of [0, 1, 2]) rgba[i + channel] = along(onto, channel);
  }
}

async function loadSheet(): Promise<OffscreenCanvas> {
  const bytes = new Uint8ClampedArray(await (await fetchArt('pause/starfarers')).arrayBuffer());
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
  readonly maxHp?: number;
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
    soldier: { maxHp },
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

/** Only the full figure uses the 52 × 67 Sol Court sprite, for its faction's uniform and fitted limbs. The head is the
 *  recruit's own from the field. */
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
  const [sheet] = await Promise.all([spriteSheet(), load()]);
  const look = style(starfarerLook(soldier.seed, soldier.faction));
  const texels = nativeHead(rig, wardrobe(look), 0);
  const head = new OffscreenCanvas(headWidth, headHeight);
  head.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(texels.buffer), headWidth, headHeight), 0, 0);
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
  layer(faction, 0, 15, width, height - 15);
  const uniform = ctx.getImageData(0, 15, width, height - 15);
  toned(uniform.data, skins[uniformTone]!, skins[look.skin]!);
  ctx.putImageData(uniform, 0, 15);
  ctx.drawImage(head, ...headAt);
  // The front-facing actor’s left is on screen right.
  for (const limb of soldier.bionics) {
    if (limb === 'left arm' || limb === 'right arm') layer(4, 34, 22, 7, 15, limb === 'right arm');
    if (limb === 'left leg' || limb === 'right leg') layer(41, 15, 42, 11, 22, limb === 'left leg');
  }
  ctx.restore();
}

// Segmented frag with a steel spoon, matching the slot on the field HUD.
export const fragArt = `<svg class="pFrag" viewBox="0 0 22 20" shape-rendering="crispEdges" aria-hidden="true">
<path fill="#070d17" d="M6 1H14V0H19L21 2V5L19 7H16L18 9V15L14 19H9L5 15V10H2L6 2Z"/>
<path fill="#bfc7c6" d="M15 2L16 1H19L20 2V5L19 6H16L15 5ZM16 2V5H19V2Z" fill-rule="evenodd"/>
<path fill="#5b6866" d="M7 2H15V4H8L5 10H3Z"/><path fill="#e4e5cb" d="M7 2H13V3H8L4 10H3Z"/>
<path fill="#302d20" d="M9 6H14L17 9V15L14 18H9L6 15V9Z"/>
<path fill="#a99d6b" d="M6 8H9V10H6ZM6 11H9V13H6ZM7 14H9V16H7Z"/>
<path fill="#83774d" d="M10 8H13V10H10ZM10 11H13V13H10ZM10 14H13V16H10Z"/>
<path fill="#636049" d="M14 8H17V10H14ZM14 11H17V13H14ZM14 14H16V16H14ZM9 17H14V18H9Z"/>
<path fill="#dfcb8e" d="M7 8H9V9H7ZM7 11H9V12H7ZM7 14H9V15H7Z"/>
<path fill="#c3ad7b" d="M10 8H13V9H10ZM10 11H13V12H10ZM10 14H13V15H10Z"/>
<path fill="#bb8046" d="M7 6H16V7H7Z"/><path fill="#f5c580" d="M8 5H15V6H8Z"/></svg>`;
