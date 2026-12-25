// What the galaxy map says of each planet it has a page for: the land a squad comes down on and its weather, as the
// planet's own regions are made (`mission/operations/landings.ts`). Raum's page has the city's words in their place.
const gas = 'A gas giant with no ground. Nobody can land here.';

export const planetWords: Readonly<Record<string, string>> = {
  // Keel
  tern: 'Roads through steep, snowy mountain passes. Whiteouts cut how far you can see.',
  juniper: 'Old forest with farms along its roads. Rain turns the ground to mud.',
  aurum: gas,
  // Vesper
  rusk: 'Black rock split by rivers of lava. Ash falls from the sky.',
  nacre: 'A wooded coast and islands. Rain blows in from the sea.',
  thorn: 'Walled cities, empty but still lit. Expect close fighting in the streets.',
  kestrel: 'Mountain passes in a lightning storm, with strong wind and rain.',
  // Morrow
  parch: 'Red canyons and mountain passes. Dust storms cut how far you can see.',
  sylva: 'Thick forest between steep green mountains. It rains often.',
  cress: 'A green coast with woods, islands and cliffs. Storms bring heavy rain.',
  flint: 'Frozen cliffs and canyons. Whiteouts hide enemies until they are close.',
  // Calder
  anvil: 'Craters and canyons with lava running through them. Ash falls from the sky.',
  brindle: 'Dry craters and canyons. Dust storms blow across them.',
  ferro: gas,
  vitria: 'Violet canyons and empty walled cities. Crystal shards blow on the wind.',
  // Lacuna
  suture: 'Some regions are empty walled cities. The rest are craters and canyons.',
  marl: 'Brown canyons with trees along the floor. Rain cuts how far you can see.',
  castor: 'Deep, dark canyons in a lightning storm.',
  calyx: 'High cliffs above a dark red sea. Rain blows in from the water.',
  // Rook
  bastion: 'Wide craters with high rims. Dust storms cover the floor.',
  orra: 'Icy cliffs, canyons and mountain passes. Whiteouts cross all of them.',
  spar: 'Dark red rock and running lava. Falling ash cuts how far you can see.',
  oxbow: gas,
  // Orison
  cairn: 'Snowy valleys with boulders and a few bare trees. Whiteouts blow through.',
  vigil: 'Dark blue cliffs above the sea. Strong wind brings rain and lightning.',
  eidolon: 'Half its regions are empty walled cities. The rest are craters and canyons.',
  briar: 'Forest broken up by canyons. Expect rain and mud.',
  // Sable
  ember: 'Gray ash over dark rock, with lava running through it.',
  mire: 'Grassy hills that end in sea cliffs. Rain cuts how far you can see.',
  moth: 'Pale canyons and narrow mountain passes. Dust storms blow through them.',
  umbra: gas,
  // Meridian
  chime: 'Craters, canyons and empty walled cities under a purple sky.',
  lark: 'Deep green forest, old farms and wooded canyons. It rains often.',
  fallow: 'Golden desert with wide craters. Dust storms roll across it.',
  farwatch: 'Cliffs above a freezing sea. Whiteouts hide the road ahead.',
};
