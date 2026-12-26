// The ground the war is fought over: every planet of the galaxy map but Raum, which is safe, with the planets it
// borders on the chart and its regions, each with who held it as the war began. From `tools/stargrim/conquest-*.tsv`,
// which `galaxy.test.ts` holds it to.
import type { Foundry } from '../armory.ts';

/** Who holds a region: a faction, the Lattice, or nobody. */
export type Holder = Foundry | 'Lattice' | null;
export type Terrain = 'spore' | 'frost' | 'ocean' | 'desert' | 'cinder' | 'crystal' | 'storm' | 'gas';

export interface Planet {
  readonly id: string;
  readonly system: string;
  readonly terrain: Terrain;
  /** The planets it borders, over which an attack comes. Two borders face each other over each gap between sectors. */
  readonly borders: readonly string[];
  /** Its regions, as the map names them: `tern/cold-harbor`. */
  readonly regions: readonly string[];
}

/** Who holds a region, by the letter it is written with. */
export const HOLDERS: Readonly<Record<string, Holder>> = {
  'C': 'Crimson',
  'J': 'Jovian',
  'S': 'Saturnian',
  'D': 'Dorset',
  'L': 'Lattice',
  '-': null,
};

/** Each planet's system, terrain, borders and regions. */
const CHART: Readonly<Record<string, readonly [system: string, terrain: Terrain, borders: string, sites: string]>> = {
  tern: [
    'keel',
    'frost',
    'juniper aurum nacre vigil',
    'cold-harbor:C chain-ridge:C south-cut:S long-sound:C foxtail:D',
  ],
  juniper: [
    'keel',
    'spore',
    'tern rusk nacre anvil',
    'sower-fen:S white-birch:S north-silo:S root-cellar:S bankside:S loom-valley:S',
  ],
  aurum: ['keel', 'gas', 'tern nacre thorn', 'crown-spar:J gantry-nine:J low-anchor:J tether-end:D'],
  rusk: [
    'vesper',
    'cinder',
    'juniper nacre kestrel parch ferro',
    'gunmetal-rise:D last-bore:D cinder-cone:C brass-gate:C black-acre:J battery-hill:D',
  ],
  nacre: [
    'vesper',
    'ocean',
    'tern juniper aurum rusk thorn kestrel',
    'breakwater:L lantern-shoal:C gannet-sound:J east-pier:C salt-orchard:S',
  ],
  thorn: [
    'vesper',
    'crystal',
    'aurum nacre kestrel sylva cress',
    'needle-field:S spiral-yard:L hollow-mouth:C glass-quarry:J shard-pass:D split-mirror:L',
  ],
  kestrel: [
    'vesper',
    'storm',
    'rusk nacre thorn parch cress flint',
    'high-kite:J gale-post:J dry-lightning:J cloud-mill:J tempest-bay:J',
  ],
  parch: [
    'morrow',
    'desert',
    'rusk kestrel flint',
    'salt-ladder:J bronze-dune:J well-seven:S clay-basin:J silk-road:J rust-lantern:S picket-line:D',
  ],
  sylva: ['morrow', 'spore', 'thorn cress', 'barley-yard:S clover-gate:S tin-river:D chaff-beds:D'],
  cress: [
    'morrow',
    'ocean',
    'thorn kestrel sylva flint',
    'floodplain:L moss-key:S long-jetty:S reed-hook:- half-moon:L',
  ],
  flint: [
    'morrow',
    'frost',
    'kestrel parch cress',
    'blue-scar:L wind-shelf:C south-pack:- the-narrows:L frost-needle:- stillwater:-',
  ],
  anvil: ['calder', 'cinder', 'juniper brindle ferro vitria', 'strike-basin:C firing-step:C slag-pit:C tongs-reach:C'],
  brindle: [
    'calder',
    'desert',
    'anvil vitria suture cairn',
    'canvas-road:J west-muster:J coil-tower:C furnace-flats:D dust-crown:L',
  ],
  ferro: [
    'calder',
    'gas',
    'rusk anvil vitria marl castor',
    'lead-balloon:J line-six:J mooring-ring:J spare-mast:S lighter-deck:J galley-rail:L',
  ],
  vitria: [
    'calder',
    'crystal',
    'anvil brindle ferro suture castor calyx',
    'lens-gate:L crystal-fan:L black-lens:D polished-cut:C prism-ford:D pale-shards:C',
  ],
  suture: [
    'lacuna',
    'crystal',
    'brindle vitria calyx mire',
    'split-arch:D needle-bridge:C clear-vein:D cut-glass:D quarry-neck:J',
  ],
  marl: ['lacuna', 'spore', 'ferro castor bastion orra', 'amber-ward:L bitter-pond:L low-orchard:- sickbed:L'],
  castor: [
    'lacuna',
    'storm',
    'ferro vitria marl calyx orra spar',
    'rotor-beach:D low-gale:D signal-hill:D blue-static:L wind-brace:J copper-fork:J',
  ],
  calyx: [
    'lacuna',
    'ocean',
    'vitria suture castor spar oxbow',
    'plankton-bay:S north-wake:S lost-harbor:S battle-reef:C buoy-garden:L',
  ],
  bastion: [
    'rook',
    'desert',
    'marl orra',
    'rampart:D redoubt:D gate-eleven:D salient:D crown-battery:D powder-store:D',
  ],
  orra: [
    'rook',
    'frost',
    'marl castor bastion spar',
    'dusk-shelf:L watchglass:D back-channel:S pack-line:S headwall:D',
  ],
  spar: ['rook', 'cinder', 'castor calyx orra oxbow', 'steam-bell:C chain-fall:C brimstone:J iron-walk:D'],
  oxbow: ['rook', 'gas', 'calyx spar', 'port-clamp:L spillway:J red-draft:- pump-deck:J freight-arm:- ladle-crane:-'],
  cairn: [
    'orison',
    'frost',
    'brindle vigil eidolon briar',
    'stone-choir:L hush-pass:- white-field:L north-cairn:- old-grave:-',
  ],
  vigil: [
    'orison',
    'storm',
    'tern cairn briar ember',
    'night-post:D the-mast:D drum-hill:C march-camp:D old-receiver:D hail-basin:J',
  ],
  eidolon: ['orison', 'crystal', 'cairn briar mire moth', 'resonant-hall:L choir-loft:L faint-echo:- rose-window:L'],
  briar: [
    'orison',
    'spore',
    'cairn vigil eidolon ember moth umbra',
    'weir-gate:S waterwheel:S walled-garden:S tangled-bank:L green-tide:-',
  ],
  ember: [
    'sable',
    'cinder',
    'vigil briar umbra',
    'lantern-row:C ash-house:C soot-mill:C foreman-yard:J old-ladle:J stack-seven:C',
  ],
  mire: [
    'sable',
    'ocean',
    'suture eidolon moth chime lark',
    'reed-line:L driftwood:L sand-gate:S brackish-cut:- nine-islands:-',
  ],
  moth: [
    'sable',
    'desert',
    'eidolon briar mire umbra lark fallow',
    'dead-band:J dish-array:C dune-wall:- last-echo:D east-horn:D sunken-relay:C',
  ],
  umbra: ['sable', 'gas', 'briar ember moth fallow farwatch', 'stone-ring:L tow-hook:L spindle:- ballast-one:-'],
  chime: [
    'meridian',
    'crystal',
    'mire lark',
    'bell-flats:L tuning-fork:- facet-ridge:L still-glass:- crystal-arch:L henge-line:-',
  ],
  lark: [
    'meridian',
    'spore',
    'mire moth chime fallow',
    'lichen-walk:S the-cistern:S wild-mint:J fern-hill:S spore-bed:S overgrowth:C bower-dam:J',
  ],
  fallow: ['meridian', 'desert', 'moth umbra lark farwatch', 'crosswind:C prop-stand:L chalk-road:C old-runway:-'],
  farwatch: [
    'meridian',
    'frost',
    'umbra fallow',
    'outer-light:L broken-compass:L night-shelf:- starboard-ice:- dark-sound:L',
  ],
};

const begun = new Map<string, Holder>();
export const PLANETS: ReadonlyMap<string, Planet> = new Map(
  Object.entries(CHART).map(([id, [system, terrain, borders, sites]]) => {
    const regions = sites.split(' ').map((site) => {
      const [name, holder] = site.split(':') as [string, string],
        region = `${id}/${name}`;
      begun.set(region, HOLDERS[holder]!);
      return region;
    });
    return [id, { id, system, terrain, borders: borders.split(' '), regions }];
  }),
);

/** Every region, in the order the war keeps them, and who held each as it began. */
export const REGIONS: readonly string[] = [...begun.keys()];
export const FIRST_HOLDERS: ReadonlyMap<string, Holder> = begun;

export const planetOf = (region: string): Planet | undefined => PLANETS.get(region.slice(0, region.indexOf('/')));

/** Whether a region can be fought over: it is one of the map's, and its planet has ground to land on. */
export const hasGround = (region: string): boolean => {
  const planet = planetOf(region);
  return !!planet && planet.terrain !== 'gas' && begun.has(region);
};

/** Offsets into the shared map and its routes use the same order as the galaxy chart. */
export const PLACES: ReadonlyMap<string, number> = new Map(REGIONS.map((region, index) => [region, index]));
export const holderOf = (war: { readonly held: string }, region: string): Holder =>
  HOLDERS[war.held[PLACES.get(region) ?? -1] ?? '-'] ?? null;

const routes = new Map<string, readonly string[]>();
for (const { id, borders, regions } of PLANETS.values()) {
  const near = [id, ...borders].flatMap((planet) => PLANETS.get(planet)!.regions);
  for (const region of regions)
    routes.set(
      region,
      near.filter((other) => other !== region),
    );
}

/** A region may be approached from the rest of its planet and its immediate neighbours. */
export const beside = (region: string): readonly string[] => routes.get(region) ?? [];
