// The enemy's places as every map marks them: the landing map on the page, and the wrist's.
type Pen = Pick<
  OffscreenCanvasRenderingContext2D,
  | 'save'
  | 'restore'
  | 'beginPath'
  | 'arc'
  | 'moveTo'
  | 'lineTo'
  | 'closePath'
  | 'fill'
  | 'stroke'
  | 'fillStyle'
  | 'strokeStyle'
  | 'lineWidth'
  | 'createRadialGradient'
>;
interface Held {
  readonly size: 'job' | 'post' | 'light' | 'medium' | 'heavy';
}
const night = '#160b14',
  lit = '#ff5a4a',
  dim = '#e2968c';
/** How far a camp's glow reaches, pixels at a scale of one, by its size. */
const glows = { job: 20, post: 9, light: 17, medium: 24, heavy: 32 } as const;

/** One of the enemy's places on a map. A camp glows, and has a spike for each of its nests: one, two or three. A
 *  post is a small ring round a dot, and guards at a job only glow, under its own mark. One that has fallen is
 *  crossed out. */
export function campMark(pen: Pen, x: number, y: number, { size }: Held, scale: number, fallen = false) {
  const reach = glows[size] * scale;
  pen.save();
  if (!fallen) {
    const haze = pen.createRadialGradient(x, y, 0, x, y, reach);
    haze.addColorStop(0, size === 'post' ? '#ff5a4a55' : '#ff4a3cb0');
    haze.addColorStop(0.45, size === 'post' ? '#ff5a4a22' : '#ff4a3c55');
    haze.addColorStop(1, '#ff4a3c00');
    pen.fillStyle = haze;
    pen.beginPath();
    pen.arc(x, y, reach, 0, Math.PI * 2);
    pen.fill();
  }
  pen.lineWidth = 1.4 * scale;
  pen.strokeStyle = fallen ? '#8b9ca3' : dim;
  if (fallen) {
    const arm = 4 * scale;
    pen.beginPath();
    pen.moveTo(x - arm, y - arm);
    pen.lineTo(x + arm, y + arm);
    pen.moveTo(x + arm, y - arm);
    pen.lineTo(x - arm, y + arm);
    pen.stroke();
  } else if (size === 'post') {
    pen.beginPath();
    pen.arc(x, y, 4 * scale, 0, Math.PI * 2);
    pen.stroke();
    pen.beginPath();
    pen.arc(x, y, 1.3 * scale, 0, Math.PI * 2);
    pen.fillStyle = dim;
    pen.fill();
  } else if (size !== 'job') {
    const count = size === 'light' ? 1 : size === 'medium' ? 2 : 3,
      [w, h] = [4.2 * scale, 11 * scale];
    for (let n = 0; n < count; n++) {
      const left = x + (n - (count - 1) / 2) * w * 1.7,
        tall = h * (n === (count - 1) / 2 ? 1 : 0.76);
      pen.beginPath();
      pen.moveTo(left, y + h * 0.42 - tall);
      pen.lineTo(left + w, y + h * 0.42);
      pen.lineTo(left - w, y + h * 0.42);
      pen.closePath();
      pen.strokeStyle = night;
      pen.lineWidth = 2.4 * scale;
      pen.stroke();
      pen.fillStyle = lit;
      pen.fill();
    }
  }
  pen.restore();
}
