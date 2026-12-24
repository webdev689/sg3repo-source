// Every place the galaxy map has to land on each planet with ground, by the map's own names
// (`tools/stargrim/conquest-regions.tsv`). A room holds a mission to one of them, whatever a page asks for.
const places: Readonly<Record<string, string>> = {
  briar: 'weir-gate waterwheel walled-garden tangled-bank green-tide',
  tern: 'cold-harbor chain-ridge south-cut long-sound foxtail',
  rusk: 'gunmetal-rise last-bore cinder-cone brass-gate black-acre battery-hill',
  mire: 'reed-line driftwood sand-gate brackish-cut nine-islands',
  bastion: 'rampart redoubt gate-eleven salient crown-battery powder-store',
  suture: 'split-arch needle-bridge clear-vein cut-glass quarry-neck',
  kestrel: 'high-kite gale-post dry-lightning cloud-mill tempest-bay',
  juniper: 'sower-fen white-birch north-silo root-cellar bankside loom-valley',
  nacre: 'breakwater lantern-shoal gannet-sound east-pier salt-orchard',
  thorn: 'needle-field spiral-yard hollow-mouth glass-quarry shard-pass split-mirror',
  parch: 'salt-ladder bronze-dune well-seven clay-basin silk-road rust-lantern picket-line',
  sylva: 'barley-yard clover-gate tin-river chaff-beds',
  cress: 'floodplain moss-key long-jetty reed-hook half-moon',
  flint: 'blue-scar wind-shelf south-pack the-narrows frost-needle stillwater',
  anvil: 'strike-basin firing-step slag-pit tongs-reach',
  brindle: 'canvas-road west-muster coil-tower furnace-flats dust-crown',
  vitria: 'lens-gate crystal-fan black-lens polished-cut prism-ford pale-shards',
  marl: 'amber-ward bitter-pond low-orchard sickbed',
  castor: 'rotor-beach low-gale signal-hill blue-static wind-brace copper-fork',
  calyx: 'plankton-bay north-wake lost-harbor battle-reef buoy-garden',
  orra: 'dusk-shelf watchglass back-channel pack-line headwall',
  spar: 'steam-bell chain-fall brimstone iron-walk',
  cairn: 'stone-choir hush-pass white-field north-cairn old-grave',
  vigil: 'night-post the-mast drum-hill march-camp old-receiver hail-basin',
  eidolon: 'resonant-hall choir-loft faint-echo rose-window',
  ember: 'lantern-row ash-house soot-mill foreman-yard old-ladle stack-seven',
  moth: 'dead-band dish-array dune-wall last-echo east-horn sunken-relay',
  chime: 'bell-flats tuning-fork facet-ridge still-glass crystal-arch henge-line',
  lark: 'lichen-walk the-cistern wild-mint fern-hill spore-bed overgrowth bower-dam',
  fallow: 'crosswind prop-stand chalk-road old-runway',
  farwatch: 'outer-light broken-compass night-shelf starboard-ice dark-sound',
};

/** Whether the map has the place `at` (`cairn/stone-choir`), and it has ground. */
export function isPlace(at: string): boolean {
  const [planet = '', site = '', ...more] = at.split('/');
  return !more.length && Object.hasOwn(places, planet) && places[planet]!.split(' ').includes(site);
}
