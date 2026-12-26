---
type: index
---
# Hand-off

Where the work stands. One screen at most. It names no open pull request, so a merge never leaves it wrong: a
session's start reads them from GitHub, and each one's detail stays in it.

## How the work goes

- The owner builds in ChatGPT and sends its pull requests over; Claude integrates each, one session at a time
  ([[ChatGPT Builds, and Claude Integrates Its Pull Requests]], [[One Session at a Time Integrates ChatGPT's Work]],
  [[Integrating a ChatGPT Pull Request]]).
- Follow [[Stargrim Release Law]], [[Stargrim Reuse Law]] and [[Stargrim UI Consistency Law]] on each change. Reconcile
  the private ledger and push log with GitHub's heads and main, work that exists only in a review package included.
- Stargrim is a competitive PvE shared experience, designed in the owner's [[Game Design]], which arrives a revision
  at a time and replaces the copy in `00-Game` whole.

## What is in

- **Live** ([[Deploying]]): the game at `stargrim.com/play/`, the accounts, the rooms, the art, [[The Website]],
  [[The Launcher]], [[The Desktop App]] and [[The Discord Bot]].
- **All the rest** is in the notes of `02-Architecture` and `03-Systems` ([[Home]]), each as it works now. A note's
  Limits say what of it is only tested so far, which faults it has, and what stays on purpose though nothing uses it.

## Next

- **Talk with the owner about Operations**, one question at a time: the jobs, the names, what a mission on a gas giant
  is ([[Operations' Names and Mission Types]]), and a voice for a squadmate's words. Claude's calls stand meanwhile.
- **Lootables, a grid inventory and vessel storage** are ChatGPT's to design, and its pull request is Claude's to
  integrate ([[ChatGPT Designs the Lootables and a Grid Inventory]]). New throwables and utilities are the owner's to
  choose.
- **The ordnance, as the owner has it changed after playing**: what each piece left open is a table of Claude's calls
  ([[What the Strikes Still Need Settled]], [[What the Ordnance Weapons Still Need Settled]],
  [[What the Vehicles Still Need Settled]]), and so are the figures of their ranks
  ([[Every Piece of Ordnance Has Four Ranks, and Field Supplies Wait Three Minutes]]).
- **Three guns drawn in code, a trial rifle, Barrage and Longwatch**, are in `tools/guns/` with the kit that draws them,
  where ChatGPT improves them ([[ChatGPT Improves the Guns Drawn in Code, From the Repository]]). They are not in the
  game ([[Guns Drawn in Code Follow the Locked Guidelines]], [[How a Gun Is Drawn in Code]]). The owner and Claude
  meanwhile work out how guns are going to change, which is not settled. A private page on claude.ai shows them. The
  owner has set the rifle's grip and its colours, which are Dorset's from here on
  ([[How Dorset's Guns Are Shaded]]), has approved its aimed view and the hand's thumb, and has yet to choose its
  showpiece. It takes sights, barrels, grips, magazines, colours and designs ([[A Gun Takes Its Parts in Slots]],
  [[A Gun's Barrel Is a Slot, and Its Glass Sights Come Closer to the Eye]]), and the page has a play area that runs the
  game's own rules and handling. Its ready view is the permanent one for every weapon
  ([[Every Weapon Is Seen From One Permanent View]]), and the owner has set the hand on the handguard and on the long
  grip in it. The owner has yet to say what the barrels do. The page has not run on a phone or a real graphics card. The
  parts' amounts are Claude's, for the trial. One kit now makes it and every gun after it
  ([[One Kit Makes Every Gun Drawn in Code]]). The owner keeps the game's own run, wants the sights up at once, and gave
  an example for the reload, which now follows it and is approved. Its glass sights keep their own finish, and it has a
  design that moves and a laser with a beam ([[Glass Sights Keep Their Own Finish, and a Skin Can Move]]). Its aimed
  views are the gun itself, seen square on from close behind each sight, with clean edges
  ([[The Aimed Views Are the Gun Itself, Seen Close and Clean]]), and its red dot is one solid housing. Its fire, smoke
  and spent cases are now its own ([[A Coded Gun's Fire Is Drawn With It]]), made much smaller after the owner found the
  first "too much". That awaits the owner's eye. Its ready view is the reload's own gun, stood upright, and approved
  ([[The Ready View Is the Reload's Own Gun]]). Its grip and the hand on it and its magazines are new and approved
  ([[A Hand Really Holds the Grip, the Light Is Clamped On, and a Magazine Shows Its Design]]). Its shadows are softer,
  as the owner chose, and its laser is smaller and points ahead, which awaits the owner's eye
  ([[A Coded Gun's Shadows Are Softer, and Its Laser Is Small and Points Ahead]]). Barrage is the second, approved with
  a drum, a box and a slim box that go in from below, and its rounds are the owner's to set
  ([[Barrage Is Drawn in Code, and Fed From a Magazine Under Its Middle]]). Both have new inventory pictures, large and
  small, and Barrage's carry handle shows when aimed
  ([[Every Coded Gun's Inventory Picture Is Made From One Set of Shapes]]). Both have the whole arm, held as the owner
  set it ([[The Whole Arm Is Drawn, and Always Runs Off the Bottom]]), and Barrage has a reload after the owner's clip
  ([[Barrage's Reload Follows the Owner's Clip]]), all approved. On a screen wider than 16 to 9 the stock ends in a
  straight cut at the right in the reload, which is still to mend. Barrage's violet is one thin line
  ([[Barrage's Violet Is One Thin Line]]). For Longwatch, the sniper, the owner has approved the magazines and picked
  the black cross in its scope. Its second reload, with no slap, and its inventory picture await the owner's eye
  ([[Longwatch Is Drawn in Code, and Aims Through a Black Cross]]).
- **The owner picks sounds on the sound board** ([[Using the Sound Board]]), a private page on claude.ai. Still theirs
  to say: what Sol Court plays, and whether the boss's roar, slam and steps should be several recordings too.
- **The owner edits the game's text on the text board** ([[Using the Text Board]]), a private page on claude.ai, and
  asks Claude to put the edits in the game. Republish the page before each pass, as the game's words move.
- **What the field utilities still need from the room**: a stock of Ammo Crates; then the slot carries them too.
- **The intro's last ties**: the files of `client/src/mission/scene/` that still ask for its steps, each held to a count
  (`CEILINGS` in `checks/intro.rs`). Move them out, one file to a pull request ([[Running the Checks]]).
- **The website's Archive**: its early clips and stills are to be recorded again, in a new pack ([[The Website]]).

### Faults found and not mended

- The owner saw the opening's film not play on the live site, and why is not known ([[The Opening]]).
- At the chart and in Sol Court a gun's buff tiles open nothing, and a key held while the chart closes is heard only
  once pressed again ([[The Keel and Its Galaxy Map]]).
- On a link under about 6 Mbit/s the opening leaves no room for the game's art: the wait after the title is long.
- With no accounts, a browser that refuses to store anything still says the campaign saves in it (`page/menuText.ts`).
- Another commander's Flamethrower jet bends as the player's own does in first person (`mission/ordnance/stream.ts`).
- An Artillery Strike's scorches go on costing the graphics card for the rest of the mission (`strikeGround.ts`).
- A road's bridge stands over dry ground at Rusk's Last Bore and at Ember's Ash House, both `Lava branches`.
- A creature can stand still beside a small turned block (`Near::ahead` in `crates/mission/src/land/near.rs`), and
  vehicles thrown at one place within a second, up to four, can rarely overlap.
- A bot's announcement renamed while Discord is partly down goes out again to channels that had it (`announce.ts`).
- `mission.wasm` carries the scripted campaign, some 17 KB, for a test alone (`mission_agreement`).

## Not yet known from play

- The owner has played the intro, and missions with a Company, one of them on Grim, and a player has driven a called
  Panther. No one has said yet how these are in a person's hands: the finale since its films were made anew, the strikes
  and the other vehicles, breaking buildings, enemies who climb or hold the jobs, planning a mission at the console, the
  later sounds, or anything on a phone or a pad. Each note's Limits say what it was tried with instead.
- Two people from two homes, Firefox past the opening, Safari on a phone, the desktop app beyond Linux, and Discord
  itself for sign-in and roles.
- The war's, Conquest's and the pay's numbers with real players.

## Waits on the owner

- Hearing a sound for a soldier taking aim. Until then the line warns without one.
- The galaxy's new words, on the text board: Claude's until the owner changes them.
- The war's own numbers and what each land gives ([[The War]]), which are Claude's calls until the owner changes them.
- The questions in [[Open Questions]], and [[The Stargrim Builds' Proposals]]. Sol Court's prices are provisional.
- The [[Game Design]] still says three traits, and ChatGPT's own recruit generator may still roll four, where the game
  now rolls one to four ([[A Starfarer Rolls One to Four Traits]]). Its Q24, how much faster mastery makes a
  replacement, is answered ([[Commander Mastery and Levels Grow With Each Mission]]).
- The codex's "Climb the rail" once only the west breaker is left: its wording.
- In Discord: removing the No Shores bot; adding the accounts' own address with `/v1/discord/callback` to the Stargrim
  app's OAuth2 redirects, without which no one signs in with Discord; and checking that Public Bot is off
  ([[The Discord Bot]]).
- The signing secrets: until then the installers are unsigned, and Windows and the Mac warn ([[The Desktop App]]).
- Building the server's layout again from the bot's panel, which makes the faction roles, turns on them and the patch
  notes, and puts the new words into the posts already there.
- How it should play: whether a Starfarer gets stamina back while riding in a vehicle; whether friendly strikes hurt an
  empty called vehicle; and whether the aiming strip of a commander's own strike stays on screen while they ride.
- The field HUD's numbers: DM Mono, as [[Stargrim UI Consistency Law]] has readings, or Space Grotesk, as now.
- The memorial, once a crew's file is full of the fallen at some 4,000 names: whether the oldest leave it, or all stay.
- In the bot's panel: whether the auto-moderator lets through links to this server and Discord's own pictures.
