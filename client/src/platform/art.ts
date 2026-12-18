// The game's art, film and sound: none of it in git, each file served by the hash of its bytes, so a file once
// fetched is kept for good and a changed one is a new name. Each is named here once, with the file of ChatGPT's builds
// it comes from; `tools/stargrim/art.py` holds the two to each other and the deploy puts each file the art does not
// hold yet into it.

/** Where the art is served, written in by the deploy (`.github/workflows/deploy.yml`); empty serves it from the
 *  page's own `/art`, as `npm run dev` does from the staged builds. */
export const ART_AT = '';

/** Each file the game plays, by its name in the game: the file it comes from under the staged builds, the SHA-256
 *  of its bytes and its size. One line each, as `art.py` reads them. */
// prettier-ignore
export const ART = {
  'opening/film': ['opening/work/flight.webm', '458ab1838eeb3d9dfe19c5ceae10007bcc111292448b63e04dd9e389854cd7e7', 38139650],
  'opening/score': ['opening/work/score.ogg', '0428be4e874464535a06c1cd553d3ee4e2dac1665272dc1004589db2defdd246', 4184274],
  'fonts/barlow': ['opening/fonts/BarlowCondensed-BoldItalic.woff2', '24f3b138ca10b40328cd3d788b61c388f66283eae982cad3acbffc6171ca73d6', 40000],
  'fonts/barlow-licence': ['opening/fonts/OFL-BarlowCondensed.txt', '186d750eb496a4c17a76385f82be6aea2ac1cf2de074a811d63786cf374ea73f', 4377],
  'fonts/dm-mono': ['opening/fonts/DMMono-Regular.woff2', 'c98006161ebf591d13b4b398637282308bb8f59e8c593062cd964c240c8991f8', 20572],
  'fonts/dm-mono-licence': ['opening/fonts/OFL-DMMono.txt', '2bada5ea45c3c63b7f1ea1f88ce9672c9e4f0c42b2c3b7378949084fe55a3066', 4484],
  'mission/field/herbarium': ['mission/Stargrim-The-Hollow-Orbit-v3.3.1/field/herbarium.png', '4929142b59a64269c5554e863241e8460644c3daebfb2b2d52a81ca4735fae5b', 185738],
  'mission/field/convoy': ['mission/Stargrim-The-Hollow-Orbit-v3.3.1/field/convoy.png', 'bb46aa687fff70570dcc1709765aef4e6a17effc48684f5d294a17f280fc4029', 227210],
  'mission/score/title': ['derived/score/title.mp3', 'aca243f4fa041dca5bece3c8ecf1e6e79127c2d2859b133e6585468362c7bba5', 317612],
  'mission/score/survey': ['derived/score/survey.mp3', '860ed141e7436921791962f2ea303f98dd8816b805b29164aae5f8bfaf6deb7c', 317612],
  'mission/score/wreck': ['derived/score/wreck.mp3', '67c68d694cc439a996715539a58165f5536a6a7d8014f71305adf1c98033066b', 317612],
  'mission/score/identity': ['derived/score/identity.mp3', '4c714da6187b4e8b85ead3afcd34b28f9b48f61f3481ae70e2300a6ceec1fe77', 624812],
  'mission/score/signal': ['derived/score/signal.mp3', '0ce3193e4f58ac380080c730f61ea924d35123ee58984cb2164ce1bbb13662a5', 317612],
  'mission/score/hunt': ['derived/score/hunt.mp3', '8a60ed3db003f4844044ea51ab649bf2645287d78697983e00c102f9a94e691c', 624812],
  'mission/score/hunt-2': ['derived/score/hunt-2.mp3', '6a05e85fa5b742d96a2861935353c051ca02a2c912f567e46ac1f934f43d45b6', 390524],
  'mission/score/bulwark': ['derived/score/bulwark.mp3', '7a327de76369c4d9bcad3aa04b68c677cda7023cf49d97bd3c7d022ed0d65042', 624812],
  'mission/score/bulwark-2': ['derived/score/bulwark-2.mp3', '67761ad53d13a9116fd77652f09201a7b13616a116592d8fd6e94318a86af0e0', 390524],
  'mission/score/release': ['derived/score/release.mp3', '847ef75e8a5022075389811626e343ae25c2635b9436fc79ff2f7a7a19598d97', 317612],
  'mission/score/sky': ['derived/score/sky.mp3', 'ae3f03f8efd9c86165790921f9950c68f07223a717606811cef92584013baf31', 317612],
  'mission/score/siege': ['derived/score/siege.mp3', 'b93c835024e8171db90441417ad83e56ae80b0032e90e1f6e7e0c8ed1d85c6a8', 624812],
  'mission/score/siege-2': ['derived/score/siege-2.mp3', 'f278a104a5bd2384dc4ae8b746ec780a1318dfff2810bc2360c1b08cedbe3c12', 390524],
  'mission/score/arrival': ['derived/score/arrival.mp3', '14e6ada894143e3626e63bef964ab73d6ab24fda2ec71324af87d50cee404dfb', 471212],
  'mission/score/aftermath': ['derived/score/aftermath.mp3', 'e269753dc52f7b0214f1a626b79256570394d2d2ad1204b0b9a38f6dc801b562', 471212],
  'mission/score/room-gallery': ['derived/score/room-gallery.mp3', 'a02de342bbc73e22dd219c317470a472fecb354d90a4e7102c502eec9ed0efcc', 238220],
  'mission/score/room-vault': ['derived/score/room-vault.mp3', 'cac7f0f85156cac69df098b7e077af8b93f1d1b6708a58fe4fa1caf7e9083315', 238220],
  'mission/score/room-flats': ['derived/score/room-flats.mp3', '2cc766dd1241bab4b3394b0117dce38ade0a35dadd3786da67639432db2f4da3', 238220],
  'mission/score/room-bridge': ['derived/score/room-bridge.mp3', '7bda124f951b25abb1601802e307a74853aefd3b0bb46ebe669c75afc73c50ed', 180620],
  'mission/score/effects': ['derived/score/effects.bin', 'c51c885d5be1c37fc497a60dd5eff74bb79dfa2d3e83d084e37d306f81e264d4', 4537824],
  'mission/score/effects-index': ['derived/score/effects.json', 'b7f904c473c2b216e3751d2e982b15e3b01fe950a5ef092bec44c60e4e7e6917', 2379],
  'mission/crew/native': ['mission/Stargrim-The-Hollow-Orbit-v3.3.1/crew/native.png', '9996c4426a450715cfd0d1a83d24db0cecb5ad14a4b450a7cf17804f8499e2e9', 80926],
  'mission/crew/skin': ['mission/Stargrim-The-Hollow-Orbit-v3.3.1/crew/skin.json', '2ff36e28beeec71bfb42a091d5e9f1fdd29f311430dd7314947c5dbec5d570cb', 433],
  'fonts/space-grotesk': ['mission/Stargrim-The-Hollow-Orbit-v3.3.1/assets/SpaceGrotesk-Bold.woff2', '15f8c7a32470b60f7568c555a9d3e82e1445e345a1bd28ae539a1b1bd18ce98a', 30772],
  'fonts/space-grotesk-licence': ['mission/Stargrim-The-Hollow-Orbit-v3.3.1/assets/OFL-SpaceGrotesk.txt', '564ce565c371c5e5bbf286006565a7c9aa55a9f56e7ca58d56e05d649dd61a72', 4495],
  'mission/title/poster': ['mission/Stargrim-The-Hollow-Orbit-v3.3.1/assets/title.png', '51dee446eb30eefa901142298ad2599b45ed5117b60c43869c24ef8f170eeefe', 140842],
  'mission/title/film': ['mission/Stargrim-The-Hollow-Orbit-v3.3.1/assets/title.webm', '4cf74e8efc33ed537662a7758847cde2ebf071f67ce57de403d830a13798db7f', 1690869],
  'mission/menus/weapons': ['mission/Stargrim-The-Hollow-Orbit-v3.3.1/export/FirstPerson/large.png', '658e20a916baffddab7bbe421aec63b11155a8cf3b6b2bc196c0f54fdceb5bbb', 22042],
  'mission/keel/deck': ['derived/keel/deck.bin', '1dd269f269c33bcb72b15bec8b8de37ef61a4317fd0f7f9db0a81d66bba2eef8', 2971245],
  'mission/keel/deck-parts': ['derived/keel/deck.json', '72c1642e74298d0afa16afde185750ccbab7d985522212922d0c65fbfd9a01fc', 16399],
  'mission/keel/hull': ['derived/keel/hull.bin', 'a1dea2771f5537b0be218cd640c2cbac27c193d14084dcfcb28e1c0be3afa561', 243995],
  'mission/keel/hull-parts': ['derived/keel/hull.json', 'b012e16fa71c82bae1c594d16ea5e5b203a8bf2f9e0c1235c59d300b175e28dd', 4569],
  'mission/hostiles/bulwark': ['derived/hostiles/bulwark.png', 'd8ab54c83e71ab1d4c526f8b2d3fc140ff06282e4b9a66d8558ad7339cdc2a4e', 2083042],
  'mission/hostiles/cyst': ['derived/hostiles/cyst.png', '677aefe2bc254bc96678ed68969374e875b1dfdf9ff238979d6a551d63852e11', 8041],
  'mission/hostiles/fallen': ['derived/hostiles/fallen.png', '44bb26e1eb8dd96a6f8ea94f3b6202f2eb07a23f5c58f20bf3af5dc106753e5f', 33502],
  'mission/hostiles/husk': ['derived/hostiles/husk.png', 'f97c3887654eb2a5d9e8e790eb2faf8c5ad295ca08487c43a4424a1e4804327e', 983985],
  'mission/hostiles/skitter': ['derived/hostiles/skitter.png', '6274f0a2cf49a181207865630c2dcd383550e2566965684962eef188f03d9b6d', 368327],
  'mission/hostiles/data': ['derived/hostiles/hostiles.json', 'dd9204fe6eb271a09a355d89bf461b39675c3975c4e060c9e8fc67ef71d1b93a', 31992],
  'mission/bulwark/bulwark': ['bulwark/Stargrim-Lattice-Bulwark-v3.3/export/bulwark.png', '3decd3d3a3817177ba8bd571da3058f74bb2ea5e94fc68587407abc3f2302748', 3318891],
  'mission/bulwark/bulwark-open': ['bulwark/Stargrim-Lattice-Bulwark-v3.3/export/bulwark-open.png', '7fe41d7014143be2222cd76b2886a7bc476a362839c9d36fe0660e5ef84a172a', 3279013],
  'mission/bulwark/data': ['derived/bulwark/bulwark.json', 'bcad9e78cd2e2c9b7978063f920d4ebe7194d86491ee7fb002dc1d0f26fee6cb', 169123],
  'mission/arms/armory': ['derived/arms/armory.json', '987a0a2d5cae49758bdc53007af0695bb1d393e24f83f9668d7ce3e0950f56f0', 60585],
  'mission/arms/beacon': ['derived/arms/beacon.png', '5f6640c5d2f2f5a123f247c50477249ae7ac8adc53af36c8244c16556070bca2', 167233],
  'mission/arms/clasp': ['derived/arms/clasp.png', '343e49c0544568609f048c1d9ad878e074001e64eb8ba05370ca15215edab42b', 8302],
  'mission/arms/icons': ['derived/arms/icons.png', 'e726df41da732a42b5e0cf7542c35154247faea112070429fb2bbdcb3ad991a2', 8141],
  'mission/arms/large': ['derived/arms/large.png', '658e20a916baffddab7bbe421aec63b11155a8cf3b6b2bc196c0f54fdceb5bbb', 22042],
  'mission/arms/tone-0': ['derived/arms/tone-0.bin', '07201f1e3db987e3f887373e75fa9c911ed2c4fdc9700987f6d41b7c2da4aab3', 486183],
  'mission/arms/tone-1': ['derived/arms/tone-1.bin', '077ebc8e2dc4567f33adc8f8b02c45426fdc31a4e68e4bde3b1cb6406acc741f', 485709],
  'mission/arms/tone-2': ['derived/arms/tone-2.bin', 'e324037c651412bd9138c6bb5330a2aad3f546f334853232dec5f082074fc70d', 485124],
  'mission/arms/tone-3': ['derived/arms/tone-3.bin', '0e3103024026dd94d27c5599eed637a1688b0200821d8739bb0d3fd6571123a8', 485161],
  'mission/arms/tone-4': ['derived/arms/tone-4.bin', '9739784e43c0e8450a829d09bc934be548581a5e88d8843437b343c3404cb19e', 484747],
  'mission/arms/tone-5': ['derived/arms/tone-5.bin', 'a6e5aecc9a4ec6b828e351a25612a245b2510b6fb81b9abbfb0b7f36a45942e8', 485438],
  'mission/arms/tone-6': ['derived/arms/tone-6.bin', 'f4404f843092ff047c0ebabce16384bb163b25e55a3d2e6d9a6837e8b9b707fb', 493043],
} as const satisfies Readonly<Record<string, readonly [string, string, number]>>;

/** The name of a file of the art. */
export type ArtName = keyof typeof ART;

/** Where the file `name` is fetched from. */
export function artAt(name: ArtName): string {
  const [from, hash] = ART[name];
  return `${ART_AT || '/art'}/${hash}${from.slice(from.lastIndexOf('.'))}`;
}
