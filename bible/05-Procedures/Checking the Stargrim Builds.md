---
type: procedure
code:
  - tools/stargrim/intake.py
  - tools/stargrim/packs.tsv
  - tools/stargrim/delivery.tsv
  - tools/stargrim/test_intake.py
  - tools/stargrim/check_mission.py
  - tools/stargrim/check_rigs.py
  - tools/stargrim/check_enemies.py
  - tools/stargrim/verify-world.py
---
# Checking the Stargrim Builds

Follow [[Integrating a ChatGPT Pull Request]]. Run from the root of the integration checkout.
The [five downloads](https://github.com/webdev689/sg3repo-source/releases/tag/sg3-handoff-1)
hold the original packages. Keep both the cache and the extracted builds outside Git
([[Generated Files Stay Out of Git]]). The live game loads what it plays from Stargrim's own R2 bucket
([[ChatGPT Builds, and Claude Integrates Its Pull Requests]]).

## Building a playable feature

[[Playable ChatGPT Builds Target SG3 Directly]]. Start in the current client. Follow [[The Game Thread]] and
[[GPU Drawing]]. The same TypeScript modules, WGSL and asset data should serve review and integration.
A local fixture can supply room inputs for a preview. Keep gameplay decisions with [[The Rules]] and [[The Room]].

1. Identify the asset inputs, their scale and their clock. Carry appearance and timing over intact.
2. Exercise the feature with the existing game worker, input bridge and renderer. Report any fixture-only state.
3. Test the changed code and shaders as in [[Running the Checks]]. For atlas layers, run
   `node --test client/src/gpu/spriteBatch.test.ts`. The pixel test needs a WebGPU device. Node without one
   reports that test as skipped. The packing and buffer tests run without graphics hardware.
4. Check all five screen layouts in [[Integrating a ChatGPT Pull Request]]. Say which paths ran offline,
   in a browser or against a live room. Include the data the room must supply and how to repeat the checks.

## Get a playable reference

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
- For an offline check, supply the five downloads or the original packages in one folder and omit `--fetch`.
  If a cached file fails verification, move that file out of the cache before fetching it again.
- To inspect the inventory, run `python3 -B tools/stargrim/intake.py --list`.
  To test the loader without media or network access, run `python3 -B tools/stargrim/test_intake.py`.

## Which build to use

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
- **Panther.** Use v13 for seats, grips, interior and passenger turret controls. Use Driving v6 for suspension,
  collisions, momentum and bounded deformation. Earlier Valley previews illustrate their individual kits.
- **Vessel and worlds.** Keep the Vessel v0.4 station IDs, glass screens and Keel Yard material slots.
  The station table includes one passive repeater. Raum visitors and Conquest regions, missions and scores
  are preview data. Use [[Architecture]] and [[The Room]] for shared state and authoritative game rules.
- **Audio.** Keep the embedded cues. The listening bank and alternate Gatling mix are for review.
  Apply only the owner's explicit selections when they arrive.

For the integration, check the full route from title to extraction, a returning player, checkpoint recovery,
touch and controller input, and all four Panther seats. Repeat on phone in both orientations, tablet and desktop.
The reference checks alone cannot verify these paths in the online game.
