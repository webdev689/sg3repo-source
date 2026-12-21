---
type: index
---
# Hand-off

Where the work stands. One screen at most. It names no open pull request, so a merge never leaves it wrong: a
session's start reads them from GitHub, and each one's detail stays in it.

## Next

- Follow [[Stargrim Release Law]]. Reconcile the private ledger and push log with current GitHub heads and main.
  Carry open asset or integration gaps forward, including work that exists only in a review package.
- Apply [[Stargrim Reuse Law]] to each change. Verify the approved source and test its live connection.
- Apply [[Stargrim UI Consistency Law]] to every UI change. Use Starfarer UI 05 R5 for menus and inspection.
- **The intro is contained** ([[The Intro Stays Contained, and Its Systems Carry Over]]): no shared file of the
  rules or the page asks for the intro's steps; each system reads the mission's stage (`stage.rs`, and
  `platform/missionStage.ts` on the page), `checks/intro.rs` refuses any new tie, and a test mission
  (`crates/mission/tests/carries_over.rs`) runs the gun, enemies, loot, frags and orbital support without the intro.
  Each mission numbers its own drops, and the save's pickups remember their mission.
- Starfarer reads all four trait slots stored by v18 (handling, field skill, habit and conditioning).
  [[Game Design]] specifies three traits. Keep the live record intact until the owner resolves the difference.
  The ID separates injury history, fitted bionics, active effects and training. Debrief settles new injuries
  and service points. Both experience bars show progress within the current service rank.
- **The pause pack** ([[An Item Says What It Does Anywhere, and the Wallet Is the Commander's]]): items say what they
  do in any mission, and the wallet is on the Commander tab alone. Other item texts still name the Hollow Orbit's
  places (the empty weapon slot's supply rack, the Gatling's vault).
- **The armory and the Honorblade are in** ([[The Armory and the Honorblade]]): fitting a primary from twenty foundry
  weapons, and the blade's attacks on one key, B, which picks the quick cut, the chain of strikes ending on the heavy,
  the lunge or the plunge ([[One Key for Every Melee Attack]]), all decided by the room. Every gun moves with the old
  walk and sprint ([[Every Gun Keeps the Old Walk and Sprint Movement]]), and blade attacks are drawn choppier
  ([[Melee Attacks Look Choppier]]). In third person the hilt follows the hip and the player keeps their outfit
  through weapon pickup and melee. In rear views the soldier's back hides the far side of the swing and the free
  hand follows the guard. Not yet tried with two players or on a real device.
- **Enemies** ([[Riflemen Hold Their Distance Instead of Overwhelming the Player]]): riflemen keep their firing
  distance from where they saw the player and no longer march onto it, and a pack pressing the player stands instead
  of bouncing in and out, which had turned their sprites about every tick. Escape reaches the game in full screen,
  where the browser kept it, so it opens and closes pause there too.
- **ChatGPT's [[Adaptive Navigation]] is in**: the wreck, relay yard and Keel surfaces are built from collision
  geometry, gallery detours and blocked rally routes use shared searches, and climbs and mantles check the actual
  landing. Foes keep their route when the pilot stands against cover and while a far wave's tiles load. It costs up
  to 2.8 MiB a run and 2.5 times a wide wave's tick (measured offline), and the mission's WebAssembly budget rose
  to 500 KB. Not yet tried on a real device or with a full room. [[The Navmesh Port Is Taken Out]] still applies.
- **ChatGPT's interface UI 01 to 09 is in**: the field HUD (portrait, vitals, compass, weapon, buffs, Utility and
  Throw, pickups), the wrist's map and tasks, Orbitals on a held Q or the pad's Up, and pause's Starfarer, Commander,
  Social and Settings tabs, with the mission's loot and haul. The room must still supply the controlled Starfarer,
  rolled weapons and live perks, so the buffs show none in play; Union, feats and Commander XP are deferred. The
  mission's WebAssembly is built for size to stay in its budget, which makes a campaign run about 12% slower
  (measured offline). Checked on four screens headless; not yet on a real phone.
- **ChatGPT's Iron Vow bridge, galaxy map and Sol Court HUD are in** ([[The Hollow Orbit's Parts]],
  [[Sol Court Market Walk]]): the Iron Vow has its round bridge, with four transmat pads under the windows. Standing
  at the front of the glass table and facing it, a tap, E, M or the pad's A opens the Galactic Conquest chart, and the
  camera moves into it and back. Sol Court uses the combat HUD's compass and controls, with Tab to choose a
  destination. Pause shows Settings alone in the intro, adds Commander and Social in the city and on the vessel, and
  shows Starfarer only on a deployment. The Orbitals menu draws the Gatling from its inventory art. The chart's
  faction control, Lattice activity, travel and deployment still need the room. The deploy bakes the bridge and chart
  from the Keel Yard and Conquest v3 packs ([[Checking the Stargrim Builds]]), rebuilt byte for byte offline. Checked
  on four screens headless; the bridge and chart not walked here, nor on a real device. Outside a deployment the
  medkit slot and buff tiles still show but open nothing, and a key held while the chart closes is heard only once
  pressed again.

- **The workflow from now on**: the owner builds in ChatGPT and sends its pull requests over, and Claude integrates each
  ([[ChatGPT Builds, and Claude Integrates Its Pull Requests]], [[Integrating a ChatGPT Pull Request]]), settling where
  ChatGPT's work disagrees with itself ([[Claude Settles Where ChatGPT's Work Disagrees With Itself]]).
- **Stargrim has turned.** It is now a competitive PvE shared experience, similar to Helldivers
  ([[Stargrim Turns Into a Competitive PvE Shared Experience, Similar to Helldivers]]), designed in the owner's
  [[Game Design]], which arrives a revision at a time and replaces the copy in `00-Game` whole, its author appendix
  of story spoilers included ([[The Game Design's Spoilers Go in the Repository]]).
- **The codebase is cleaned for the turn** ([[Space Combat Goes, and the Codebase Is Cleaned Up for the Turn]]): the
  forge, the testground, the testspace, flight, the dress passed on, and the placeholder walker and combat are gone.
- **Every screen, from the start**: the game and its UI are built for every screen size and for mobile as each part
  comes ([[Every Screen Size and Mobile From the Start]]), in landscape only ([[The Game Plays in Landscape Only]]):
  the mission fills each screen held sideways, its HUD and touch controls by the screen's edges
  ([[The Mission Fills Every Screen]]).
- **ChatGPT's first handoff is in** ([[Checking the Stargrim Builds]]): 25 packages, verified, staged and played outside
  git, about 1.3 GiB of art, film and sound. The art is served from Stargrim's own R2 bucket, filled by the deploy
  ([[The Art]]); the opening film and its title play before the game ([[The Opening]]); and the game plays The Hollow
  Orbit from the title to the orbit, online through the room, which steps each player's run
  ([[The Hollow Orbit's Parts]], [[The Room]], [[Prediction]]), with the Lattice Bulwark's brood in its boss fight. The
  mission already carries what it plays of the later packages, matching the newest. Their other kits (the Panther and
  its driving, Conquest, the vessel's stations, the civilians, soldiers seen walking and firing, the deaths) come as
  ChatGPT builds each in Stargrim's client ([[Playable ChatGPT Builds Target SG3 Directly]]). The expanded introduction
  follows [[First Contact]] through the four passages to the orbital lesson, Bulwark and Homecoming, where the player
  walks Raum's Sol Court and its four faction districts, and can board the Iron Vow from there
  ([[The Hollow Orbit's Parts]]). There the player can pledge to a faction, recruit its Starfarers and buy at
  its markets, and inspect a recruit, weapon or supply first ([[Sol Court Market Walk]]).
  The game is back on its original theme, the owner's v3 takes and the opening's own score; the owner and Claude
  make the audio pass with Freesound, the owner picking
  ([[We Make Stargrim's Sound Ourselves, Back on the Original Theme]]) on a page Claude makes from the `freesound`
  workflow's candidates ([[Picking Sounds on Freesound]]). The game plays 14 of the owner's 16 new picks: the insect
  and the rock replace takes the game has never played (a Skitterling's steps, rock and concrete hits), as are 9 more
  sounds on the list, while the relay fight now plays the Panthers' engine, road, skid and drill; the bridge's hum is
  cut afresh, so it loops without a click. The owner asked for the door's rush, the
  hatch's drag and the nest's rustle to be polished further. Every effect is now levelled by No Shores' rule, a
  footstep under the rest, and the mix held under its ceilings
  ([[Every Sound Is Levelled by One Rule and Held Under One Ceiling, as No Shores']]): the owner found the footsteps
  far too loud, louder than every gun (measured offline). Heard in play, the owner found the reloads too quiet, the
  footsteps still too loud and the opening's sound uneven: a step now plays at half No Shores' share, a reload at twice
  a shot's, the opening's score as loud as the game's music, and the crossing's first sounds download as the page
  opens. Not yet heard in play. ChatGPT's First Lights brings back the original music for the flight to Raum, and
  gives twelve mission cues their own ([[The Hollow Orbit's Parts]]). A sound change is now measured, and heard by the
  owner before and after, before it ships ([[A Sound Change Is Heard Before It Ships, and Its Loudness Is Measured]]):
  the game's own sound code plays the opening, the title, a walk, a fight, each place and each effect offline, and
  CI fails when they change unmeasured ([[Changing a Sound]]). Of ChatGPT's #111 the owner took two of ten moments:
  the flight over Raum, with the camera's ships and battle heard passing, and a quieter hard landing
  ([[The Flight Over Raum and a Landing Take ChatGPT's Change, the Rest Stays]]). Not yet heard in play.
  Venn says the player's callsign, and the dialogue carries ChatGPT's static and cries until the pass reaches them.
  Use the verified external kit in [[Checking the Stargrim Builds]].
  The portable recruit desk still needs hosted squad persistence, and the room needs its own pledge, recruitment and
  purchase answers: online, a player can only inspect. Sol Court's prices are provisional. Other open choices are in
  [[The Stargrim Builds' Proposals]].
- **Hale's rescue and the relay battle** are ChatGPT's ([[The Hollow Orbit's Parts]]): the player carries Hale and
  holds Use to revive him, in first or third person, then fights Dorset riflemen, three Panthers and Fletcher's strike.
  The room runs the rescue; field co-op needs the room to pair helpers with casualties, and until then
  `rules::recovery` lets one helper hold two recoveries. Played headless only to the rescue's start, and not on touch.
  Hale's first rescue sound is built on the page's thread, about 67 ms.
- **Not yet tried**: two players in one room, boarding the Iron Vow with others online, a real device's GPU, the boss,
  the meeting and the orbit side by side with ChatGPT's build. A tab other than the one signing in keeps the guest's
  token until it reloads.
- **Pixel jitter** ([[GPU Drawing]]): far pictures read their smaller copies; the world, the Keel's picture, the
  crossing, the opening film and the menus' portraits are scaled to the screen with even pixels; Sol Court's grain,
  the world's floor grain and Raum's grit average from far away, and the pads' rings stay a pixel wide; the world's
  depth is reversed in floats, as Sol Court's is; and the world's and Sol Court's edges take four samples a pixel.
  Left as they are: the Keel's own reads, not yet measured in play; a sprite's cut-out outline; the crossing's
  passage, which reads one of its four depth samples; and Sol Court's sun shadow, which covers about two thirds of
  Slip Exchange and The Terraces (unchecked in play). Measured only with a software GPU.
- **Performance** ([[Performance]]): the game, the page and a room played alone each run on a thread of their own; the
  2D layer is a canvas the browser stacks, so a frame copies nothing the size of the screen; read backs never wait on
  the GPU; and `?perf` times every GPU pass. Measured only with a software GPU. A touch screen's battery saver draws at
  most 30 frames a second ([[Touch Screens Get a Battery Saver]]).
- **The game is live** ([[Everything Merges and Deploys]]): each push to main deploys the accounts, the rooms, the art,
  the game at `stargrim.com/play/`, which plays online in them, and ChatGPT's website at the root, which says what the
  game is and where it stands ([[Deploying]], [[The Website]]); stargrim.pages.dev and www send to the domain
  ([[Stargrim's Website Is at stargrim.com, and the Game Is Played There]]). Cloudflare Web Analytics counts visits to
  its pages, and the privacy text says so ([[Stargrim Counts Its Visits With Cloudflare Web Analytics]]). The accounts
  on the Workers Free plan serve guests and made a password account live, though a password's hashing takes 13 to 14
  ms of processor time in Node, over the plan's 10 ms (unmeasured on Cloudflare), and at the ceiling of 500 new guests
  an hour their rows written may pass the plan's 100,000 a day (estimated, unchecked) ([[Accounts]]); what one very
  large message costs a room is not yet measured live ([[The Server]]).
- **The Discord bot is live** in Stargrim's look, at `bot.stargrim.com`, in the owner's server, its panel at
  `stargrim.com/panel/` ([[The Discord Bot]]). Its Discord keys are in the repository's secrets, and each deploy writes
  its 23 slash commands. Its game modules wait on [[Sign In With Discord]].
- **ChatGPT's launcher** is at `stargrim.com/launcher/` ([[The Launcher]]). Its update notes fill themselves at each
  deploy from the patch notes Claude writes in each pull request, and the Discord bot posts them
  ([[Claude Fills In the Update Notes From the Patch Notes, as No Shores Writes Them]]). The bot's patch notes module is
  off in the owner's server until the layout is built again from the panel, or the module is turned on there.
- **The desktop app** for Windows, the Mac and Linux opens on the launcher and plays the game `stargrim.com` serves,
  updating itself; the deploy releases it when its code changes, and the website links its downloads
  ([[The Desktop App]]). Its installers are unsigned until the repository has the signing secrets, so Windows and the
  Mac warn before the first start. Tried only packed for Linux on SwiftShader, and its Settings part in Chromium.
- **The four audits of 19 to 21 December are fixed in main**, and the sky's theme starts over after each
  skirmish again ([[The Sky's Music Starts Over After Each Skirmish, as Before]]); firing shakes the view a little
  less, the Gatling least
  ([[Firing Shakes the View a Little Less, the Gatling Least]]), not yet felt in play. The owner's to decide: whether
  the end cards' smallest text, about 8 px on a phone held sideways, gets the pause screen's floor of 11 px. Left as
  they are: the falls' sounds fetched again after each death outside, the blood's cache of 96 pictures (unmeasured past
  it), old desktop releases kept in the bucket, and pause objectives the transmat's guide always replaces. Left
  unchecked: whether the throw drill's other effects (`effects.ts`, `spatter.ts`, `trauma.ts`, `director.ts`) show at
  the wreck's height, as its frag did. The protocol's version now moves with any edit to the mission's Rust, so open
  tabs reload after each such deploy ([[Messages]]), and a deploy puts the page live before the rooms ([[Deploying]]).
  The owner's step: check that Public Bot is off on the bot's page in the Discord Developer Portal; while it is on,
  anyone can add the bot to a server and upload to it.
  Kept from the fourth audit, as ChatGPT's work stays whole until the owner says otherwise: its unused pieces
  (Starfarer's relay form, the weapon inspection, two pause fonts, the crew's old atlas, the seals sheet, test-only
  pause text). Also kept: the art rows a Freesound pick replaces, so a dropped pick falls back; the desktop build's 11
  moderate advisories in glob and minimatch, which only its packaging reads; and the bot counting sign-in starts in
  each isolate, not across them.
- The plain text and dialogue checks come with the words editor, a pick of its own ([[The Repo Checks]]).
