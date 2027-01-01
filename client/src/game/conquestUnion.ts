// A Union's orders on its frigate's galaxy map: its home port, its rally and the frigates over the planet in view.
import { kit } from './conquestSurface.ts';
import type { ChartState, Paint } from './conquestTypes.ts';

/** What the side panel writes with (`conquestMenus.ts`). Each but `button` gives the height the next starts at. */
interface Pen {
  readonly bottom: number;
  readonly left: number;
  readonly span: number;
  readonly size: number;
  readonly heading: (title: string, x: number, y: number, wide: number) => number;
  readonly paragraph: (line: string, x: number, y: number, wide: number) => number;
  readonly button: (
    id: string,
    label: string,
    ...place: [x: number, y: number, wide: number, high: number, chosen?: boolean]
  ) => void;
}

const kinds = ['home', 'rally'] as const;
type Kind = (typeof kinds)[number];
const idOf = (kind: Kind) => 'dir-union-' + kind;
const nameOf = ({ data }: ChartState, planet: string) => data.worlds.find(({ id }) => id === planet)?.name ?? '';

/** What an officer may order of the planet in view: the port it already is needs no order. */
const open = ({ union, world }: ChartState) =>
  union?.officer && !union.sending() ? kinds.filter((kind) => kind !== 'home' || union.home !== world.id) : [];

/** The first press asks, and the second sends. */
export function unionOrder(state: ChartState, id: string) {
  const kind = open(state).find((each) => idOf(each) === id);
  if (!kind) return;
  const asked = kind + '/' + state.world.id;
  state.follow = true;
  if (state.asking === asked) {
    delete state.asking;
    state.union!.send({ type: kind, planet: state.world.id });
  } else state.asking = asked;
}

/** The arrows choose an order, and Enter gives it. */
export function unionKey(state: ChartState, key: string) {
  const orders = open(state);
  if (!orders.length) return;
  const row = Math.min(state.row ?? 0, orders.length - 1);
  if (key === 'Enter') return unionOrder(state, idOf(orders[row]!));
  const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[key];
  if (!step) return;
  state.row = (row + step + orders.length) % orders.length;
  delete state.asking;
  state.follow = true;
}

export function drawUnion(ui: Paint, state: ChartState, top: number, pen: Pen): number {
  const { world, union } = state;
  if (!union) return top;
  const { bottom, left, span, size, heading, paragraph, button } = pen;
  const right = left + span;
  let y = heading(`${union.name} [${union.tag}]`, left, top, span);
  const row = (label: string, value: string, face: 'signal' | 'mono' = 'signal') => {
    ui.text(label, left, y + 11, size, kit.muted, 'signal', 'left', span * 0.5);
    ui.text(value, right, y + 11, size, kit.text, face, 'right', span * 0.48);
    y += 26;
  };
  row('Home port', nameOf(state, union.home));
  row('Rally', nameOf(state, union.rally) || 'None');
  const ships = union.ships.filter(({ planet }) => planet === world.id);
  y = heading(world.name, left, y + 12, span);
  row('Frigates in orbit', String(ships.length), 'mono');
  for (const { name, tag, crew } of ships) row(`${name} [${tag}]`, crew + ' aboard', 'mono');
  y += 8;
  if (!union.officer) return paragraph('Only Union officers give orders here.', left, y, span);
  if (union.sending()) return paragraph('Sending order…', left, y, span);
  const orders = open(state);
  if (orders.length < kinds.length) y = paragraph('This is your home port.', left, y, span) + 6;
  const words = {
    home: ['Make home port', `Make ${world.name} your home port?`, 'Confirm home port'],
    rally: ['Call rally', `Call Union members and allies to ${world.name} for three days?`, 'Confirm rally'],
  } as const;
  const chosen = Math.min(state.row ?? 0, orders.length - 1);
  for (const [i, kind] of orders.entries()) {
    const [order, question, confirm] = words[kind];
    const asked = state.asking === kind + '/' + world.id;
    if (asked) y = paragraph(question, left, y, span) + 4;
    button(idOf(kind), asked ? confirm : order, left, y, span, 44, asked || (!state.touched && i === chosen));
    y += 52;
    // The orders are the panel's last rows, which a short screen has below its fold.
    if (state.follow && (state.asking ? asked : i === chosen)) {
      state.scroll += Math.max(0, y - bottom);
      delete state.follow;
    }
  }
  return y;
}
