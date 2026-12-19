// Measure in the actual caption font. A callsign or an unbroken transmission
// can exceed a whole row. Split at code points only when a word cannot fit.
export function captionRows(
  ctx: Pick<OffscreenCanvasRenderingContext2D, 'measureText'>,
  line: string,
  width: number,
): string[] {
  const rows: string[] = [];
  let row = '';
  const fits = (value: string) => ctx.measureText(value).width <= width;
  for (const word of line.trim().split(/\s+/u)) {
    const trial = row ? row + ' ' + word : word;
    if (fits(trial)) {
      row = trial;
      continue;
    }
    if (row) rows.push(row);
    row = '';
    for (const letter of word) {
      if (row && !fits(row + letter)) {
        rows.push(row);
        row = '';
      }
      row += letter;
    }
  }
  if (row) rows.push(row);
  return rows;
}
