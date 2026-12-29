// The same walking HUD either side of the transmat. The room owns the section,
// orbit and hull lettering. The glass uses the commander's eye, not the chase lens.
import { C, type Signal } from '../mission/arms/painter.ts';
import { DECK_SECTIONS, deckSection } from '../mission/keel/sections.ts';
import { drawCompass } from '../mission/scene/compass.ts';
import { drawPrompt } from '../mission/scene/prompt.ts';
import { fieldPen, gearPlate } from '../mission/scene/gear.ts';
import { orbitalTabSize } from '../mission/scene/quickOrbitals.ts';
import { edges, REF_SCREEN, type Screen } from '../mission/scene/screen.ts';
import type { UiMotion } from '../platform/uiMotion.ts';
import type { View } from '../platform/messages.ts';
import { chartLabel } from '../platform/skyCatalog.ts';
import { BRIDGE_Z } from '../platform/vessel.ts';
import { vesselName } from '../platform/vesselName.ts';
import { hubActions, hubCommands, hubParts, label } from './courtControls.ts';
import { type Box, courtStrip } from './courtDirectory.ts';
import { locationLabel } from './courtHud.ts';
import { atTable } from './galaxyTable.ts';
import { nearestPad, onPad } from './transmatPads.ts';

type Ink = OffscreenCanvasRenderingContext2D;
interface Mode {
  touch: boolean;
  padMode: boolean;
  canView?: boolean;
}
interface Deck {
  p: Parameters<typeof atTable>[0];
  profile: { alias: string; planet: string; intro?: { vessel: string } };
  age: number;
}
const tape = edges(REF_SCREEN);

// Use CSS pixels for inputs and Sol Court layout. The game canvas has its
// own logical width and safe insets, including on a capped display.
export function deckView(screen: Screen, display?: View): View {
  const k = display && display.width > 0 ? display.width / (display.ratio * screen.width) : 1;
  const [top, right, bottom, left] = screen.safe;
  return {
    width: screen.width * k,
    height: screen.height * k,
    ratio: 1,
    safe: [top * k, right * k, bottom * k, left * k],
  };
}

export function deckControls(screen: Screen, mode: Mode, display?: View) {
  const { touch, padMode } = mode;
  const view = deckView(screen, display);
  const strip = hubCommands(view, touch, padMode, undefined, mode.canView);
  const layout = courtStrip(view);
  const { left, top, w, scale } = layout;
  const tab = orbitalTabSize(touch);
  const width = (tab.width + 18) * scale; // Three extra letters in SOL COURT.
  const travel = { x: left + w - 13 * scale - width, y: top + 12 * scale, w: width, h: tab.height * scale };
  const ratio = screen.width / view.width;
  const hit = { ...travel, y: top + 3 / ratio, h: Math.max(44, 53 / ratio, travel.h + 12 * scale) };
  return { layout, strip, travel, hit, ratio };
}

/** How wide the location's card is, in the units it is drawn in. */
const cardWidth = ({ plate, scale }: ReturnType<typeof courtStrip>) => Math.min(171, Math.floor(plate.w / scale) + 8);

/** What the deck's screen has along its top, which names in the windows keep clear of, in the screen's own pixels: the
 *  location, the compass, the marker under it, and the way down to the city. */
export function deckCards(screen: Screen, mode: Mode, display?: View): Box[] {
  const { layout, travel, ratio } = deckControls(screen, mode, display);
  const { plate, left, w, scale, tapeY, zoom } = layout;
  const middle = left + w / 2;
  return [
    { x: plate.x, y: plate.y + plate.h / 2 - 18 * scale, w: cardWidth(layout) * scale, h: 41 * scale },
    { x: middle - 136 * zoom, y: tapeY + 12 * zoom, w: 272 * zoom, h: 19 * zoom },
    { x: middle - 60 * zoom, y: tapeY + 33 * zoom, w: 120 * zoom, h: 20 * zoom },
    travel,
  ].map(({ x, y, w: wide, h: high }) => ({ x: x * ratio, y: y * ratio, w: wide * ratio, h: high * ratio }));
}

export function vesselHud(
  ctx: Ink,
  screen: Screen,
  signal: Signal,
  run: Deck,
  mode: Mode,
  hold: { key: string; progress: number } | null,
  display?: View,
  shipIcon?: OffscreenCanvas,
  /** What the marker under the compass leads to: the pads once a landing site is set, the table before. */
  guide: 'table' | 'pads' | null = 'table',
  motion?: UiMotion,
) {
  const { layout, strip, travel, ratio } = deckControls(screen, mode, display);
  const { plate, left, top, w, h, scale, tapeY, zoom } = layout;
  const { profile, p } = run;
  const zone = deckSection(p.z);
  const ship = vesselName(profile.intro);
  const part = hubParts(ctx, ratio, motion);
  const pen = fieldPen(ctx, signal);
  part('section', -5, () => {
    ctx.translate(plate.x, plate.y + plate.h / 2 - 18 * scale);
    ctx.scale(scale, scale);
    const width = cardWidth(layout);
    locationLabel(ctx, signal, width, zone, ship, C.gold);
    gearPlate(pen, 0, 0, 36, 36, C.gold);
    if (shipIcon) ctx.drawImage(shipIcon, 6, 6);
    else pen.text(String(DECK_SECTIONS.indexOf(zone) + 1).padStart(2, '0'), 18, 11, C.gold, 2, 0.5);
    // Each illuminated segment follows the same bulkhead as the location text.
    const segment = (width - 4) / DECK_SECTIONS.length;
    DECK_SECTIONS.forEach((name, i) => pen.box(3 + segment * i, 39, segment - 2, 2, name === zone ? C.gold : C.steel));
  });
  const heading = () => {
    ctx.translate(left + w / 2, tapeY);
    ctx.scale(zoom, zoom);
    ctx.translate(-384, 0);
  };
  // This is the direct bearing to the glass or a pad. Only atTable and onPad offer an interaction.
  const landing = guide === 'pads';
  const to = landing ? nearestPad(p) : { x: 0, z: BRIDGE_Z };
  const distance = Math.hypot(p.x - to.x, p.z - to.z);
  const bearing = Math.atan2(to.x - p.x, p.z - to.z);
  const track = !!guide && !(landing ? onPad(p) : atTable(p));
  part('compass', -4, () => {
    heading();
    drawCompass(ctx, tape, p.yaw, track ? [{ bearing, distance, id: 0, focus: true }] : []);
  });
  if (track)
    part('bearing', -5, () => {
      heading();
      pen.bevel(324, 33, 120, 20, 5, C.ink, C.glass, true);
      pen.text(landing ? 'TRANSMAT' : 'GALAXY MAP', 334, 40, C.ice);
      pen.text(Math.ceil(distance) + ' M', 434, 40, C.teal, 1, 1);
    });

  // Leave the centre clear for the table prompt. Movement tips expire after the first ten seconds.
  const foot = () => {
    ctx.translate(plate.x, top + h - 50 * scale);
    ctx.scale(scale, scale);
  };
  const span = Math.min(186, Math.floor((strip.x - plate.x) / scale) - 8);
  if (span > 80) {
    part('orbit', 5, () => {
      foot();
      pen.bevel(0, 0, span, 37, 5, C.ink, C.glass, true);
      pen.box(6, 1, 27, 1, C.gold);
      label(ctx, profile.alias, 10, 12, 11.5, C.hot, span - 20, 'Space');
      label(ctx, chartLabel(profile.planet) + ' ORBIT', 10, 26, 10, C.cloud, span - 20);
    });
    if (run.age < 10)
      part('movement', 5, () => {
        foot();
        const tip = mode.touch
          ? 'Drag left   Move      Drag right   Look'
          : mode.padMode
            ? 'Left stick   Move      Right stick   Look'
            : 'WASD   Move      Mouse   Look';
        drawPrompt(ctx, tip, { center: span / 2, left: 0, right: span, top: -29, touch: mode.touch });
      });
  }
  hubActions(ctx, signal, strip, 'SOL COURT', hold ? travel : null, hold?.key ?? '', hold?.progress ?? 0, part);
}
