import { unionSuffix } from '../platform/unionTags.ts';
import { UiMotion } from '../platform/uiMotion.ts';
import { commanderLevel } from '../../../shared/crew/commanderCareer.ts';
import { titles } from '../../../shared/crew/titles.ts';
import { courtObstructed } from '../gpu/courtSight.ts';
// Sol Court's live commanders. Residents, recruits and their levels never enter this list.
import type { City } from '../gpu/raumData.ts';
import type { Camera } from '../mission/render/g.ts';
import { basis, EYE_FOV } from '../mission/render/geometry.ts';
import { diff, dot, fade, type View } from '../gpu/raumPath.ts';

/** What `camera` sees, as names are hung in it. */
export function viewOf(camera: Camera): View {
  const { R, U, F } = basis(camera);
  return {
    ...{ eye: [camera.x, camera.y, camera.z], right: [...R], up: [...U], front: [...F] },
    ...{ fov: camera.fov ?? EYE_FOV, hull: null, shuttle: null },
  };
}

type Ink = OffscreenCanvasRenderingContext2D;

export interface CommanderPresence {
  readonly id: string;
  readonly name: string;
  readonly tag?: string;
  readonly level: number;
  readonly busy?: boolean;
  /** Equipped banner, if supplied with the account's presence. */
  readonly glyph?: number;
  /** Display text of the earned title resolved by the room, absent when unequipped. */
  readonly title?: string;
  /** A vessel label occupies the same space without claiming a title. */
  readonly vessel?: string;
  readonly x: number;
  readonly z: number;
  /** How high their name hangs, metres, where that is not over their head. */
  readonly y?: number;
  readonly faction?: 'crimson' | 'jovian' | 'saturnian' | 'dorset';
  readonly squad?: boolean;
}

const HEAD = 1.85;
const GAP = 3;
const MARGIN = 6;
const SQUAD = '#86d8cc';
const NEUTRAL = '#efbd80';

/** Insets are top, right, bottom, left. All distances are in the same units as the HUD canvas. */
interface PlateHud {
  readonly safe?: readonly number[];
  readonly avoid?: readonly { x: number; y: number; w: number; h: number }[];
  readonly textScale?: number;
  readonly touch?: boolean;
  readonly steady?: boolean;
}

/** Never let controls, bidi overrides or invisible names pollute a one-line label.
 *  Preserve ordinary RTL text and joiners used to compose names and emoji. */
export function commanderName(value: unknown): string {
  if (typeof value !== 'string' || value.length > 512) return '';
  const line = value
    .normalize('NFC')
    .replace(/\s+/gu, ' ')
    .replace(/[\p{Cc}\p{Cs}\p{Bidi_Control}\u00ad\u200b\u2060-\u206f\ufeff]/gu, '')
    .trim();
  return /[^\s\p{M}\p{Cf}\p{Default_Ignorable_Code_Point}]/u.test(line) ? line : '';
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** A sight segment and a rotated wall overlap if their projections overlap on both wall axes
 *  and the segment's normal. Use the wall itself, without the commander's collision radius. */
export function blocked(view: View, person: CommanderPresence, blocks: City['blocks']) {
  const [eyeX, , eyeZ] = view.eye;
  const obstruction = courtObstructed(blocks, eyeX, eyeZ, person.x, person.z);
  if (obstruction !== undefined) return obstruction;
  const halfX = (person.x - eyeX) / 2;
  const halfZ = (person.z - eyeZ) / 2;
  for (const wall of blocks) {
    const x = eyeX + halfX - wall.x;
    const z = eyeZ + halfZ - wall.z;
    const along = halfX * wall.c - halfZ * wall.s;
    const across = halfX * wall.s + halfZ * wall.c;
    if (Math.abs(x * wall.c - z * wall.s) > wall.w / 2 + Math.abs(along)) continue;
    if (Math.abs(x * wall.s + z * wall.c) > wall.d / 2 + Math.abs(across)) continue;
    if (Math.abs(x * halfZ - z * halfX) * 2 <= wall.w * Math.abs(across) + wall.d * Math.abs(along)) return true;
  }
  return false;
}

interface Line {
  text: string;
  width: number;
  font: string;
}

/** Keep names at reading size, even where long names and a three-digit level share a phone screen. */
function fit(ctx: Ink, value: string, font: string, limit: number, suffix = ''): Line {
  ctx.font = font;
  let text = value + suffix;
  let width = ctx.measureText(text).width;
  if (width > limit) {
    const letters = Array.from(graphemes.segment(value), (part) => part.segment);
    let low = 0;
    let high = letters.length;
    while (low + 1 < high) {
      const mid = Math.floor((low + high) / 2);
      const trial = letters.slice(0, mid).join('') + '…' + suffix;
      if (ctx.measureText(trial).width <= limit) low = mid;
      else high = mid;
    }
    text = letters.slice(0, low).join('') + '…' + suffix;
    width = ctx.measureText(text).width;
  }
  return { text, width, font };
}

interface Label {
  name: Line;
  title?: Line;
  side: number;
  width: number;
  height: number;
}

// A room-supplied tag belongs to that exact account slot. A local
// directory match is safe only where no authoritative tag was supplied.
function suffix({ name, tag }: CommanderPresence) {
  return tag === undefined ? unionSuffix(name) : /^[A-Z]{4}$/u.test(tag) ? ' [' + tag + ']' : '';
}

function label(ctx: Ink, person: CommanderPresence, size: number, limit: number): Label | undefined {
  // SG3's worker registers Barlow Condensed Bold Italic as Barlow, DM Mono as DM.
  const side = size + 7;
  const space = limit - side - 17;
  const clean = commanderName(person.name);
  if (!clean) return;
  const name = fit(ctx, clean, size + 'px Barlow, sans-serif', space, suffix(person));
  // Earned titles use the same condensed face and authored case as Commander ID.
  // Vessel names share the tab but keep their instrument lettering.
  const award = person.title !== undefined;
  const titleSize = award ? Math.max(12, Math.round(size * 0.84)) : Math.max(9, Math.round(size * 0.63));
  const caption = commanderName(person.title ?? person.vessel);
  const face = award ? 'px Barlow, sans-serif' : 'px DM, monospace';
  const title = caption ? fit(ctx, award ? caption : caption.toUpperCase(), titleSize + face, space) : null;
  const width = side + 17 + Math.ceil(Math.max(name.width, title?.width ?? 0));
  if (name.text === '…' || width > limit) return;
  return { name, ...(title ? { title } : {}), width, height: side + (title ? titleSize + 5 : 0), side };
}

interface Spot extends Label {
  person: CommanderPresence;
  distance: number;
  room: number;
  opacity: number;
  left: number;
  bottom: number;
  lift: number;
}

/** The bottom corner is cut into the dark field. The title sits on a shorter tab over the name. */
function paint(ctx: Ink, spot: Spot) {
  const { person, name, title, side, width, height, left } = spot;
  const accent = person.squad ? SQUAD : NEUTRAL;
  const bottom = spot.bottom - spot.lift;
  const top = bottom - side;
  const right = left + width;
  const words = left + side + 7;
  const middle = top + side / 2;
  const level = commanderLevel(person.level);
  ctx.globalAlpha = spot.opacity;
  ctx.fillStyle = '#07111beb';
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(right, top);
  ctx.lineTo(right, bottom - 5);
  ctx.lineTo(right - 5, bottom);
  ctx.lineTo(left, bottom);
  ctx.closePath();
  ctx.fill();

  ctx.textAlign = 'left';
  if (title) {
    const tab = bottom - height;
    const edge = words + Math.ceil(title.width) + 9;
    ctx.beginPath();
    ctx.moveTo(left + side, top);
    ctx.lineTo(left + side, tab);
    ctx.lineTo(edge - 5, tab);
    ctx.lineTo(edge, tab + 5);
    ctx.lineTo(edge, top);
    ctx.closePath();
    const ribbon = titles.find((entry) => entry.name === person.title);
    ctx.fillStyle = ribbon ? ribbon.field + 'df' : '#0d1a24e6';
    ctx.fill();
    ctx.fillStyle = ribbon?.ink ?? accent;
    if (ribbon) ctx.fillRect(left + side, tab, 2, top - tab);
    ctx.font = title.font;
    ctx.fillText(title.text, words, (tab + top) / 2 + 0.5);
  }
  ctx.font = name.font;
  ctx.fillStyle = '#fff5df';
  ctx.fillText(name.text, words, middle);
  ctx.fillStyle = accent;
  ctx.fillRect(left + 1, top + 1, side - 2, side - 2);
  ctx.font = Math.floor(side * (level === 100 ? 0.47 : 0.57)) + 'px DM, monospace';
  ctx.fillStyle = '#09121a';
  ctx.textAlign = 'center';
  if (person.busy) {
    // Three centred pixels stay legible even at the smallest badge size.
    const dotSize = Math.max(2, Math.round(side / 8));
    const x = Math.round(left + (side - dotSize) / 2);
    const y = Math.round(middle - dotSize / 2);
    for (let i = -1; i <= 1; i++) ctx.fillRect(x + i * dotSize * 2, y, dotSize, dotSize);
  } else ctx.fillText(String(level), left + side / 2, middle + 0.5);
}

/** As on No Shores, the nearest keeps its anchor. A challenger has to pass it by a clear margin
 *  before their order flips, and the room can send people in a different order on every frame. */
function byDistance(spots: Spot[], previous: Map<string, number>) {
  spots.sort((a, b) => {
    const order = (previous.get(a.person.id) ?? Infinity) - (previous.get(b.person.id) ?? Infinity);
    return order || a.distance - b.distance || a.person.id.localeCompare(b.person.id);
  });
  for (let i = 1; i < spots.length; i++) {
    const candidate = spots[i]!;
    let j = i;
    while (j > 0 && candidate.distance < spots[j - 1]!.distance * 0.94) {
      spots[j] = spots[j - 1]!;
      j--;
    }
    spots[j] = candidate;
  }
}

/** Keep the measured name and title while only position, relationship or level changes. */
interface Measured {
  name: string;
  title: string | undefined;
  vessel: string | undefined;
  size: number;
  limit: number;
  label: Label;
}

export class CommanderPlates {
  private readonly motion = new UiMotion();
  private readonly measured = new Map<string, Measured>();
  private readonly order = new Map<string, number>();
  private lifts = new Map<string, number>();
  private last = -1;
  private previousWidth = 0;
  private previousHeight = 0;

  draw(
    ctx: Ink,
    width: number,
    height: number,
    view: View,
    blocks: City['blocks'],
    people: readonly CommanderPresence[],
    selfId: string,
    time: number,
    hud: PlateHud = {},
  ): void {
    const elapsed = time - this.last;
    this.last = time;
    if (elapsed < 0 || elapsed > 0.3 || width !== this.previousWidth || height !== this.previousHeight) {
      this.previousWidth = width;
      this.previousHeight = height;
      this.order.clear();
      this.lifts.clear();
      this.motion.clear();
    }
    this.motion.begin(time, hud.steady !== false);
    // Match raumDraw's vertical lens on wide screens and its horizontal limit on tablets.
    const focal = Math.min(height, (width * 9) / 16) / (2 * Math.tan(view.fov / 2));
    const [top = 0, right = 0, bottom = 0, left = 0] = hud.safe ?? [];
    const span = width - left - right - 2 * MARGIN;
    const base = Math.max(width < height ? 16 : 13, Math.min(20, Math.round(Math.min(height, (width * 9) / 16) / 30)));
    const size = Math.round(base * Math.max(1, Math.min(2, hud.textScale || 1)));
    const limit = Math.min(span, Math.max(106, size * 8, Math.round(span * 0.24)));
    const floor = height - bottom - Math.min(58, height * 0.2);
    const ceiling = top + Math.max(MARGIN, Math.min(20, height * 0.05));
    const guard = [...(hud.avoid ?? [])];
    if (hud.touch) {
      const scale = Math.max(0.8, Math.min(width / 768, height / 432));
      guard.push(
        { x: width - right - 83 * scale, y: top, w: 83 * scale, h: 44 * scale },
        { x: left, y: height - bottom - 131 * scale, w: 121 * scale, h: 131 * scale },
      );
    }
    const spots = new Map<string, Spot>();
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.direction = 'ltr';
    for (const person of people) {
      if (!person || !person.id || person.id === selfId || commanderName(person.id) !== person.id) continue;
      if (!Number.isFinite(person.x) || !Number.isFinite(person.z)) continue;
      const delta = diff([person.x, person.y ?? HEAD, person.z], view.eye);
      const depth = dot(delta, view.front);
      const distance = Math.hypot(delta[0], delta[2]);
      if (!(depth > 0 && distance > 0.55 && distance < 60)) continue;
      if ((spots.get(person.id)?.distance ?? Infinity) <= distance) continue;
      const x = width / 2 + (focal * dot(delta, view.right)) / depth;
      const y = height / 2 - (focal * dot(delta, view.up)) / depth;
      if (!(x >= left && x <= width - right && y >= ceiling && y <= floor + 5) || blocked(view, person, blocks))
        continue;
      let cached = this.measured.get(person.id);
      const { title, vessel } = person;
      const display = person.name + suffix(person);
      if (
        !cached ||
        cached.name !== display ||
        cached.title !== title ||
        cached.vessel !== vessel ||
        cached.size !== size ||
        cached.limit !== limit
      ) {
        const measured = label(ctx, person, size, limit);
        if (!measured) continue;
        cached = { name: display, title, vessel, size, limit, label: measured };
        this.measured.set(person.id, cached);
      }
      const box = cached.label;
      spots.set(person.id, {
        ...box,
        person,
        distance,
        // The whole badge must clear the ceiling. Its anchor alone can reach the other edges.
        room: Math.min(x - left, width - right - x, y - 5 - box.height - ceiling, floor + 5 - y),
        lift: 0,
        bottom: Math.round(y - 5),
        left: Math.max(left + MARGIN, Math.min(Math.round(x - box.width / 2), width - right - MARGIN - box.width)),
        opacity: ctx.globalAlpha * fade(0.55, 1.4, distance) * (1 - fade(38, 60, distance)),
      });
    }
    for (const id of this.measured.keys()) if (!spots.has(id)) this.measured.delete(id);
    const candidates = [...spots.values()];
    byDistance(candidates, this.order);
    // Admit complete tags nearest first. Suppress overflow rather than disconnecting towers
    // of names from their heads. A new nearest player always gets the open anchor immediately.
    const occupied = guard.map(({ x, y, w, h }) => ({ left: x, width: w, bottom: y + h, height: h }));
    occupied.sort((a, b) => b.bottom - a.bottom);
    const decay = Math.exp(-14 * Math.max(0, elapsed));
    const maxLift = Math.min(height * 0.24, 6 * size);
    const next = new Map<string, number>();
    for (const [index, spot] of candidates.entries()) {
      const id = spot.person.id;
      const last = this.lifts.get(id) ?? 0;
      const gap = last > 0 ? 10 : GAP;
      const minBottom = Math.max(ceiling + spot.height, spot.bottom - maxLift);
      // Work bottom-up. The additional horizontal release margin stops two moving tags
      // from switching rows on each side of a one-pixel threshold.
      const settle = (from: number) => {
        let base = from;
        for (const other of occupied) {
          if (other.left + other.width + gap <= spot.left || spot.left + spot.width + gap <= other.left) continue;
          if (base - spot.height >= other.bottom + GAP) continue;
          base = Math.min(base, other.bottom - other.height - GAP);
        }
        return base;
      };
      const natural = settle(spot.bottom);
      if (natural < minBottom) continue;
      // Retain only opacity for visible players, never a position behind cover.
      spot.opacity *= this.motion.marker(id, true, spot.room);
      if (!spot.opacity) continue;
      const promoted = (this.order.get(id) ?? -1) > index && candidates.length === this.order.size;
      const falling = promoted || hud.steady ? 0 : Math.floor(last * decay);
      const eased = falling > spot.bottom - natural ? settle(spot.bottom - falling) : natural;
      const base = eased < minBottom || eased < spot.bottom - falling ? natural : eased;
      spot.lift = spot.bottom - base;
      const before = occupied.findIndex((other) => other.bottom < base);
      occupied.splice(before < 0 ? occupied.length : before, 0, {
        left: spot.left,
        width: spot.width,
        bottom: base,
        height: spot.height,
      });
      paint(ctx, spot);
      next.set(id, spot.lift);
    }
    this.order.clear();
    candidates.forEach((spot, index) => this.order.set(spot.person.id, index));
    this.lifts = next;
    this.motion.end();
    ctx.restore();
  }
}
