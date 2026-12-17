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
  'mission/hostiles/bulwark': ['derived/hostiles/bulwark.png', 'd8ab54c83e71ab1d4c526f8b2d3fc140ff06282e4b9a66d8558ad7339cdc2a4e', 2083042],
  'mission/hostiles/cyst': ['derived/hostiles/cyst.png', '677aefe2bc254bc96678ed68969374e875b1dfdf9ff238979d6a551d63852e11', 8041],
  'mission/hostiles/fallen': ['derived/hostiles/fallen.png', '44bb26e1eb8dd96a6f8ea94f3b6202f2eb07a23f5c58f20bf3af5dc106753e5f', 33502],
  'mission/hostiles/husk': ['derived/hostiles/husk.png', 'f97c3887654eb2a5d9e8e790eb2faf8c5ad295ca08487c43a4424a1e4804327e', 983985],
  'mission/hostiles/skitter': ['derived/hostiles/skitter.png', '6274f0a2cf49a181207865630c2dcd383550e2566965684962eef188f03d9b6d', 368327],
  'mission/hostiles/data': ['derived/hostiles/hostiles.json', 'dd9204fe6eb271a09a355d89bf461b39675c3975c4e060c9e8fc67ef71d1b93a', 31992],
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
