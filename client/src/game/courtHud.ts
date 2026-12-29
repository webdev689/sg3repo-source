// The field compass, combat equipment and original ID insignia on Sol Court’s walking HUD.
import { hubParts, label } from './courtControls.ts';
import type { UiMotion } from '../platform/uiMotion.ts';
import { compassPin } from '../mission/scene/compassPin.ts';
import { drawItem } from '../mission/itemArt.ts';
import { drawCompass } from '../mission/scene/compass.ts';
import { drawPrompt } from '../mission/scene/prompt.ts';
import { edges, REF_SCREEN } from '../mission/scene/screen.ts';
import { amber, cutOn, glow, muted, paper } from '../mission/scene/watchInk.ts';
import { counters, marketFor } from '../platform/market.ts';
import { envoyIndex } from '../platform/envoys.ts';
import { cityItem, citySymbol } from './courtIcons.ts';
import { fieldNameplate } from '../mission/arms/hud.ts';
import { fieldCell, drawFieldStrip, fieldPen, stripWidth, gearPlate } from '../mission/scene/gear.ts';
import { C, painter, type Signal } from '../mission/arms/painter.ts';
import type { Person } from '../gpu/raumData.ts';
import { shopDoor, shopDesk, shopWidth, shopLane, counterLane } from '../gpu/marketPlan.ts';
import type { CourtGuide, CourtPoint } from './courtGuide.ts';
import type { HomeFrame } from './homeInput.ts';
import { courtLayout, courtStrip, destinations, type CityHud } from './courtDirectory.ts';

type Ink = OffscreenCanvasRenderingContext2D;
type Art = readonly (ImageBitmap | null)[];
type Mode = Pick<HomeFrame, 'touch' | 'padMode'>;
const tape = edges(REF_SCREEN);
function wash(ctx: Ink, x: number, y: number, w: number, start: string, end: string) {
  const tone = ctx.createLinearGradient(x, y, x + w, y);
  tone.addColorStop(0, start);
  tone.addColorStop(1, end);
  return tone;
}
function rule(ctx: Ink, x: number, y: number, w: number, h: number, ink: string) {
  ctx.fillStyle = ink;
  ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
}

// Rasterize once per visit. The compass and directory header use the bare
// glyph. The directory rows and street plates share the combat slot.
function canvasPen(ink: Ink) {
  return painter(
    {
      rect(x, y, w, h, color) {
        ink.fillStyle = color;
        ink.fillRect(x, y, w, h);
      },
      icon() {},
    },
    { glyphs: {} },
  );
}
function paintIcon(art: Art, target: number) {
  const item = cityItem(target);
  // An item's picture has two pixels to each of a symbol's.
  const fine = item ? 2 : 1;
  const glyph = new OffscreenCanvas(26 * fine, 26 * fine);
  const ink = glyph.getContext('2d')!;
  const emblem = art[target];
  const whole = !item || drawItem(ink, item, 0, 2, 2, 48);
  if (item) {
    // Its place stays empty while the pictures are on their way.
  } else if (emblem) {
    // Area sample the full ID insignia once, then preserve those pixels at HUD scale.
    ink.imageSmoothingQuality = 'high';
    ink.drawImage(emblem, 0, 0, 26, 26);
  } else {
    ink.translate(1, 1);
    citySymbol(canvasPen(ink), target);
  }
  const slot = new OffscreenCanvas(34 * fine, 34 * fine);
  const frame = slot.getContext('2d')!;
  frame.scale(fine, fine);
  gearPlate(canvasPen(frame), 0, 0, 34, 34, destinations[target]?.light ?? amber);
  frame.drawImage(glyph, 4, 4, 26, 26);
  return { glyph, slot, whole };
}
type Sheet = Map<number, ReturnType<typeof paintIcon>>;
const cache = new WeakMap<Art, Sheet>();
function sign(ctx: Ink, art: Art, target: number, x: number, y: number, side: number, framed = false) {
  let sheet = cache.get(art);
  if (!sheet) {
    sheet = new Map();
    cache.set(art, sheet);
  }
  let sprite = sheet.get(target);
  if (!sprite) {
    sprite = paintIcon(art, target);
    if (sprite.whole) sheet.set(target, sprite);
  }
  ctx.drawImage(framed ? sprite.slot : sprite.glyph, x - side / 2, y - side / 2, side, side);
}

export function directory(ctx: Ink, w: number, h: number, city: CityHud, mode: Mode, art: Art) {
  const {
    box: { x, y, w: b, h: height },
    unit,
    compact,
    footer,
    list,
    close,
    width,
  } = courtLayout(city.view);
  ctx.save();
  rule(ctx, 0, 0, w, h, '#03091499');
  ctx.scale(w / width, w / width);
  ctx.imageSmoothingEnabled = false;
  cutOn(ctx, x, y + 3 * unit, b, height, 7 * unit, '#020912cf');
  cutOn(ctx, x, y, b, height, 7 * unit, wash(ctx, x, y, b, '#102335fb', '#07131ffa'), '#6d8897');
  rule(ctx, x + 14 * unit, y, b * 0.21, 1.5 * unit, amber);
  if (!compact) rule(ctx, x + 14 * unit, y + 45 * unit, b - 28 * unit, 1, '#426073');
  sign(ctx, art, -1, x + 28 * unit, y + 23 * unit, 29 * unit);
  label(ctx, 'CITY DIRECTORY', x + 50 * unit, y + 24 * unit, 22 * unit, paper, 174 * unit, 'Barlow');
  label(
    ctx,
    city.suggestion !== undefined ? 'FIRST WATCH' : 'RAUM  /  SOL COURT',
    close.x - 9 * unit,
    y + 24 * unit,
    10 * unit,
    city.suggestion !== undefined ? amber : muted,
    b - 264 * unit,
    'Space',
    'right',
  );
  label(ctx, '×', close.x + close.w / 2, y + close.h / 2, 25 * unit, paper, 24 * unit, 'Space', 'center');
  list.forEach(({ target, heading, x: rowX, y: rowY, w: rowWidth, h: rowHeight }, i) => {
    if (heading) {
      label(ctx, heading, rowX + 4 * unit, y + 59 * unit, 10 * unit, amber, rowWidth - 8 * unit);
    }
    const focused = i === city.cursor,
      active = target === city.target;
    const place = destinations[target]!;
    const tint = place.light;
    const mid = rowY + rowHeight / 2;
    const suggested = target === city.suggestion;
    const color = suggested ? amber : focused ? paper : active ? glow : '#355266';
    cutOn(
      ctx,
      rowX,
      rowY + 2 * unit,
      rowWidth,
      rowHeight - 4 * unit,
      3 * unit,
      wash(ctx, rowX, rowY, rowWidth, focused ? '#35566a' : '#162c3e', focused ? '#233d51' : '#112133'),
      color,
    );
    rule(ctx, rowX, mid - rowHeight * 0.31, 2 * unit, rowHeight * 0.62, active ? glow : tint);
    if (suggested) rule(ctx, rowX + 3 * unit, rowY + 3 * unit, 26 * unit, 2 * unit, amber);
    const side = Math.min(34 * unit, rowHeight - 9 * unit);
    sign(ctx, art, target, rowX + 7 * unit + side / 2, mid, side, true);
    const info = rowX + side + 15 * unit;
    const length = rowWidth - side - 43 * unit;
    label(
      ctx,
      place.title.toUpperCase(),
      info,
      mid - Math.max(6, 6 * unit),
      Math.max(13, 15.5 * unit),
      paper,
      length,
      'Barlow',
    );
    label(
      ctx,
      place.role,
      info,
      mid + Math.max(8, 9 * unit),
      Math.max(10, 10.4 * unit),
      suggested ? amber : focused ? '#d8e8ef' : muted,
      length,
      'Space',
    );
    if (active) {
      ctx.save();
      ctx.translate(rowX + rowWidth - 14 * unit, mid);
      ctx.scale(unit, unit);
      compassPin(ctx, 0, 0, glow);
      ctx.restore();
    } else if (focused)
      label(ctx, '›', rowX + rowWidth - 14 * unit, mid, 22 * unit, paper, 13 * unit, 'Space', 'center');
  });
  if (footer < 22) {
    ctx.restore();
    return;
  }
  const cancel = list[city.cursor]?.target === city.target;
  const hint = mode.touch
    ? city.target >= 0
      ? 'Tap the marked destination to clear your route'
      : 'Tap a destination to track it on the compass'
    : (mode.padMode ? 'D-pad   Select      A   ' : 'Arrows   Select      Enter   ') +
      (cancel ? 'Clear route' : 'Track') +
      (mode.padMode ? '      B   Close' : '      Esc   Close');
  ctx.translate(x + b / 2, y + height - footer / 2);
  ctx.scale(unit, unit);
  const reach = b / unit / 2 - 10;
  drawPrompt(ctx, hint, { center: 0, left: -reach, right: reach, top: -13, touch: mode.touch });
  ctx.restore();
}

function area(guide: CourtGuide, player: CourtPoint, district: number) {
  if (district === 4) {
    if (Math.abs(player.x) < 5.5 && player.z >= 16) return { title: 'Arrivals', target: -1 };
    const depth = Math.abs(player.x) - shopDesk;
    if (depth >= shopDoor && depth <= 0) {
      // The workshop north of Pawn has no speaker or trade prompt.
      if (player.x > 0 && Math.abs(player.z + shopLane) < shopWidth) return { title: 'Sorting Floor', target: -1 };
      for (let i = 6; i < 6 + counters.length; i++) {
        const goal = guide.goal(i);
        if (goal && goal.x * player.x > 0 && Math.abs(player.z - counterLane(i - 6)) < shopWidth)
          return destinations[i]!;
      }
    }
    for (let i = 6; i < 6 + counters.length; i++) {
      const goal = guide.goal(i);
      if (goal && Math.hypot(goal.x - player.x, goal.z - player.z) < 5)
        return { title: goal.x < 0 ? 'West Market' : 'East Market', target: -1 };
    }
  }
  return destinations[district]!;
}

/** One socket and the field callsign rail, with a place or trade instead of combat vitals. */
export function locationLabel(ctx: Ink, signal: Signal, width: number, name: string, detail: string, color: string) {
  const pen = fieldPen(ctx, signal);
  if (width >= 98) {
    fieldNameplate(ctx, pen, 30, 0, width - 30, name, color);
    pen.bevel(36, 18, width - 36, 19, 5, C.ink, C.glass, true);
    pen.box(38, 23, 2, 8, color);
    const room = width - 51;
    const text = detail.length * 6 <= room ? detail : detail.slice(0, Math.floor(room / 6) - 1) + '…';
    pen.text(text, 44, 24, C.cloud);
  }
  return pen;
}

function streetBadge(ctx: Ink, signal: Signal, art: Art, target: number, width: number, name: string, detail: string) {
  locationLabel(ctx, signal, width, name, detail, destinations[target]?.light ?? C.gold);
  sign(ctx, art, target, 18, 18, 36, true);
}

export function street(
  ctx: Ink,
  w: number,
  city: CityHud,
  mode: Mode,
  art: Art,
  player: CourtPoint & { yaw: number },
  district: number,
  guide: CourtGuide,
  signal: Signal,
  motion?: UiMotion,
) {
  const {
    left,
    w: span,
    plate: { x, y, w: b, h: height },
    width,
    scale: unit,
    zoom,
    tapeY,
  } = courtStrip(city.view);
  const dest = destinations[city.target];
  const route = dest ? guide.follow(player, city.target) : null;
  const center = left + span / 2;
  const mid = y + height / 2;
  const here = area(guide, player, district);

  const part = hubParts(ctx, w / width, motion);
  part('district', -5, () => {
    ctx.translate(x, mid - 18 * unit);
    ctx.scale(unit, unit);
    streetBadge(
      ctx,
      signal,
      art,
      here.target,
      Math.round(b / unit),
      here.title,
      mode.touch && b < 150 * unit ? 'SOL COURT' : 'RAUM / SOL COURT',
    );
  });
  const heading = () => {
    ctx.translate(center, tapeY);
    ctx.scale(zoom, zoom);
    ctx.translate(-384, 0);
  };
  const faceSpeaker =
    route?.arrived &&
    (city.target < 4 || (city.target >= 6 && city.target !== 9 && city.target !== 10)) &&
    Math.abs(route.angle) > 0.66;
  const pin =
    route && (!route.arrived || faceSpeaker)
      ? [{ bearing: player.yaw + route.angle, distance: route.distance, id: 0, focus: true }]
      : [];
  const { yaw } = player;
  part('compass', -4, () => {
    heading();
    drawCompass(ctx, tape, yaw, pin);
  });
  if (dest && (!route?.arrived || faceSpeaker))
    part('bearing', -5, () => {
      heading();
      const text = !route ? 'OFF ROUTE' : faceSpeaker ? 'TURN' : Math.ceil(route.distance) + ' M';
      const name = dest.title.toUpperCase();
      const half = 22 + 3 * (name.length + text.length);
      const pen = fieldPen(ctx, signal);
      pen.bevel(384 - half, 33, half * 2, 21, 5, C.ink, C.glass, true);
      pen.box(391 - half, 34, 13, 1, dest.light);
      sign(ctx, art, dest.target, 397 - half, 44, 21);
      pen.text(name, 410 - half, 40, C.ice);
      pen.text(text, 377 + half, 40, C.teal, 1, 1);
    });
}
function speakerPlate(city: CityHud) {
  const { left, top, w: span, h, scale: unit, width } = courtStrip(city.view);
  // The shortest phone layout puts a gesture at the far edge above Pause.
  const b = Math.min(span - (span >= 280 ? 96 : 16), 248 * unit),
    height = 40 * unit,
    x = left + (span - b) / 2,
    // Leave six pixels on either side of the 248-wide prompt beside the widest (controller) strip.
    y = top + h - height - (span < 790 * unit ? 65 : 19) * unit;
  return { x, y, b, height, width, unit };
}

export function promptBounds(city: CityHud, w: number) {
  const { x, y, b, height, width } = speakerPlate(city);
  const ratio = w / width;
  return { x: x * ratio, y: y * ratio, w: b * ratio, h: height * ratio };
}

export function conversationPrompt(
  ctx: Ink,
  w: number,
  city: CityHud,
  mode: Mode,
  art: Art,
  near: Person,
  signal: Signal,
) {
  const { x, y, b, height, width, unit } = speakerPlate(city);
  const market = marketFor(near.id);
  const index = market ? 6 + counters.indexOf(market) : envoyIndex(near.id);
  const place = destinations[index];
  const cells = [fieldCell(mode.touch ? '' : mode.padMode ? 'A' : 'E', mode.touch ? 'TAP' : 'SPEAK', C.ice)];
  const action = stripWidth(cells);
  const panel = Math.round(b / unit) - action - 3;
  ctx.save();
  ctx.scale(w / width, w / width);
  ctx.translate(x, y + height / 2 - 18 * unit);
  ctx.scale(unit, unit);
  ctx.imageSmoothingEnabled = false;
  streetBadge(ctx, signal, art, index, panel, near.name, (market ? place?.title : place?.role) ?? near.role);
  ctx.translate(panel + 3, mode.touch ? 4 : 6);
  drawFieldStrip(fieldPen(ctx, signal), { cells, width: action, height: mode.touch ? 29 : 24 });
  ctx.restore();
}

// Keep campaign reports readable above touch controls and inside display cutouts.
export function dispatchCaption(ctx: Ink, hud: CityHud, w: number, h: number, text: string, large: boolean) {
  const strip = courtStrip(hud.view);
  const scale = w / strip.width;
  const center = (strip.left + strip.w / 2) * scale;
  const limit = Math.min(610, strip.w - 42) * scale;
  const size = (large ? 16 : 13) * scale;
  const leading = size * 1.35;
  ctx.save();
  ctx.font = size + 'px Space, sans-serif';
  const lines: string[] = [];
  let tail = '';
  for (const word of text.split(' ')) {
    const next = tail ? tail + ' ' + word : word;
    if (tail && ctx.measureText(next).width > limit) {
      lines.push(tail);
      tail = word;
    } else tail = next;
  }
  lines.push(tail);
  const span = Math.min(limit, Math.max(92 * scale, ...lines.map((line) => ctx.measureText(line).width))) + 24 * scale;
  const height = lines.length * leading + 12 * scale;
  const y = Math.max(strip.top * scale, Math.min(h * 0.64, promptBounds(hud, w).y - 11 * scale - height));
  ctx.fillStyle = '#0a1525ed';
  ctx.fillRect(center - span / 2, y, span, height);
  ctx.fillStyle = amber;
  ctx.fillRect(center - span / 2, y, 2 * scale, height);
  ctx.fillStyle = paper;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => ctx.fillText(line, center, y + 6 * scale + (i + 0.5) * leading, limit));
  ctx.restore();
}
