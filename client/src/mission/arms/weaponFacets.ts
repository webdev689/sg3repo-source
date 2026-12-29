// Work on material indices at equip time. Never sample a neighbouring surface,
// the sky, animated charge strips, hands or the glass to make a new shade.
export function clusterPlates(src: Uint32Array, dst: Uint32Array, keys: Uint8Array, w: number) {
  // On a broad face the supersampled normal occasionally alternates between
  // adjacent steps. Snap a lone sample to the surrounding step. A one-texel
  // ridge with neighbours along its length (including diagonals) survives.
  const original = keys.slice();
  for (let i = w + 1; i < keys.length - w - 1; i++) {
    const k = original[i]!;
    if (!(k & 7) || (k & 7) === 7 || i % w === 0 || i % w === w - 1) continue;
    const l = original[i - 1]!,
      r = original[i + 1]!,
      t = original[i - w]!,
      b = original[i + w]!;
    const j = l === r ? i - 1 : t === b ? i - w : -1;
    if (j < 0) continue;
    const adjacent = original[j]!;
    if ((k ^ adjacent) >= 8 || Math.abs(k - adjacent) !== 1 || (adjacent & 7) < 2) continue;
    const matches = Number(l === adjacent) + Number(r === adjacent) + Number(t === adjacent) + Number(b === adjacent);
    if (matches < 3) continue;
    const tl = original[i - w - 1],
      tr = original[i - w + 1],
      bl = original[i + w - 1],
      br = original[i + w + 1];
    if ((tl === k && br === k) || (tr === k && bl === k)) continue;
    const corners =
      Number(tl === adjacent) + Number(tr === adjacent) + Number(bl === adjacent) + Number(br === adjacent);
    if (matches + corners < 5) continue;
    keys[i] = adjacent;
    src[i] = src[j]!;
    dst[i] = dst[j]!;
  }
}

// Fixed emitter inlays, distinct from the live charge map. Use the material's
// existing joins to find the glass lips, never screen space or a timer.
const bars = new Map<number, readonly number[]>();
function insert(keys: string, tones: string) {
  const rgb = (str: string) =>
    str.split(' ').map((s) => {
      const n = parseInt(s, 16);
      return (0xff000000 | (n >> 16) | (n & 0xff00) | ((n & 255) << 16)) >>> 0;
    });
  const ramp = rgb(tones);
  for (const key of rgb(keys)) bars.set(key, ramp);
}
insert('09c472 32ef91', '005537 009653 00cb65 35f192 9fffc9');
insert('c6393d ff554a', '80162e df262d ff5037 ff8965 ffe1ac');
insert('355dff 587fff', '152298 123def 216aff 60afff c2edff');
insert('8f76ab b39bc9', '5c397a 9558af cc86e5 efb2ff ffe9fb');

export function lightInlays(src: Uint32Array, dst: Uint32Array, w: number, mask?: Uint8Array) {
  // Only light connected runs. This leaves single studs and contact pixels intact.
  const sample = (i: number) =>
    mask?.[(Math.floor(i / w) >> 1) * (w >> 1) + ((i % w) >> 1)] ? undefined : bars.get(src[i]!);
  for (let i = 0; i < src.length;) {
    const ramp = sample(i);
    if (!ramp) {
      i++;
      continue;
    }
    const edge = w - (i % w);
    let n = 1;
    while (n < edge && sample(i + n) === ramp) n++;
    if (n >= 5)
      for (let j = 0; j < n; j++) {
        const p = i + j;
        const top = sample(p - w) !== ramp;
        const foot = sample(p + w) !== ramp;
        // One hot catch on the top left, full-depth colour in the middle
        // and a darker return on the lower and right edges.
        const rim = j === 0 || j === n - 1;
        const bottom = sample(p + 2 * w) !== ramp;
        const depth = top ? (rim ? 2 : j >= 2 && j < Math.min(7, n - 2) ? 4 : 3) : foot ? 0 : rim || bottom ? 1 : 2;
        dst[p] = ramp[depth]!;
      }
    i += n;
  }
}

// The bionic wrist uses the same dark keyline as the receiver. Set it
// inside the occupied pixels, so neither fingers nor hand contacts move.
export function handRim(pixels: Uint32Array, w: number) {
  for (let i = 0; i < pixels.length; i++) {
    const c = pixels[i]!;
    if (c >>> 24 !== 255) continue;
    const x = i % w;
    const left = !x || !pixels[i - 1];
    const top = i < w || !pixels[i - w];
    if (left || top || x === w - 1 || !pixels[i + 1]) pixels[i] = 0xff100906;
    else {
      const value = c & 255;
      // An exposed knuckle catches the key one sample inside its outline.
      // The top edge of the taller wrist plates gets a short reflected lip.
      const rim = x < 2 || !pixels[i - 2] || !pixels[i - 2 * w];
      const shoulder = value >= 60 && value < 125 && (pixels[i - w]! & 255) < 50 && (pixels[i + w]! & 255) >= value;
      if (shoulder && !rim) pixels[i] = 0xff918e92;
      else if (rim && value >= 125) pixels[i] = 0xffedf1f6;
      else if (value >= 80 && value < 125 && rim) pixels[i] = 0xffc7ccd5;
      else if (value >= 50 && value < 80 && (pixels[i - w]! & 255) < 28 && (pixels[i + w]! & 255) >= value)
        pixels[i] = 0xff696770;
    }
  }
}
