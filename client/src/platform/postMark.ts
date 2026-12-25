// A command post as every map and display marks it, by its letter: a shield where the squad's side has it, the shield
// turned over where the enemy does, and a square where nobody has. It is filled as far as whoever takes it has got.
type Pen = Pick<
  OffscreenCanvasRenderingContext2D,
  | 'save'
  | 'restore'
  | 'beginPath'
  | 'moveTo'
  | 'lineTo'
  | 'closePath'
  | 'clip'
  | 'fill'
  | 'stroke'
  | 'fillRect'
  | 'fillText'
  | 'fillStyle'
  | 'strokeStyle'
  | 'lineWidth'
  | 'font'
  | 'textAlign'
  | 'textBaseline'
>;
/** The posts of a fight by the letters the game calls them, from the squad's own end. */
export const letters = 'ABCDE';
export type PostHolder = 'ours' | 'theirs' | null;
interface Marked {
  readonly letter: string;
  readonly holder: PostHolder;
  /** How far it is a side's: the squad's own at 1, the enemy's at -1. As its holder has it, where it is not said. */
  readonly hold?: number;
}
const night = '#06121e',
  paper = '#d8e6ee';
/** Each side's colour, on the ground as on every map; what nobody has is white. */
export const sideInk = { ours: '#79ead6', theirs: '#ff766a', none: paper } as const;
export const inkOf = (holder: PostHolder) => sideInk[holder ?? 'none'];

const shield = [-8, -8, 8, -8, 8, 3, 0, 9, -8, 3] as const,
  shapes: Readonly<Record<keyof typeof sideInk, readonly number[]>> = {
    ours: shield,
    theirs: shield.map((n, i) => (i % 2 ? 1 - n : n)),
    none: [-8, -7.5, 8, -7.5, 8, 8.5, -8, 8.5],
  };

export function postMark(
  pen: Pen,
  x: number,
  y: number,
  { letter, holder, hold = holder === 'ours' ? 1 : holder === 'theirs' ? -1 : 0 }: Marked,
  k: number,
) {
  const far = Math.abs(hold),
    shape = shapes[holder ?? 'none'];
  pen.save();
  pen.beginPath();
  for (let i = 0; i < shape.length; i += 2) pen[i ? 'lineTo' : 'moveTo'](x + shape[i]! * k, y + shape[i + 1]! * k);
  pen.closePath();
  pen.lineWidth = 4 * k;
  pen.strokeStyle = night;
  pen.stroke();
  pen.lineWidth = 2 * k;
  pen.strokeStyle = inkOf(holder);
  pen.stroke();
  pen.fillStyle = night;
  pen.fill();
  pen.clip();
  pen.fillStyle = hold > 0 ? sideInk.ours : sideInk.theirs;
  pen.fillRect(x - 9 * k, y + (9 - 18 * far) * k, 18 * k, 18 * far * k);
  pen.restore();
  pen.fillStyle = far > 0.55 ? night : paper;
  pen.font = `600 ${10.5 * k}px Space, sans-serif`;
  [pen.textAlign, pen.textBaseline] = ['center', 'alphabetic'];
  pen.fillText(letter, x, y + 4 * k);
}
