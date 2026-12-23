---
type: decision
date: 2026-12-22
status: in force
---
# The Owner Sets the Game's Sounds by Ear on a Sound Board

> "So I want to talk about audio. I notice a lot of issues in the intro like
>
> 1. Footsteps outside are too loud
> 2. The boss noise is horrible and the screech in the recording is horrible
> 3. The boost jump sound doesn't allign with the booster
> 4. I want to get rid of the combat music or find something that would be better
>
> Audio has been one of these things we haven't quite gotten right and I really want to talk about how we could
> develop a better system for everything and future proof ourselves"

Offered three ways to decide how the game sounds: Claude sends options and the owner picks; the owner gets a sound
board, a page to play any sound, try other recordings, set the volume and save; or the game moves to FMOD:

> "#2"

Then shown the plan, a private page on claude.ai with the game's scenes, other recordings for each sound named above,
three choices for the combat music, and after it the rest of the game's sounds, one place for all their settings and a
check on timing and length; and asked whether to build only its first version:

> "No, I want you to build this all entirely. Take your time and be as detailed as possible. Come back when this is
> complete"

## What it settles

- **The owner sets the game's sounds on the board** ([[Using the Sound Board]]), hearing each in the game's own scenes
  as the game mixes it. It takes the place of the listening page of
  [[A Sound Change Is Heard Before It Ships, and Its Loudness Is Measured]] for the sounds it holds.
- **A save reaches players once Claude puts it in the game** through the usual checks, not as it is saved.
- **Every sound's settings are on one sheet**: what it is for, its recording, how loud it is, when it must hit, how long
  it may last and what stops it.
- **A sound that misses its moment, runs too long or is heard too loud fails the check** ([[Changing a Sound]]).
- **The four things the owner named wait for the owner's picks.** All are picked:
  [[The Step Outside, the Boost, the Recorders and the Boss Play the Owner's Picks]] and
  [[The Game's Music Goes Back to the First Album]].

## Claude's calls

| Call | Value | Why |
| --- | --- | --- |
| How loud a sound is to the ear | Its loudest 0.4 s, K-weighted, as broadcasters measure it, in the game's own mix | The levelling rule goes by a recording's peak and its loudest 20 ms, which rated the step outside equal to the one inside; to the ear it was 8 dB louder and lasted twice as long |
| How far a sound may be from its place on the sheet | 1.5 dB | Less than most people notice in one sound |
| When a sound must hit | Within 0.15 s, unless its line gives it longer | A reload, a roar and a door's wind-up start softly on purpose |
| The step outside, yours and a soldier's | Offered 6.6 dB quieter to the ear, 0.3 s at most | Near the step inside, which the owner did not name |
| The boost | 1.2 s at most, and the offered recordings stop as the player lands | A boost jump is in the air 1.1 s; today's sound runs 3.1 s |
| The offered recordings | CC0 from Freesound, picked by measure and title | Claude cannot hear them, so the board says which is which in plain words and the owner judges |
| The combat music's choices | As it is, the area's own music, none, or one of two older tracks the game no longer plays | New music is the owner's to ask for |

Links: [[Using the Sound Board]], [[Changing a Sound]], [[Picking Sounds on Freesound]],
[[Every Sound Is Levelled by One Rule and Held Under One Ceiling, as No Shores']], [[The Hollow Orbit's Parts]]
