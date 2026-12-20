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
  'raum/scene': ['homecoming/scene.bin', '4f0d64a453172df81c5fc6d0f4c9ea583e5807b3989e7284d05d419b1eccb73f', 8597892],
  'raum/sky': ['homecoming/sky.png', '1b3a11f282ba1fba10ba94bb4752f293f4481c69a87f0bac987378bec7bb58b1', 4660229],
  'raum/atlas': ['homecoming/atlas.png', '3dd4e248f86a2355545f9abce9608f506b24f71ae7d9503b4818b48fc0a90171', 355658],
  'raum/actors': ['homecoming/actors.png', 'e41cd6782c3c6a8122c63589db82be885ca49d1ccdb951d785712e2e58d68734', 9574533],
  'raum/materials': ['homecoming/materials.png', 'ca0eb637658908f9233df12cfef179c6ecceec4fe2b0bd1d95339538a4c8a5b3', 565461],
  'raum/arrival': ['homecoming/arrival.ogg', '880d1894184f079ae02175e077503d568480ec22d640cd56ea70c609cbc348e9', 1502504],
  'raum/court': ['homecoming/court.ogg', '9991abe48ef5f9a84a4ddcd2d5a53d5e494f92f87d87257a1a74d002eac05c4a', 2613668],
  'raum/transmit': ['homecoming/transmit.ogg', '286c3cc9eb3e6d9b1f47b4847bf0b913a6068317e60e11a93112148a1d7e889a', 85686],
  'pause/display': ['derived/pause/Stargrim-Display.woff2', '42b48c78e786dabc75d21629ce6473eec2d51fd2fe8776ebc66c631102a9a10b', 4368],
  'pause/signal': ['derived/pause/Stargrim-Signal.woff2', '2803728ae740d1244c48207f168da7ef3edda0d1b3f97aced8b2bcde390674cd', 1836],
  'pause/backdrops': ['derived/pause/backdrops.png', '3f5482a43e951f866a0f150fd73556892ce67762d3ad0275bdfa04cc6515293f', 231933],
  'pause/hangar': ['derived/pause/hangar.png', 'cac239ac529a7636fd3aae998391f79fe3e8bb4f387ed726baa1ae2a2f527eef', 34387],
  'pause/items': ['derived/pause/items.png', '18eb683aea26df2d1c69de4dd90001c409166b79c6e3f69f7f4977b4fc647b16', 7691],
  'pause/logo': ['derived/pause/logo.png', '8e42b5701047122f009f3b355f4dc4881633c2a94205fecbd9aac956138208e5', 18297],
  'pause/symbols': ['derived/pause/symbols.png', 'fd4e11228a5b242720d4907f0fad9ffcfc602218df8f5cae3778b94b4a140a5a', 1042],
  'mission/crew/rig': ['derived/commander/rig.json', '700cfc8a2047fda0c0ef197ae48c5addfb32b2cac6adb0fed36ae273119d2392', 613484],
  'mission/field/fireteams': ['derived/raum/fireteams.png', '8cab3c6db2a5fa4cddd67043564b7896f0e158415395deed2e499aa0b1920240', 657458],
  'mission/traversal/boost-wind': ['motion/Shared/Traversal/Assets/FirstSheets/Boost-Wind.png', 'ad40035713bb6483a4167bd4823cef2acc4cd837f2e4eacf35ac872899147797', 6729],
  'opening/film': ['opening/work/flight.webm', '458ab1838eeb3d9dfe19c5ceae10007bcc111292448b63e04dd9e389854cd7e7', 38139650],
  'opening/score': ['opening/work/score.ogg', '0428be4e874464535a06c1cd553d3ee4e2dac1665272dc1004589db2defdd246', 4184274],
  'audio-v3/index': ['derived/score/index.json', '396e734b9961801c5af1c48a34eb122593708fd983ce17bf68880c8ba97726b8', 51638],
  'audio-v3/effects': ['derived/score/effects.bin', '31931caa4a0e219dc7ab1380f909e326fcd4d4b55dbd2b6e83103bb688e6dc81', 2097030],
  'audio-v3/battle': ['audio-v3/Runtime/Audio/battle.wav', '7ee2085a432fb9ff838054af0cb2fb2265e179754b2e638572349c3a57d6747d', 3686444],
  'audio-v3/cave': ['audio-v3/Runtime/Audio/cave.wav', '1910936530319b4e3df4e9e68b7195cc02d7fc336a06c96d70d5fbe18c4560bd', 669440],
  'audio-v3/drill': ['audio-v3/Runtime/Audio/drill.wav', 'ecf7e6037e16f9d2d59b57cf13f8d4b88cf4178ac8271c9c8c7e6fb8bfaf6105', 96974],
  'audio-v3/engine': ['audio-v3/Runtime/Audio/engine.wav', '5c23e2020d420cbc8f271b811b6f3e9673213ef6563e55e77a99d3ec6267df05', 195722],
  'audio-v3/hum': ['audio-v3/Runtime/Audio/hum.wav', 'a618674cd815a72d2bc8acf340ecc6909317b81021463ec66079f9c431cb63aa', 263432],
  'audio-v3/road': ['audio-v3/Runtime/Audio/road.wav', '2befa09abebaac511c783af78a0a42a8e20ca7de723dabc051f7ce00f8386915', 214118],
  'audio-v3/rumble': ['audio-v3/Runtime/Audio/rumble.wav', 'df4e16f472041efa4a4ff0a0687a187ed285a92c97b454e884b623b75a9c5373', 93504],
  'audio-v3/score': ['audio-v3/Runtime/Audio/score.wav', '61adb2601db69be929ad0a16552390166915d216ae1368cc19e5954576e34892', 1843244],
  'audio-v3/tension': ['audio-v3/Runtime/Audio/tension.wav', 'e6a21f059a9ee0f8b9536f5072de1cb9ff65a31568d6006226ae66838b59c88a', 1843244],
  'audio-v3/thruster': ['audio-v3/Runtime/Audio/thruster.wav', '72862713619f32fdba306d40ad4227ce493c710478b06839e7d85036cc9b20b2', 259844],
  'audio-v3/wind': ['audio-v3/Runtime/Audio/wind.wav', '15879dc803499a64ec381383ba6083228c4f782e6e21f323a6a6d68689c79771', 305840],
  'fonts/barlow': ['opening/fonts/BarlowCondensed-BoldItalic.woff2', '24f3b138ca10b40328cd3d788b61c388f66283eae982cad3acbffc6171ca73d6', 40000],
  'fonts/barlow-licence': ['opening/fonts/OFL-BarlowCondensed.txt', '186d750eb496a4c17a76385f82be6aea2ac1cf2de074a811d63786cf374ea73f', 4377],
  'fonts/dm-mono': ['opening/fonts/DMMono-Regular.woff2', 'c98006161ebf591d13b4b398637282308bb8f59e8c593062cd964c240c8991f8', 20572],
  'fonts/dm-mono-licence': ['opening/fonts/OFL-DMMono.txt', '2bada5ea45c3c63b7f1ea1f88ce9672c9e4f0c42b2c3b7378949084fe55a3066', 4484],
  'mission/field/herbarium': ['mission/Stargrim-The-Hollow-Orbit-v3.3.1/field/herbarium.png', '4929142b59a64269c5554e863241e8460644c3daebfb2b2d52a81ca4735fae5b', 185738],
  'mission/field/convoy': ['mission/Stargrim-The-Hollow-Orbit-v3.3.1/field/convoy.png', 'bb46aa687fff70570dcc1709765aef4e6a17effc48684f5d294a17f280fc4029', 227210],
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
  'mission/blood/spray': ['derived/blood/blood-spray.png', '83aba07abc088d91f0524fb41172f028c19f14f7b388c15044c82103fe5c750e', 101572],
  'mission/blood/spatter': ['derived/blood/blood-spatter.png', 'e686a27d2dabf246ebc7b85d4d2a514f52bf62cd853903a7839c27083bc6097f', 5491],
  'mission/blood/drip': ['derived/blood/blood-drip.png', '0ab499e7ed33e1d4f10723dabd398d51c53cf7d0090deea97983931878c9ed33', 3692],
  'mission/blood/pool': ['derived/blood/blood-pool.png', 'bfcf4b7b90e15347a696a0b8db3cc6b1a301867a866772ccd65dbc4393cfbb6a', 24330],
  'mission/blood/mark': ['derived/blood/blood-mark.png', 'bc6d31ed0505153b80c4af712ac484d09324acf9a396953a53a7aba55d86f1f8', 567],
  'mission/blood/scatter': ['derived/blood/blood-scatter.png', 'c4c041ea146129d8d954229561147ab53bbc0259c3e07c0dea5091bfd6b7a3c7', 3427],
  'mission/blood/footprint': ['derived/blood/blood-footprint.png', 'ba5754666b938712be00bc9428e5ea116feedf4b98572808001371d665bd182b', 775],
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
  'studio/hull.ductLeft': ['studio/hull.ductLeft.flac', '03a3b6da7057fe684221cdac6d02734ae2bd2b3e05314006c1ad632357810b57', 90462],
  'studio/hull.ductRight': ['studio/hull.ductRight.flac', '8b1807956c8eb3761def003f929028cb2e07f8722d696f32cd4d9b638e59ad1f', 89300],
  'studio/hull.ventWest': ['studio/hull.ventWest.flac', 'f01b07a2d50606922f38f52fadeb185aa500c338f6ab2a68afe76e823ef21046', 54739],
  'studio/hull.ventEast': ['studio/hull.ventEast.flac', '0d9305efdc4c2bad5490ed2de7602082c3718a3d466c76bfcfa4dc8b597bc4a8', 56260],
  'studio/hull.doorHit1': ['studio/hull.doorHit1.flac', 'aa58362d847af5e2b3f7eaf2447f594449cc6868ff9cc1882a9ecdf3e3c54995', 27655],
  'studio/hull.doorHit2': ['studio/hull.doorHit2.flac', '64503e0b72dce51c211de179182e731315a2cd865c3c56c2907c6e40bd97270e', 22312],
  'studio/hull.doorHit3': ['studio/hull.doorHit3.flac', 'b07b5c48e376e4ab81e280a7cf94facd8611b49c310f1ab03e06dc1126c8e33d', 47922],
  'studio/hull.doorHit4': ['studio/hull.doorHit4.flac', 'cd53f0f4bee58fe549f00c4968bfaab2552321f3642d919f5f312e7813831983', 30275],
  'studio/hull.doorHit5': ['studio/hull.doorHit5.flac', 'b8a45e6cbf17579d996b87259e22f399031430694cbb045b8ff59ad6d47fa20a', 34872],
  'studio/hull.doorBreak': ['studio/hull.doorBreak.flac', '4e60995b0dd6cc456511939d26dced3975f49518ff551df57977d3a0099fb103', 61366],
  'studio/hull.doorRush': ['studio/hull.doorRush.flac', '878ff6440d09a70be6a4bbb9ace669149d5b8e7840f360750ba339f8a4a7afb5', 88222],
  'studio/hull.hullFlex': ['studio/hull.hullFlex.flac', '6a4e2d9e84bc26a8bd747e29afe66322848b89a45e857aa744ba910259af6c50', 102700],
  'studio/hull.blindTap': ['studio/hull.blindTap.flac', 'd3ba94e522f4985c65e3e83b51148f3564ff1d516ac3f360e2543a38f06fb888', 47388],
  'studio/hull.looseGlass': ['studio/hull.looseGlass.flac', '0c6f30c5ca1214963a84c4d15e2711e172f9b6d1cc8ebca68fd16993c6e6afe1', 66847],
  'studio/hull.hatchDrag': ['studio/hull.hatchDrag.flac', '940556c4a71116c5a3ef5ab9209f9d272e50329afd9e004cec5bdc70670cbe37', 100257],
  'studio/hull.wireSnap': ['studio/hull.wireSnap.flac', '009fe0df6332c29588ee294f6162a365870a803abb179301641b573832ae391f', 50224],
  'studio/hull.nestRustle': ['studio/hull.nestRustle.flac', '1aed31a4621109882aac442c0246b93ae79c4c8bead6ea2664e2f75999648d88', 94175],
  'studio/index': ['studio/index.json', '0b4bbaa9f23d2cba0374b0d9a4fe4693838fce99429935838f09307f9c119eb6', 61000],
} as const satisfies Readonly<Record<string, readonly [string, string, number]>>;

/** The name of a file of the art. */
export type ArtName = keyof typeof ART;

/** Where the file `name` is fetched from. */
export function artAt(name: ArtName): string {
  const [from, hash] = ART[name];
  return `${ART_AT || '/art'}/${hash}${from.slice(from.lastIndexOf('.'))}`;
}
