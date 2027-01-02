---
type: procedure
code:
  - tools/stargrim/intake.py
  - tools/stargrim/packs.tsv
  - tools/stargrim/delivery.tsv
  - tools/stargrim/test_intake.py
  - tools/stargrim/studio_kit.py
  - tools/stargrim/test_studio_kit.py
  - tools/stargrim/test_derive_score.py
  - client/src/page/score.test.ts
  - tools/stargrim/check_mission.py
  - tools/stargrim/check_rigs.py
  - tools/stargrim/check_enemies.py
  - tools/stargrim/verify-world.py
  - site/launcher/
  - tools/stargrim/launcher.py
  - tools/stargrim/test_launcher.py
  - tools/stargrim/test_composed.py
  - tools/stargrim/derive_sfx.py
  - tools/stargrim/test_derive_sfx.py
---
# Checking the Stargrim Builds

Follow [[Integrating a ChatGPT Pull Request]]. Run from the root of the integration checkout.
The [original downloads](https://github.com/webdev689/sg3repo-source/releases/tag/sg3-handoff-1)
hold the original packages. Keep both the cache and the extracted builds outside Git
([[Generated Files Stay Out of Git]]). The live game loads what it plays from Stargrim's own R2 bucket
([[ChatGPT Builds, and Claude Integrates Its Pull Requests]]).

## Building a playable feature

[[Playable ChatGPT Builds Target SG3 Directly]]. Start in the current client. Follow [[The Game Thread]] and
[[GPU Drawing]]. The same TypeScript modules, WGSL and asset data should serve review and integration.
A local fixture can supply room inputs for a preview. Keep gameplay decisions with [[The Rules]] and [[The Room]].

1. Identify the asset inputs, their scale and their clock. Carry appearance and timing over intact.
2. Exercise the feature with the existing game worker, input bridge and renderer. Report any fixture-only state.
3. Test the changed code and shaders as in [[Running the Checks]].
4. Check every screen layout in [[Integrating a ChatGPT Pull Request]]. Say which paths ran offline,
   in a browser or against a live room. Include the data the room must supply and how to repeat the checks.

## Play the expanded introduction

The game entry is `client/src/page/main.ts`. It starts the game worker.
Read the protocol in `generated/messages/ts/version.ts`
after generation and the campaign fingerprint in `crates/mission/agreed.txt`. The schema includes the
Dorset joint table. The native and WebAssembly flights must agree on the entire campaign and vault practice.
Use a fresh local practice profile for the full introduction. Existing save and audio keys stay the same.

The `mission` pack supplies The Hollow Orbit's first album ([[The Game's Music Goes Back to the First Album]]).
Use `opening-pixel` for the film and its score, and `opening` for the fonts.
The `firstlights` pack supplies the descent into Raum and Sol Court before their market's crowd.
The rooms and effects are the owner's Freesound picks, and the owner's v3 mix where a sound
has none ([[We Make Stargrim's Sound Ourselves, Back on the Original Theme]]). `score-r5` holds the music of the
finale and the vessel and the planets' ground, `ordnance-film` the clips of the ordnance, and `mastiff` the walker's
sounds. `sfx-01` holds the 203 takes of SFX 01, which play before all of these ([[The Score and the Sounds]]):
`derive_sfx.py` checks each against the pack's manifest and joins them into the one file the page loads.
The `armory` pack, the owner's `Stargrim-Armory-v13-Handguns-R5.html` (22110389 bytes, SHA-256
`943129b7a3b323c56a69db4277765234a575e5cb921bebf1d8ef54195ebf617f`), supplies [[The Armory and the Honorblade]].
The `long-gun-hands` pack holds the human arms of the release's own long guns, which nothing draws now that every gun is
drawn in code.
The `audio-v15` download supplies the art, the rigs and the wreck's hull contacts, two of which play, as the others have
a Freesound pick ([[Rebuilding the Audio]]). The pinned archive is 431704070 bytes. Its SHA-256 is
`3d6295e1340771d3e5a7e7e8a2a26d7230b9add5d2c4563d180fb3c3f848a079`.
The `brand` download supplies the original Pause v2 glyph and seal sheets from `UI/Pause/Atlas`.
The framed UI 08 panoramas are rendered from `tools/stargrim/pause.cjs.in` with Node.
The importer checks the archives and every selected file before publishing the new directory. The stage
must be outside the checkout. Never replace an existing stage in place.

```sh
npm ci
cargo xtask schema
cargo xtask wasm
python3 -B tools/stargrim/intake.py ../sg3-packs --fetch --only audio-v15 \
  brand audio-v3 mission armory coded-guns master aftermath motion vehicle husk skitterling field-utilities keel conquest \
  opening opening-pixel mastiff score-r5 ordnance-film mastiff-film weapon-audio-r1 sfx-01
python3 -B tools/stargrim/art.py --kit ../sg3-packs/Stargrim-Original-Audio-v15-Kit.zip --stage ../sg3-reference-v15
python3 -B tools/stargrim/art.py --stage ../sg3-reference-v15
STARGRIM_REFERENCE=../sg3-reference-v15 npm run dev
```

Staging uses Python 3.11 or later.
The `coded-guns` pack holds the guns drawn in `tools/guns/`: `firearms.json`, each gun in the hand with each of its
sights, `fits.json`, each gun from the side with its parts, and `actors.bin`, the soldiers who carry them.
`tools/guns/README.md` says how the three are made. `tools/stargrim/pack_guns.py` packs them, and prints the rows that
pin the pack in `packs.tsv` and `delivery.tsv`. Intake reads the 18 parts of R9 from the commit pinned in
`intake.py` on `assets/coded-guns-r9` and checks the complete archive before caching it. Earlier revisions remain
on the `sg3-handoff-1` release.
The bridge uses the Keel Yard and Conquest v3 packs from volume 4. The importer runs the bridge and
world bakes with Node and Pillow 13.0.0. Install that Pillow version before working offline. To regenerate
just the three bridge files from a stage containing the unpacked `keel` and `conquest` directories, run
`python3 -B tools/stargrim/derive.py ../sg3-reference-v15 --only bridge`.

The `sfx-01` pack is volume 26. Intake joins the 7 parts from the pinned commit on `assets/sfx-01`
and verifies the complete archive. Keep that branch available and separate from main. To rebuild just
the approved effects and ambience, choose a new directory for the stage and run

```sh
python3 -B tools/stargrim/intake.py ../sg3-packs --fetch --only sfx-01 --stage ../sg3-sfx
python3 -B tools/stargrim/derive.py ../sg3-sfx --only sfx
```

The file `derived/sfx/bank.bin` must match `sfx-01/bank` in the art table. Keep the original audio
available for the eleven retained sounds and for fallback.

For the navigation table, run `python3 -B tools/stargrim/derive.py ../sg3-reference-v15 --only chart`.
Use the same Conquest v3 pack and stage `audio-v15` for the inventory’s Barlow Condensed, Space
Grotesk and DM Mono faces and the first strip of the Starfarer panorama in `studio/art`.
The isolated bake uses Cairo and the Python versions in
`tools/stargrim/derive_chart.py`. Keep those packages available for offline use. The atlas and
territory contours reproduce the WebGPU 2.1 chart. Only geography, faction identities and descriptive
text pass from the review scenario to the runtime chart. Keep the review campaign outside the game.

For offline use, keep the listed packs or their verified delivery volumes in `../sg3-packs` and omit
`--fetch`. The art tool takes Dorset's rigs and combat poses from the 1.84.0 master. Traversal v5
supplies the Boost Pack and movement tracks. Deaths v2 supplies reactions and sound, and Panther v13
supplies the vehicle mesh and paint. The deployment can fetch missing packs into its external cache. To verify the joint
samples from the original archive, run
`python3 -B tools/stargrim/dorset_impact.py ../sg3-packs/Stargrim-Deaths-v2.zip`.

Check the hum before Okafor speaks and the player's callsign in Venn's radio call and on the Iron Vow.
Set speech to zero and hear Okafor again. The effects must still play. Pause the game mid-line,
resume, then open the wrist to cut playback.
See [[The Art]], [[First Contact]], [[The Original Audio v15 Mix]] and
[[We Make Stargrim's Sound Ourselves, Back on the Original Theme]].

- Check the ship crossing, high survey, wreck, worn militia commander and first control. Check traversal
  and the wrist route through Triage, Pumps, Quarantine and Ossuary. Double back before the pressure door
  and try the breakers in either order. Check grenade destruction and the orbital lesson before the Bulwark.
- Start Search with a fresh profile. Wait beside Hale, then lift him and try Use away from the blue mark.
  Neither delay nor an early press should trigger the blast. Set him down on the mark. Check the wall
  opens. Tap Use, release a partial hold and step away during another attempt. Each should reset progress.
  Hold Use for three seconds, walk through the opening during the last exchange and reload Search.
  The breach must stay open and the rescue must stay complete.
  Check the sequence with touch, gamepad, keyboard and reduced motion.
- On foot a mission is played in first person, and no key, button or on-screen control switches the view
  ([[Carrying Someone Is Always in Third Person]]). Lift Hale, carry him and set him down: the view goes outside as the
  lift starts and is back in the player's eyes as the set-down ends. With reduced motion each is a cut. Turn while
  carrying, then walk forward toward the blue mark. Keep the middle of the screen clear. Back up to a wall and walk
  past a corner: the camera must clear the walls and recover when space opens up. Check for a single Hale at the two
  contact frames. Open and close the wrist and wait through the blast. The revive is seen in first person, and its
  timer only responds to range and Use.
- Aim at a nearby panel and a distant rifleman on the apron. Compare the sight with the shot and the impact.
- Verify the five door contacts. Confirm jumps, ledge grabs,
  slides, boost, impacts and interrupted reloads. Skip into the transfer and walk into Sol Court. Check the
  vessel round trip and the sky at both locations. Check the returning commander separately.
- On the Iron Vow, face the bow. Walk onto pads 01 and 02 under the port windows, cross the clear
  center window and check 03 and 04 to starboard. Match each floor number to its overhead emitter.
  Turn aft, check the crew console and reach the hangar rail. Head back through the same opening.
  Check the lens clears the former aft bays. Verify the glass shows Galactic Conquest, the windows follow the
  current planet and the exterior still draws alone.
- Walk up to the chart from the passage. Face the glass and try a tap, the prompt, E, M and controller A.
  Turn away or walk to either side or behind it. The prompt must disappear and all opening inputs must fail.
  Return to the front and watch the chart rise from the lens and settle above the table. Check for blank frames,
  upside-down text and a jump when the chart takes over. Back out halfway, resize while moving, then return
  from a planet view. Reduced motion should switch directly in both directions. Drag across the glass
  to look around instead of opening it. Inspect Vesper, Nacre and Breakwater.
  Check the world index, center, projection and zoom at phone, tablet, desktop and ultrawide sizes.
  Compare the title, selected tabs, inspection panel and action colours with the Starfarer inventory.
  Scroll the landing sites and dismiss the map key. The same row should stay in view.
  Use Bridge to return. Verify the same position, look direction and orbit.
  Try the command during the scripted meeting, at a pad, while paused and during transit. It must
  stay closed. Verify that browsing the chart cannot trigger a Sol Court transfer on exit.
- On the apron, try each relay first. Stand behind a panel, break it and check the exposed line of sight.
  Step across a soldier's locked aim line and verify the rounds pass behind you. Do the same with a Scout's once its
  dashes turn solid. Let a soldier reach you and step back from his Honorblade. Try a head shot, a leg hit,
  an explosion and a follow-up shot during a crawl. Check that the rifle keeps falling after the follow-up.
  Verify pause, retry, the last wave, Fletcher's impact positions and the return to the transmat.
  Look toward the north road and turn away during the second wave. Check that Venn calls three Panthers
  and the bearing follows the lead vehicle through the turn. Try turning away, opening the wrist and
  pausing during the call. The engine sound should resume at the correct point. Watch the final wave
  from both corners of the fence and check for overlapping riflemen at their entry points.
  At 19, 20 and 21 seconds one more vehicle should stop. The outside tyres should turn faster.
  Watch the guns train on the ring before Fletcher hits the lead, west and east vehicles in that order.
  Look at the front wheels through impact. They should stay attached as the suspension collapses.
  Check the wrist's order inside and outside the blue ring. Rejoin at extraction and check for
  three wrecks and tyre marks without a second strike. The model uses the vehicle
  pack's Valley mesh and skin. Stage `derived/panther/exterior.bin` with
  `python3 -B tools/stargrim/derive.py ../sg3-reference-v15 --only panther`.
  Run `cargo test -p mission --test faction --test casualties` for the deterministic cases.
- The **portable edition** inside the v15 kit predates the Dorset encounter. Its README covers the offline builder.
  Its `studio/offline/crew.cjs` and `studio/crew/` carry the local recruit desk, pledge, first hire, armory,
  Relay and debrief. Those use per-commander local state. They are separate from hosted account and squad
  persistence. The archive also includes the master prints, original instruments, QA and listening player.
  Do not regenerate the native client's TypeScript with the portable packer.

## Check the score

The `score-r5` volume holds eight whole-bar pieces, two Axis impacts and seven terrain recordings.
Intake joins its six parts from the pinned media commit and checks the full ZIP before caching it.
Run these commands from the checkout to check an empty cache and all 17 runtime files.

```sh
python3 -B tools/stargrim/intake.py ../score-cache --fetch --only score-r5
STARGRIM_SCORE_CACHE=../score-cache python3 -B tools/stargrim/test_composed.py
```

For a local session, stage that pack beside the others in the reference folder. Check [[Changing a Sound]] after
changing the sound sheet or the mixer. The entry points are [[The Intro's Finale]], [[The Planets' Music and Air]]
and the bridge in [[The Hollow Orbit's Parts]].

## Get an earlier playable reference

Use Python 3.10 or later, Node 24 and the zstd command. Allow 9 GB of free space including scratch space.
Choose a new output directory each time. The cache is reusable.

```sh
python3 -B tools/stargrim/intake.py ../sg3-packs --fetch --stage ../sg3-reference --play
```

Open `../sg3-reference/START.md` for links to the mission and each kit. The command checks the size and
SHA-256 of each download and its packages, compares the supplied tables with the originals, then rebuilds
The Hollow Orbit. It checks the offline page byte for byte and runs the mission tests before exposing the output.
Only `--play` runs code from the verified mission package.

- For the mission alone, append `--only mission`. It needs just the opening volume and no zstd.
- For an offline check, supply the downloads or the original packages in one folder and omit `--fetch`.
  If a cached file fails verification, move that file out of the cache before fetching it again.
- To inspect the inventory, run `python3 -B tools/stargrim/intake.py --list`.
  To test the loader without media or network access, run `python3 -B tools/stargrim/test_intake.py`.
- Side by side with ChatGPT's build at 1280×720, the beats from the search to the extract differ in under 0.3% of
  their pixels. The title and the crossing differ where the film plays in real time, the account screen where its
  words are Stargrim's own, and the survey by about a tick, its cause unchecked. The boss, the meeting and the orbit
  were not compared. Other shapes than 16∶9 have no reference to hold to: ChatGPT drew only 16∶9.

## Check the launcher

Fetch just the launcher kit into the shared cache. Skip the first command if the ZIP is already there.
Use a fresh staging folder outside Git. The second command verifies the kit, combines its media, fonts
and captions with `site/launcher/`, then rebuilds the startup copy of the news feed with the kit's checker.

```sh
python3 -B tools/stargrim/intake.py ../sg3-packs --fetch --only launcher-v1
python3 -B tools/stargrim/launcher.py --kit ../sg3-packs/Stargrim-Launcher-v1-Kit.zip --stage ../sg3-launcher
python3 -m http.server 8080 --bind 127.0.0.1 --directory ../sg3-launcher
```

- Open `http://127.0.0.1:8080/launcher/`. Check the four stories by timer, keyboard and swipe. Search the
  archive for `reload`, filter by Audio and open the note. Check its read marker after reloading.
- Play a track, open the trailer, turn on captions and close it. The track should resume.
- Edit `site/launcher/dispatch.json`. Follow the kit's README for note IDs, versions and feed revisions.
  Stage again in a fresh folder and check that a bad response leaves the last good feed on screen.
- On the combined host, serve `/launcher/` alongside `/play/` and the website at the root. See [[Deploying]].
  Check seeking in the film and music. The game and launcher need the same origin for saved settings.
- Save volume and mouse speed. Start a fresh game, check both values in Settings, change one there and
  reopen the launcher settings. Check the graphics retry on a device without WebGPU.

## Check the featured film

Stage the shared assets with the website and launcher steps in [[Deploying]]. Volume 24, `beyond-sol-r4`, joins
40 parts from the pinned media commit. Copy only its `static/` contents into the static site. Check the original
357,877,614 bytes and SHA-256 before splitting the movie. The upload uses two objects of 178,938,807 bytes
in `stargrim-art`, under `film/beyond-sol-r4.mp4.01` and `film/beyond-sol-r4.mp4.02`.

```sh
python3 -B tools/stargrim/check_site.py target/served \
  --stream "$RUNNER_TEMP/website/beyond-sol-r4/film/beyond-sol-r4.mp4"
```

The site Worker serves the film by byte range. A plain static server can show the poster but cannot serve that route.

- Start with an empty cache. Open the homepage, the launcher's first slide and Videos. Each should lead to
  Beyond Sol at 3:19. Wait for a click before fetching the movie. Enable English captions and seek to Conquest.
- Request bytes 0–1 and 178938806–178938807 of `/film/beyond-sol-r4.mp4`. Expect status 206 and two bytes each.
  Compare each pair with the original. The second request reads a byte from each object.
- Open `/#watch/beyond-sol/198`, `/#watch/ship/109` and `/#watch/trailer/59`. Each should cue the requested film
  paused. Make sure `/#watch/beyond-sol/199` stays out of the player.

## Check the original website pack

The standalone site in [[ChatGPT Designs Stargrim's Website]] uses the website-v2 pack. Stage it separately.
Choose a fresh output path. Use the same cache as the game and omit `--fetch` for a local archive.

```sh
python3 -B tools/stargrim/intake.py ../sg3-packs --fetch --only website-v2 --stage ../sg3-web
cd ../sg3-web/website-v2
sha256sum -c SHA256SUMS
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

Serve only `site/` at the root. The site uses its own fonts, sprite sheets and sound. Keep `master/` outside
the served folder. It contains the 1080p trailer master and the audio credit table. The web film and the master
each run 20 seconds. The English caption track belongs beside the web film. See the pack's README for the layout.

- Play the soundtrack, start the trailer, jump to Homecoming, replay and close. The same track should resume.
- Play the five clips. Change the enemy variant and soldier facing. Check the gallery, the 57-image press ZIP
  and the individual downloads on a narrow portrait phone, a tablet and a desktop.
- In the combined host, check that the root serves the page and the game remains under `/play/`
  ([[Stargrim's Website Is at stargrim.com, and the Game Is Played There]], [[Deploying]]).

## Earlier reference packages

- **Opening and mission.** Opening v8 owns the title loop. Activate it once. Use The Hollow Orbit v3.3.1
  for the recruit, wreck, Bulwark reveal, Fletcher and extraction. Keep SG3 accounts and the returning
  player's orbit. The mission's local profile is a preview.
- **Combat.** Keep the seven hand variants. The frag leaves the hand at 620 ms, the beacon at 660 ms.
  Use the separate release points in `ordnance.tsv`. Follow `mission.tsv` for checkpoints. The standalone
  Bulwark v3.3 adds brood behavior. Its older bundled mission shares a save key. Run it in a separate browser
  profile and bring over only the encounter behavior. Check contacts against the enemy and Bulwark tables.
- **Crew and weapons.** Use the v1.84.0 master with its matching hip-fire pages. Read `rig_pages.tsv` for
  sheet coordinates and `rig_timing.tsv` for firing clocks. Check older traversal and Gatling anchors against
  these rigs. Keep the original art, pixel scale, timing and font licenses.
- **Panther.** Use v13 for the hull, the seats' places and the passenger's turret. Use Driving v6 for suspension,
  collisions, momentum and bounded deformation. Leave out both packs' cabin, hood and gun-sight views: the
  game draws its own ([[First Person in Every Vehicle]]). Earlier Valley previews illustrate their individual kits.
- **Meerkat.** No pack holds the approved tank. `derive_meerkat.py` models it again with the Panther v13 workshop
  and packs all three types onto the Panther's own paint sheet, where `armour.ts` paints its lettering. Its belt and
  joints are in `meerkatGauge.ts`, which the page and the deriver share. The sheet's own faction paints are left out.
- **Vessel and worlds.** Keep the Vessel v0.4 station IDs, glass screens and Keel Yard material slots.
  The station table includes one passive repeater. Raum visitors and Conquest regions, missions and scores
  are preview data. Use [[Architecture]] and [[The Room]] for shared state and authoritative game rules.
- **Audio.** `audio-v3` holds the owner's 66 saved selections
  ([[The Game Plays the Owner's 66 Picked Takes, the Audio v3 Mix]], back by
  [[We Make Stargrim's Sound Ourselves, Back on the Original Theme]]). The game plays them where a sound has no
  Freesound pick. The mission built by `--play` remains the original offline reference.

## Reproduce the v3 mix

Use an empty stage. The commands below need only the selected archive and its test code.

```sh
python3 -B tools/stargrim/intake.py ../sg3-packs --fetch --only audio-v3 --stage ../sg3-mix
python3 -B tools/stargrim/derive.py ../sg3-mix --only score
python3 -B ../sg3-mix/audio-v3/Tests/verify.py
node --test client/src/page/score.test.ts client/src/page/scoreTables.test.ts client/src/page/sound.test.ts
```

The archive includes the mix export, selections, Freesound credits and a listening page. Of its selections 52 are from
Freesound and 14 are generated. All 21 gain changes are in the bank. Keep the WAVs at source level.
Use the earlier checkout to reproduce the old client.
Check a canceled reload, a completed reload, a change of surface and a skipped awakening.

## Check the full game

For the integration, check the full route from title to extraction, a returning player, checkpoint recovery,
touch and controller input, and all four Panther seats, each in first person. Repeat on a phone held sideways, a
tablet and a desktop.
The reference checks alone cannot verify these paths in the online game.
