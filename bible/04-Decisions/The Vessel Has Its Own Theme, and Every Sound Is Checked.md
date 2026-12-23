---
type: decision
date: 2026-12-22
status: in force
---
# The Vessel Has Its Own Theme, and Every Sound Is Checked

Asked whether to put the enemies' placed sounds and the quieter reloads in the game, the owner:

> "Before we do this do a comprehensive audio pass. I want this to be perfect and detailed. No exceptions. Also please
> give the vessel its own music theme."

> "Take your time, check everything including proper audio levels and come back when youre 100% done"

Until then the Iron Vow played the flight home's music.

## What was checked

Each effect the mission sends, each gun's and maker's reload and blade, the menus', the voices on each channel, the
soldiers' falls, the rescue, Sol Court, and each change from one music to another, all through the game's own sound
code in headless Chromium. Measured, not judged by ear.

## Claude's calls

| Call | Value | Why |
| --- | --- | --- |
| The vessel's theme | 16 bars at the score's 100 beats a minute, 38.4 s, looping: a horn opens on the score's own five notes, a cello answers, strings lift it, over a piano and a soft engine pulse | Made in code as the game is deployed, as the owner keeps the music (`tools/stargrim/derive_vessel.py`) |
| Where it plays | Boarding and the free deck. The flight home, the commission and Venn's meeting keep theirs | Those are scenes with music of their own |
| Its level | -28 LUFS at the default volume | The title's, the sky's and the flight's |
| Sol Court | 0.55 of its files, from 0.82 | It stood 6 to 8 dB over the vessel; now about 3, as its files hold the place's sounds too |
| Each reload | A trim by gun or maker | They were up to 9 dB apart, the Crimson starter's the loudest; now within about 4 |
| The Bulwark's wind-up | 16 dB up, with no turn-down | The warning to dodge could hardly be heard under the music |
| The Bulwark's slam and rage | 5 and 4 dB up | They were under a shot |
| The wreck's door | Each blow about as loud as the one before or louder, the break the loudest | The fourth blow was 9 dB under the third, and the break under the blows |
| The hull breach in the rescue | 0.4 of its print | It was the loudest sound in the game by far, 1.5 dB under full scale |
| A throw, a dash, a gate, a lock-on, a footstep in Sol Court | 3 to 8 dB up | Hardly heard |
| Radio beeps, tags, supply, alarm, healing, drawing and putting away the blade | 2 to 4 dB down | Louder than gunfire |
| A soldier's fall | At the body, as an enemy's other sounds | It had a side fixed as it began |
| A change of music | On the next beat of the music it ends. The opening's two cuts keep to its picture | Cuts landed partway through a beat |

Left as they were: the guns' shots, the voices, the music of the wreck, the menus, the enemies' footsteps, and the
owner's other turn-downs.

The vessel's theme was made again on 23 December
([[Enemies Have Varied Sounds, and the Iron Vow's Music Is Made Again]]); the rest stands.

Links: [[Enemy Sounds Come From the Enemy, and Reloads Are Quieter]],
[[Every Sound Is Levelled by One Rule and Held Under One Ceiling, as No Shores']], [[The Hollow Orbit's Parts]],
[[Changing a Sound]]
