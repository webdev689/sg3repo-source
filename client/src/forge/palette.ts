// Stargrim's palette (`shared/palette.json`): named ramps of sixteen colours, dark to light. Every colour a figure and
// the testground show is one of them; a ramp's step is chosen by light.

/** A colour, each channel 0 to 255. */
export type Rgb = readonly [number, number, number];

export const STEPS = 16;

/** The palette, its ramps by name. */
export type Palette = ReadonlyMap<string, readonly Rgb[]>;

const HEX = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;

function rgbOf(hex: unknown, what: string): Rgb {
  const parts = typeof hex === 'string' ? HEX.exec(hex) : null;
  if (!parts) throw new Error(`${what} is no #rrggbb colour`);
  const [red, green, blue] = parts.slice(1).map((part) => parseInt(part, 16));
  return [red ?? 0, green ?? 0, blue ?? 0];
}

/** The palette from its JSON; throws, saying what is wrong, where a ramp is not sixteen colours. */
export function readPalette(json: unknown): Palette {
  const ramps = (json as { readonly ramps?: unknown } | null)?.ramps;
  if (!Array.isArray(ramps)) throw new Error('the palette has no ramps');
  return new Map(
    ramps.map((ramp: { readonly name?: unknown; readonly steps?: unknown }, index) => {
      const name = typeof ramp.name === 'string' ? ramp.name : `ramp ${index}`;
      if (!Array.isArray(ramp.steps) || ramp.steps.length !== STEPS) throw new Error(`${name} is not ${STEPS} steps`);
      return [name, ramp.steps.map((step: unknown, rung) => rgbOf(step, `${name}'s step ${rung}`))] as const;
    }),
  );
}

/** A ramp of the palette; throws where the palette has none of that name, as a name the code holds is wrong. */
export function rampOf(palette: Palette, name: string): readonly Rgb[] {
  const ramp = palette.get(name);
  if (!ramp) throw new Error(`the palette has no ramp ${name}`);
  return ramp;
}

/** A step of a ramp, its channels from 0 to 1, as a shader takes it. */
export function unit(palette: Palette, name: string, step: number): readonly [number, number, number] {
  const colour = rampOf(palette, name)[Math.max(0, Math.min(STEPS - 1, Math.round(step)))] ?? [0, 0, 0];
  return [colour[0] / 255, colour[1] / 255, colour[2] / 255];
}

/** The palette the site carries (`shared/palette.json`), read. */
export async function loadPalette(): Promise<Palette> {
  const url = new URL('../../../shared/palette.json', import.meta.url);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`the palette at ${url.pathname} answered ${response.status}`);
  return readPalette(await response.json());
}
