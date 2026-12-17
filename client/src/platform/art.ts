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
  'fonts/space-grotesk': ['mission/Stargrim-The-Hollow-Orbit-v3.3.1/assets/SpaceGrotesk-Bold.woff2', '15f8c7a32470b60f7568c555a9d3e82e1445e345a1bd28ae539a1b1bd18ce98a', 30772],
  'fonts/space-grotesk-licence': ['mission/Stargrim-The-Hollow-Orbit-v3.3.1/assets/OFL-SpaceGrotesk.txt', '564ce565c371c5e5bbf286006565a7c9aa55a9f56e7ca58d56e05d649dd61a72', 4495],
  'mission/menus/weapons': ['mission/Stargrim-The-Hollow-Orbit-v3.3.1/export/FirstPerson/large.png', '658e20a916baffddab7bbe421aec63b11155a8cf3b6b2bc196c0f54fdceb5bbb', 22042],
} as const satisfies Readonly<Record<string, readonly [string, string, number]>>;

/** The name of a file of the art. */
export type ArtName = keyof typeof ART;

/** Where the file `name` is fetched from. */
export function artAt(name: ArtName): string {
  const [from, hash] = ART[name];
  return `${ART_AT || '/art'}/${hash}${from.slice(from.lastIndexOf('.'))}`;
}
