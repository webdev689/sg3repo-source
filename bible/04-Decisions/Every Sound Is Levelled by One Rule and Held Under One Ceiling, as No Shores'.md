---
type: decision
date: 2026-12-20
status: in force
---
# Every Sound Is Levelled by One Rule and Held Under One Ceiling, as No Shores'

> "Pretty much all audio is broken, footsteps are way too loud"

> "What do you think is wrong with the audio system? No Shores never really struggled with it."

Told that Stargrim's sounds come from four sources, each levelled its own way, where No Shores levels every sound by
one rule and holds the whole mix under one ceiling, and offered to "bring over No Shores' approach. Every sound would
be levelled by one rule and the whole mix would play under one ceiling", the owner:

> "Let's do that while I ask chatgpt about the music"

## What it settles

- **Every sound effect is levelled by No Shores' rule** as it plays: its recording's peak to 0.3, unless its loudest
  20 ms would then pass -24 dBFS. This takes the place of each file's own level: the v3 mix's per-take levels and
  trims, the v15 studio's, and the Freesound picks' match to the take they replace.
- **Footsteps play under the rest**, as No Shores' do.
- **The whole mix is held 1 dB under full scale** by one limiter, No Shores' ceiling, in place of the soft clipper.

After hearing it, the owner on 21 December:

> "1. weapon reloads are too low 2. footsteps are too loud 3. The intro cinematic before the camera goes into the ship
> is either missing audio or the volume is all over the place."

So a footstep's share and a reload's changed, and the opening's score and first sounds with them (below).

This changes one of Claude's calls in [[We Make Stargrim's Sound Ourselves, Back on the Original Theme]]: the v3 takes
no longer play at the levels the game gave them on 18 December.

## Claude's calls

| Call | Value | Why |
| --- | --- | --- |
| A footstep's share of the rule's level | 1/3 | Half No Shores' own 2/3, which the owner heard too loud: a step plays 6 dB quieter than it did |
| A hard landing's share | 0.2 | The owner's pick: 17.5 dB under a shot's ([[The Flight Over Raum and a Landing Take ChatGPT's Change, the Rest Stays]]) |
| A reload's share, in the player's hands | 2.1, and no turn-down | It was 3, twice a shot's, as the v3 mix had the rifles'; the owner then heard it a little too loud ([[Enemy Sounds Come From the Enemy, and Reloads Are Quieter]]) |
| Every other effect's share | 1.5 | No Shores' own: its fights' sounds are heard half as loud again as recorded |
| All effects lifted alike | 2.2 dB | The mission's effects, the median of them, stand as loud against the music as they did (measured offline) |
| What keeps its own gain | Each use's gain in the mix (a soft step under a step) and the code's trims (a foe's rifle under the player's) | They set one use against another, not a file's loudness |
| What the rule does not level | The music, the room beds, the rescue's loops and the dialogue | No Shores levels its world's one-shots by it; its music and beds have their own levels |
| A fight's many sounds at once | Held under -6 dBFS before the mix's ceiling | No Shores' own, for its world's sounds: a volley of shots peaks at -3 dBFS before the music joins it, where the mix's limiter alone let a sudden peak 1 dB past full scale before it closed (measured in Chromium) |
| The owner's turn-downs in the v3 mix | Kept where 9 dB or more, on the sounds around a fight (gear, slide, boost, vent, charge, swap, throw, ricochet, shriek, glass, door); the guns' shots lose theirs | Without them the rule lifted those 8 to 17 dB, as loud as a shot (measured offline); the guns' had put them under the footsteps. Asked whether to keep them, the owner: "Whatever is best" |
| A soldier's fall | One level for all eight directions of its take, by the loudest | A fall heard from behind stays as much quieter as it was recorded |
| What passes the mix's limiter before it closes | Rounded off over 0.9 of full scale, never past 0.98 | Loud music under a shot passed full scale by 0.3 dB, and the browser clipped it (measured in Chromium) |
| The opening's score | 0.38 of its file, at the player's volume and music level | At full scale it stood 10.5 dB over the game's music that follows it, and ignored the volume (measured in Chromium) |
| The crossing's first sounds | Downloaded as the page opens: the mission's index and effects, the title's theme, the bridge's hum, the convoy's thruster | Fetched at the title's start, the crossing's flyby came too late and was dropped, and the title's theme started 4.3 s late (measured in Chromium) |
| Under both | Everything plays as loud as it did | The soft clipper passed 1.112 of what it was sent under its knee, and the buses' sum keeps that gain; each limiter's own lift (2.9 and 0.57 dB, measured in Chromium) is taken back off after it |

Links: [[The Score and the Sounds]], [[The Game Plays the Owner's 66 Picked Takes, the Audio v3 Mix]],
[[Picking Sounds on Freesound]], [[Changing a Sound]]
