// Sun in clear air, then diffuse light from the open sky in a shadow. The channels are RGB gains,
// with 200 neutral. Two 24-bit integers fit exactly in the two unused moon seed components. These
// are multipliers for SG3's painted colours, not display hex codes. Set once per scene.
export type Daylight = readonly [sun: number, sky: number];

export const raumLight: Daylight = [0xd3cbc0, 0x818f9e];
export const daylight: Readonly<Record<string, Daylight>> = {
  // Amber filtered through a canopy. On the coast the lower sky is much brighter.
  briar: [0xcbd3ae, 0x708f80],
  juniper: [0xd9d19f, 0x878e71],
  sylva: [0xc3d3b1, 0x608878],
  marl: [0xe0c49f, 0x8e786c],
  lark: [0xc7d6b9, 0x71928f],
  mire: [0xc9d5c7, 0x658999],
  nacre: [0xe3d6b8, 0x7a9eb3],
  cress: [0xd2d7bf, 0x6991a0],
  calyx: [0xe2c4af, 0x867f96],
  // Ice reflects blue into even the unlit faces.
  tern: [0xe0deda, 0x788fc0],
  flint: [0xc7d6e2, 0x6c8ca4],
  orra: [0xdcd2e1, 0x807eae],
  cairn: [0xdad2c8, 0x757e90],
  farwatch: [0xcbd9eb, 0x7199c5],
  // Copper sun, violet ash in shadow. Avoid adding a second orange wash beside lava.
  rusk: [0xebb58c, 0x896887],
  anvil: [0xecc38c, 0x82697b],
  spar: [0xe8a084, 0x836579],
  ember: [0xd8ac9e, 0x6c627e],
  bastion: [0xe8ce9f, 0x927986],
  parch: [0xeab68e, 0x926971],
  brindle: [0xe0bea5, 0x846f81],
  moth: [0xdfd1bc, 0x887e8d],
  fallow: [0xe9d397, 0x89846e],
  // The cold fill holds a silhouette against a brightly lit mineral face.
  suture: [0xd9bde1, 0x806696],
  thorn: [0xe6b4cd, 0x835d85],
  vitria: [0xcbbde9, 0x726ca2],
  eidolon: [0xdab9da, 0x795f91],
  chime: [0xbebee5, 0x625c9a],
  kestrel: [0xb1bdd7, 0x67799d],
  castor: [0xb5c7cb, 0x687f8b],
  vigil: [0xafc6e2, 0x617caa],
};
