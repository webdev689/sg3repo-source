// Measure in the actual caption font. A callsign or an unbroken transmission
// can exceed a whole row. Split only at grapheme boundaries, so a mark,
// flag or joined emoji stays with the character that owns it.
let segmenter: Intl.Segmenter | undefined;
function* clusters(word: string) {
  if (typeof Intl.Segmenter !== 'function') {
    yield* word;
    return;
  }
  segmenter ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  for (const part of segmenter.segment(word)) yield part.segment;
}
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
    if (fits(word)) {
      row = word;
      continue;
    }
    row = '';
    for (const letter of clusters(word)) {
      if (row && !fits(row + letter)) {
        rows.push(row);
        row = '';
      }
      row += letter;
    }
  }
  if (row) rows.push(row);
  // Avoid leaving a final name or short word alone on a new line. Only
  // move a whole word and never add a row or break an oversized token.
  const before = rows.at(-2),
    tail = rows.at(-1);
  if (before && tail && !tail.includes(' ') && tail.length <= 10) {
    const split = before.lastIndexOf(' ');
    if (split > before.indexOf(' ')) {
      const joined = before.slice(split + 1) + ' ' + tail;
      if (fits(joined) && ctx.measureText(joined).width <= ctx.measureText(before).width) {
        rows[rows.length - 2] = before.slice(0, split);
        rows[rows.length - 1] = joined;
      }
    }
  }
  return rows;
}
