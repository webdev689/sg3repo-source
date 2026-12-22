// Both the field compass and the city directory indicate a tracked waypoint with this diamond.
export function compassPin(ctx: OffscreenCanvasRenderingContext2D, x: number, centerY: number, tone: string, id = 0) {
  const ink = '#06101b';
  const fill = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const radius = id ? 7 : 5;
  for (let y = -radius; y <= radius; y++) {
    const w = radius - Math.abs(y);
    fill(x - w - 1, centerY + y, 2 * w + 3, 1, ink);
    fill(x - w, centerY + y, 2 * w + 1, 1, tone);
  }
  if (id) {
    ctx.font = '9px Space, sans-serif';
    ctx.fillStyle = ink;
    ctx.fillText(String(id), x + 0.5, centerY + 3.5);
  } else fill(x - 1, centerY - 1, 3, 3, ink);
}
