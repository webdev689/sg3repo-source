// Environmental art direction for every planet of the galaxy map with ground to stand on, by the chart's own ids. A
// planet's terrain, which the map gives it too, decides its landforms, weather, plants and buildings; its colours are
// its own, after the globe the map paints. The four gas giants have no ground, and Raum has the campaign's.
import { SKY_WORLDS } from '../../platform/skyCatalog.ts';

/** What each kind of ground has for weather, and what the survey calls a front of it. */
const terrains = {
  spore: { storm: 'Spore rain', climate: 'rain' },
  frost: { storm: 'Whiteout', climate: 'snow' },
  cinder: { storm: 'Cinder fall', climate: 'ash' },
  ocean: { storm: 'Sea squall', climate: 'rain' },
  desert: { storm: 'Dust front', climate: 'dust' },
  crystal: { storm: 'Shard drift', climate: 'shards' },
  storm: { storm: 'Thunderstorm', climate: 'gale' },
} as const;
export type Terrain = keyof typeof terrains;

const title = (id: string) => id[0]!.toUpperCase() + id.slice(1);
/** `land` runs from the waterline through upland, exposed bed, cap rock and the distant skyline. */
function planet(id: string, terrain: Terrain, land: readonly number[], water: number, haze: number, sky: number) {
  const { system } = SKY_WORLDS.find((world) => world.id === id)!,
    [low, mid, high, bed, cap] = land as [number, number, number, number, number];
  return {
    ...{ id, name: title(id), region: title(system), terrain, ...terrains[terrain] },
    ...{ land: [low, mid, high, bed, cap] as const, water, haze, sky },
  };
}
export type Province = ReturnType<typeof planet>;

export const provinces = [
  planet('briar', 'spore', [0x646545, 0x83814b, 0x475c39, 0x384542, 0x857858], 0x357572, 0xf4dcaa, 0x315965),
  planet('tern', 'frost', [0x536877, 0x8f9a99, 0xcddee5, 0x3e5363, 0xdce8e8], 0x22546b, 0xfad7c1, 0x374f74),
  planet('rusk', 'cinder', [0x773b25, 0x67493e, 0x493c38, 0x302d32, 0x875039], 0xe74919, 0xf6a868, 0x372d39),
  planet('mire', 'ocean', [0x777250, 0x858453, 0x535c49, 0x3f4746, 0x797962], 0x3d7377, 0xbcd7cc, 0x2a4655),
  planet('bastion', 'desert', [0xc79055, 0xc38b54, 0xab653e, 0x673e31, 0xd8a061], 0x486665, 0xffd6a1, 0x435d78),
  planet('suture', 'crystal', [0x66576a, 0x795563, 0x483d54, 0x30283e, 0x925475], 0x523449, 0xe7b4a5, 0x393457),
  planet('kestrel', 'storm', [0x5a5f78, 0x666b86, 0x464a68, 0x2e3048, 0x8088a4], 0x2f4270, 0xa8aed4, 0x2a2c54),
  planet('juniper', 'spore', [0x7a7440, 0x9a9a45, 0x5f7a38, 0x3a4a3c, 0x9a8f52], 0x3c7a5a, 0xf0e08a, 0x3f6a58),
  planet('nacre', 'ocean', [0xb5a584, 0xa9a277, 0x6f7f5c, 0x55606a, 0xc4bba0], 0x2a7f8e, 0xf0e2d0, 0x2f5f84),
  planet('thorn', 'crystal', [0x7c5470, 0x94566f, 0x643a5c, 0x3a2440, 0xb06a90], 0x5e2f58, 0xf0b8c4, 0x4a2f5c),
  planet('parch', 'desert', [0xc97a4e, 0xc66d42, 0xa8492f, 0x642f2b, 0xe0905a], 0x4a6560, 0xffc08c, 0x5a4c66),
  planet('sylva', 'spore', [0x6f6d3c, 0x8fa04c, 0x4a7a40, 0x35483a, 0x8c8a56], 0x2f7f78, 0xe0eec0, 0x2e6470),
  planet('cress', 'ocean', [0x7e8660, 0x7f9a62, 0x4c6a58, 0x3a4c55, 0x8d9686], 0x1f5f9a, 0xd0dff0, 0x2a4c86),
  planet('flint', 'frost', [0x4a7480, 0x86aeb0, 0xb9e0e4, 0x2f5c6a, 0xcdf0ee], 0x1b6a78, 0xd5ecea, 0x2c5a72),
  planet('anvil', 'cinder', [0x7c4c22, 0x6e5538, 0x4f4336, 0x332e2c, 0x94683c], 0xf08a22, 0xf2b878, 0x3a3030),
  planet('brindle', 'desert', [0xb4826c, 0xa56e5c, 0x7f4a48, 0x53303c, 0xc8957a], 0x50606a, 0xf0c4a8, 0x4c4666),
  planet('vitria', 'crystal', [0x6c6a8a, 0x807aa0, 0x565080, 0x322f50, 0xa8a2cc], 0x3c3a68, 0xd0c8ee, 0x383a70),
  planet('marl', 'spore', [0x7c5f34, 0xa0803a, 0x6a6a34, 0x473c30, 0xa8824a], 0x7a6a2c, 0xf2c070, 0x54563e),
  planet('castor', 'storm', [0x586a70, 0x64787c, 0x435a62, 0x2b3c46, 0x82999a], 0x2c5a68, 0xa6c4cc, 0x26404f),
  planet('calyx', 'ocean', [0x8a6a5a, 0x9a7d5c, 0x5f5f4a, 0x4b3f44, 0x9b7b70], 0x8e3b45, 0xf0cfc4, 0x49506e),
  planet('orra', 'frost', [0x5c6284, 0x8d92a3, 0xc4cce0, 0x454a66, 0xd8dcf0], 0x33406e, 0xe9c9d8, 0x3d4470),
  planet('spar', 'cinder', [0x84301f, 0x703a30, 0x4e302e, 0x2e2426, 0x974736], 0xe8381a, 0xf08a62, 0x3c2430),
  planet('cairn', 'frost', [0x66696a, 0x7e7f7c, 0xb7bdbb, 0x4d4c4a, 0xd6d6d0], 0x3a5560, 0xe6dccb, 0x4b5a68),
  planet('vigil', 'storm', [0x55628c, 0x6070a0, 0x3c4c82, 0x263058, 0x7c90c4], 0x26468a, 0x9cb6ee, 0x20306a),
  planet('eidolon', 'crystal', [0x8a7078, 0xa8858c, 0x775a68, 0x46333f, 0xd0aab0], 0x5c3c50, 0xf6d6d0, 0x54405a),
  planet('ember', 'cinder', [0x5a3a3c, 0x4c4348, 0x37343a, 0x232228, 0x6e5654], 0xd9502c, 0xc9a193, 0x2a2834),
  planet('moth', 'desert', [0xc4ab88, 0xb99c7c, 0x967a66, 0x5f4c4a, 0xd4c2a2], 0x5a6a68, 0xf2e2c8, 0x5a6a80),
  planet('chime', 'crystal', [0x54507a, 0x644f88, 0x40386c, 0x28224a, 0x7c68a8], 0x2f2c5c, 0xc4b0e8, 0x2c2a58),
  planet('lark', 'spore', [0x55664c, 0x6a8a5c, 0x35594a, 0x2d423f, 0x70806a], 0x2a6a70, 0xcfe6d2, 0x284c5c),
  planet('fallow', 'desert', [0xd6ac54, 0xd0a24a, 0xb47c34, 0x72492a, 0xe8c670], 0x4c6a5c, 0xffe6a0, 0x3f6684),
  planet('farwatch', 'frost', [0x4a6ca0, 0x6f93c0, 0xa9c9f2, 0x2b4a80, 0xcfe0fb], 0x1c4c94, 0xc8d8f6, 0x243a78),
] as const;

/** The first planet of each terrain: a planet's landforms and buildings are its terrain's, so these have them all. */
export const firsts: readonly Province[] = provinces.filter(
  ({ terrain }, i) => provinces.findIndex((other) => other.terrain === terrain) === i,
);

const channels = [16, 8, 0] as const;
/** A colour chosen on the first planet of a terrain, as planet `p` of the same terrain has it: moved by as much as the
 *  two differ in their land, or in their haze. */
export function cast(p: Province, colour: number, by: 'land' | 'haze' = 'land'): number {
  const first = firsts.find(({ terrain }) => terrain === p.terrain)!;
  const mean = ({ land, haze }: Province, n: number) =>
    by === 'haze' ? (haze >> n) & 255 : land.reduce((sum, part) => sum + ((part >> n) & 255), 0) / land.length;
  return channels.reduce<number>((made, n) => {
    const value = Math.round(((colour >> n) & 255) + mean(p, n) - mean(first, n));
    return made | (Math.max(0, Math.min(255, value)) << n);
  }, 0);
}
export type SiteKind = 'drop' | 'relay' | 'works' | 'siphon' | 'dock' | 'cache';
export const orders = {
  drop: ['Service yard', 'Deploy into the service yard. The dispatch tower marks the road out.'],
  relay: [
    'Relay mast',
    'Recover the burst log from the antenna base. Approach under the dish or take the flanking equipment bays.',
  ],
  works: ['Pumping station', 'Isolate the pumping station. The pipe racks screen the approach to the valve court.'],
  siphon: ['Drill site', 'Sever the feed at the drill. Use the service lane to break sightlines across the pit.'],
  cache: ['Wrecked tanker', 'Search the derailed supply run for field stores. Watch the high side of the road.'],
  dock: [
    'Transmat pad',
    'After both primary tasks, activate the transmitter. Hold for arrival, then reach the circle before it closes.',
  ],
} as const;
