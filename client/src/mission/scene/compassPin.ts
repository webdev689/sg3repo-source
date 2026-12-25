// The field compass and the city directory mark a waypoint with this diamond. As on the wrist map, a numbered station
// is solid where the route leads and hollow otherwise, and one the player tracks has a second frame.
export interface PinLook {
  id?: number | string;
  hollow?: boolean;
  framed?: boolean;
  threat?: boolean;
  aid?: boolean;
}

const ink = '#06101b';

export function compassPin(
  ctx: OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  tone: string,
  { id = 0, hollow = false, framed = false, threat = false, aid = false }: PinLook = {},
) {
  const fill = (left: number, top: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(left, top, w, h);
  };
  const diamond = (radius: number, color: string) => {
    for (let row = -radius; row <= radius; row++) {
      const w = radius - Math.abs(row);
      fill(x - w, y + row, 2 * w + 1, 1, color);
    }
  };
  if (framed) diamond(9, tone);
  diamond(framed ? 7 : 8, ink);
  diamond(framed ? 6 : 7, tone);
  if (hollow) diamond(5, '#122334');
  else {
    // Light falls from above, as on every plate in the field.
    const radius = framed ? 6 : 7;
    for (let row = -radius; row <= 0; row++) {
      const w = radius + row;
      fill(x - w, y + row, 1, 1, '#ffffff8c');
      if (w) fill(x + w, y + row, 1, 1, '#ffffff59');
    }
    for (let row = 1; row <= radius; row++) fill(x - radius + row, y + row, 2 * (radius - row) + 1, 1, '#06101b30');
  }
  if (id) {
    ctx.font = '9px Space, sans-serif';
    ctx.fillStyle = hollow ? tone : ink;
    ctx.fillText(String(id), x + 0.5, y + 3.5);
  } else if (aid) {
    fill(x - 1, y - 4, 3, 9, '#b3372c');
    fill(x - 4, y - 1, 9, 3, '#b3372c');
  } else if (threat) {
    fill(x - 1, y - 4, 3, 5, ink);
    fill(x - 1, y + 2, 3, 2, ink);
  } else {
    diamond(3, ink);
    diamond(1, tone);
  }
}
