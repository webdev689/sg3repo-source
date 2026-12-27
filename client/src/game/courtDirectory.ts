// A local walking route. Selecting a destination never spends, pledges, or starts a transfer.
import type { InputEvent, Pad } from '../platform/input.ts';
import type { View } from '../platform/messages.ts';
import { counters, marketNames, type MarketId } from '../../../shared/crew/market.ts';
import { districts } from '../../../shared/crew/districts.ts';
import { finish } from '../platform/marketSigns.ts';

const goods = {
  black: 'Weapons and parts',
  convenience: 'Supplies and cosmetics',
  tailor: 'Materials and salvage',
};
// Targets 0–3 are halls, 4–5 are public landmarks, and 6–8 follow the three sellers.
export const shopTarget = (id: MarketId) => 6 + counters.indexOf(id);
export const destinations = [
  ...districts.map((district, index) => ({
    title: district.name,
    role: district.faction,
    light: district.light,
    target: index,
  })),
  { title: 'Central square', role: 'Sol Court', light: '#ffcf84', target: 4 },
  { title: 'North lookout', role: 'Observation deck', light: '#8ce1e3', target: 5 },
  ...counters.map((id) => ({
    title: marketNames[id],
    role: goods[id],
    light: finish[id][3],
    target: shopTarget(id),
  })),
];

const columns = [
  { title: 'MARKETS  /  SQUARE', targets: [...counters.map(shopTarget), 4] },
  { title: 'FACTIONS  /  LOOKOUT', targets: [...districts.map((_ward, index) => index), 5] },
] as const;
export const routeOrder = columns.flatMap(({ targets }) => targets);
const rows = Math.max(...columns.map(({ targets }) => targets.length));
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export const inside = (b: Box, x: number, y: number) => x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h;

export function courtStrip(view: View) {
  const [top, right, bottom, left] = view.safe ?? [0, 0, 0, 0];
  const width = view.width / view.ratio,
    height = view.height / view.ratio;
  const w = Math.max(1, width - left - right),
    h = Math.max(1, height - top - bottom);
  const scale = Math.max(1, Math.min(width / 768, height / 432));
  const margin = 13 * scale;
  const plate = {
    x: left + margin,
    y: top + 12 * scale,
    w: Math.max(44, Math.min(163 * scale, w - 172 * scale)),
    h: Math.max(44, 38 * scale),
  };
  const tape = Math.min(scale, (w - 368 * scale) / 276);
  const stack = tape < 0.84;
  const zoom = stack ? Math.min(w / 280, scale) : tape;
  const tapeY = stack ? plate.y + plate.h - 7 * zoom : top;
  return { w, h, top, left, scale, width, plate, zoom, tapeY };
}

export function courtLayout(view: View) {
  const { w, h, top, left, scale, width, plate } = courtStrip(view);
  const unit = Math.min(w / 636, h / 382, 2.75);
  // Give both columns the same height. The shorter one gets larger hit targets.
  const boxWidth = Math.min(w - 12, Math.max(536 * unit, Math.min(w - 12, 474)));
  const row = Math.max(1, Math.min((h - 12 - 104 * unit) / rows, Math.max(44, 49 * unit)));
  const boxHeight = 104 * unit + rows * row;
  const x = left + (w - boxWidth) / 2,
    y = top + (h - boxHeight) / 2,
    gap = 12 * unit,
    columnWidth = (boxWidth - 3 * gap) / 2;
  const list = columns.flatMap(({ title, targets }, col) => {
    const height = (rows * row) / targets.length;
    return targets.map((target, index) => ({
      target,
      heading: index === 0 ? title : '',
      x: x + gap + col * (columnWidth + gap),
      y: y + 70 * unit + index * height,
      w: columnWidth,
      h: height,
    }));
  });
  const side = Math.min(56 * unit, 44 * scale);
  return {
    w,
    h,
    top,
    left,
    scale,
    width,
    plate,
    unit,
    box: { x, y, w: boxWidth, h: boxHeight },
    list,
    close: { x: x + boxWidth - side, y, w: side, h: side },
    row,
  };
}

export interface CityHud {
  view: View;
  target: number;
  cursor: number;
}

export class CourtDirectory {
  private cursor = -1;
  private target = -1;
  private pressed: { id: number; index: number } | undefined;
  get open() {
    return this.cursor >= 0;
  }
  close() {
    this.cursor = -1;
    this.pressed = undefined;
  }
  clear() {
    this.target = -1;
    this.close();
  }
  snapshot(view: View): CityHud {
    return { view, target: this.target, cursor: this.cursor };
  }
  guide(target: number) {
    this.target = destinations[target]?.target ?? -1;
  }
  private select() {
    const choice = routeOrder[this.cursor];
    if (choice !== undefined) this.target = choice === this.target ? -1 : choice;
    this.close();
  }
  private move(direction: -1 | 1 | 'across') {
    const split = columns[0].targets.length;
    const start = this.cursor < split ? 0 : split;
    const size = start === 0 ? split : routeOrder.length - split;
    const row = this.cursor - start;
    if (direction === 'across') {
      // Land opposite the centre of the current row, including the last item on either side.
      const fraction = (row + 0.5) / size;
      this.cursor = (start === 0 ? split : 0) + Math.floor(fraction * (routeOrder.length - size));
    } else this.cursor = start + ((row + direction + size) % size);
  }

  /** The opening and closing frame belong to this control, never to a resident behind it. */
  read(
    events: readonly InputEvent[],
    pad: Pad | null,
    previous: readonly boolean[],
    view: View,
    locked: boolean,
    shortcut: Box,
    suggestion = -1,
  ) {
    const down = (index: number) => !!pad?.standard && !!pad.pressed[index] && !previous[index];
    const result = { pause: false, used: this.open, touch: undefined as boolean | undefined, pad: false };
    const open = () => {
      result.used = true;
      // The first suggested row is a focus hint. Only the player's choice can set a route.
      this.cursor = Math.max(0, routeOrder.indexOf(this.target >= 0 ? this.target : suggestion));
    };
    if (!this.open) {
      const click = events.find(
        (event) =>
          event.kind === 'pointer' &&
          event.phase === 'down' &&
          event.button === 0 &&
          (!locked || event.type !== 'mouse') &&
          (inside(courtStrip(view).plate, event.x, event.y) || inside(shortcut, event.x, event.y)),
      );
      const tab = events.some(
        (event) => event.kind === 'key' && event.down && !event.repeat && event.key.toLowerCase() === 'tab',
      );
      if ((click || tab || down(8)) && !events.some((event) => event.kind === 'blur')) {
        open();
        result.touch = click?.kind === 'pointer' && click.type === 'touch';
        result.pad = down(8);
      }
      return result;
    }
    const layout = courtLayout(view);
    const rowAt = (x: number, y: number) => layout.list.findIndex((box) => inside(box, x, y));
    for (const event of events) {
      if (!this.open) break;
      if (event.kind === 'blur') {
        this.close();
        break;
      }
      if (event.kind === 'key' && event.down && !event.repeat) {
        result.touch = false;
        const key = event.key.toLowerCase();
        if (key === 'p') {
          result.pause = true;
          this.close();
        } else if (['tab', 'escape', 'q', 'backspace'].includes(key)) this.close();
        else if (['enter', ' ', 'e'].includes(key)) this.select();
        else if (['arrowup', 'w'].includes(key)) this.move(-1);
        else if (['arrowdown', 's'].includes(key)) this.move(1);
        else if (['arrowleft', 'arrowright', 'a', 'd'].includes(key)) this.move('across');
      } else if (event.kind === 'move' && !locked && !this.pressed) {
        const index = rowAt(event.x, event.y);
        if (index >= 0) this.cursor = index;
      } else if (event.kind === 'pointer' && (!locked || event.type !== 'mouse')) {
        const index = rowAt(event.x, event.y);
        if (event.phase === 'down' && !this.pressed) {
          result.touch = event.type === 'touch';
          if (event.button === 2 || inside(layout.close, event.x, event.y) || !inside(layout.box, event.x, event.y))
            this.close();
          else if (event.button === 0 && index >= 0) {
            this.cursor = index;
            this.pressed = { id: event.id, index };
          }
        } else if (this.pressed?.id === event.id && event.phase !== 'move') {
          if (event.phase === 'up' && index === this.pressed.index) {
            this.cursor = index;
            this.select();
          }
          this.pressed = undefined;
        }
      }
    }
    if (this.open && pad?.standard && pad.pressed.some((_pressed, i) => down(i))) {
      result.pad = true;
      result.touch = false;
      if (down(9)) {
        result.pause = true;
        this.close();
      } else if (down(8) || down(1)) this.close();
      else if (down(0)) this.select();
      else if (down(12)) this.move(-1);
      else if (down(13)) this.move(1);
      else if (down(14) || down(15)) this.move('across');
    }
    return result;
  }
}

/** How to walk the city, said as the commander can first move. */
export const landingAnnouncement = ({ touch, padMode }: { touch: boolean; padMode?: boolean }) =>
  touch
    ? 'Sol Court.\nDrag on the left to move and the right to look.\nTap Directory to choose a destination.\nTap Pause for the menu.\nHold Vessel to board.'
    : padMode
      ? 'Sol Court.\nMove and look with the sticks.\nPress A to interact.\nView opens the directory.\nStart opens the pause menu.\nHold Y to board.'
      : 'Sol Court.\nUse WASD to move and the mouse to look.\nPress E to interact.\nTab opens the directory.\nP or Escape pauses.\nHold N to board.';

// Narrate changes through the same live region as arrival and travel.
export function directoryAnnouncement(current: CityHud, previous?: CityHud) {
  if (current.cursor >= 0 && previous?.cursor !== current.cursor) {
    const index = routeOrder[current.cursor];
    const place = index === undefined ? undefined : destinations[index];
    if (!place) return;
    const opening = (previous?.cursor ?? -1) < 0 ? 'City directory. ' : '';
    return (
      opening +
      place.title +
      '. ' +
      place.role +
      '.' +
      (current.target === index ? ' Tracking. Select again to clear.' : '')
    );
  }
  if (current.cursor < 0 && previous && previous.cursor >= 0) {
    if (previous.target === current.target) return 'Directory closed.';
    const place = destinations[current.target];
    return place ? 'Tracking ' + place.title + ' on the compass.' : 'Route cleared.';
  }
  return undefined;
}
