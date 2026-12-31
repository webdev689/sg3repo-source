// One room-issued run seed and the original spawn number, including during replay and death.
// These streams never advance simulation randomness. Family is zero-based in the source rigs.
export type Species = 'husk' | 'skitter' | 'flicker' | 'shrike';
export type LatticeLook = {
  host: number;
  family: number;
  seed: number;
  growthSeed: number;
  mirrored: boolean;
  wear: number;
  tint: number;
};

// Husk v3's growth mixer. Each multiply is odd, so distinct uint32 spawn numbers stay distinct.
export function mix(v: number) {
  v = Math.imul(v ^ (v >>> 16), 0x7feb352d);
  v = Math.imul(v ^ (v >>> 15), 0x846ca68b);
  return (v ^ (v >>> 16)) >>> 0;
}

const salt = { husk: 0x376ac333, skitter: 0x39f1aae2, flicker: 0x71a55e13, shrike: 0x839f4b7b };

export function latticeLook(runSeed: number, kind: Species, spawnId: number): LatticeLook {
  const key = mix(runSeed ^ salt[kind]);
  const id = spawnId >>> 0;
  const seed = mix(key ^ id);
  const growth = mix(seed ^ 0x6c8e9cf5);
  const sign = key & 1 ? 1 : -1;
  let host: number, family: number;
  if (kind === 'husk') {
    // The four original gait / idle / impact tracks stay bound to id % 4. The bake assigns a
    // track by (host + family + 1) % 4. Walk all ten hosts per track, then visit the other
    // half of the growth families. Even steps within a group prevent adjacent host repeats.
    const track = id % 4;
    const step = 2 + 2 * ((key >>> 4) % 4);
    host = ((key >>> 8) + 30 + 3 * sign * (Math.floor(id / 4) % 10) + step * track) % 10;
    const half = (mix(key ^ (id % 40)) ^ Math.floor(id / 40)) & 1;
    family = ((track - host - 1) & 3) + 4 * half;
  } else if (kind === 'skitter') {
    // Each host keeps its own legs, gait, shell and finisher. Deal all eight shapes per host.
    host = ((key >>> 4) + 3 + sign * (id % 3)) % 3;
    family = (mix(key ^ host) + 3 * Math.floor(id / 3)) & 7;
  } else {
    host = ((key >>> 4) + 30 + 3 * sign * (id % 10)) % 10;
    family = ((key >>> 8) + id) % 3;
  }
  // V2 selects Fork / Spire / Fan by seed % 3. Husk v3 uses (seed - 1) & 7.
  const crown = growth - (growth % 3) + family;
  const growthSeed =
    kind === 'flicker'
      ? crown > 0xffffffff
        ? crown - 3
        : crown
      : kind === 'husk'
        ? ((growth & ~7) | ((family + 1) & 7)) >>> 0
        : seed;
  return {
    host,
    family,
    seed,
    growthSeed,
    mirrored: (mix(seed ^ 0x51a6) & 1) !== 0,
    wear: mix(seed ^ 0x70598c3) / 0xffffffff,
    tint: mix(seed ^ 0x76b91f1) / 0x7fffffff - 1,
  };
}

// The source rasters are little-endian RGBA. Age the cloth and shell towards ash, and bias the
// ruby facets towards ember or bruised violet. Keep the bright cores, ink and alpha intact.
export function latticePigment(rgba: number, look: Pick<LatticeLook, 'wear' | 'tint'>): number {
  const r = rgba & 255,
    g = (rgba >>> 8) & 255,
    b = (rgba >>> 16) & 255;
  if (!(rgba >>> 24) || Math.max(r, g, b) < 32 || (r > 229 && g > 156)) return rgba >>> 0;
  const ash = (r + 2 * g + b) / 4;
  const ruby = r > 1.55 * g && r > 1.24 * b;
  const cast = look.tint * (ruby ? r * 0.23 : ash * 0.067);
  const fade = look.wear * (ruby ? 0.065 : 0.42);
  const channel = (value: number, shift: number) =>
    Math.min(255, Math.max(0, Math.round(value + fade * (0.6 * ash - value) + shift)));
  return (
    ((rgba & 0xff000000) | channel(r, cast * 0.24) | (channel(g, cast * 0.45) << 8) | (channel(b, -cast) << 16)) >>> 0
  );
}
