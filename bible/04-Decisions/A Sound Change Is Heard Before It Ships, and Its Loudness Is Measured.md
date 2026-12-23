---
type: decision
date: 2026-12-21
status: in force
---
# A Sound Change Is Heard Before It Ships, and Its Loudness Is Measured

> "No, I wanna know why the hell you have been absolutely awful with audio"

Told why: levels set by numbers that nobody listened to, changes too big at once, too many packs at different
loudness, nothing recording what right sounds like, and the opening's own setup. Then offered three changes: no
change to a sound ships until the owner hears it before and after on a listening page and picks; one change at a
time, to the sounds the owner names; and a check in CI that records the key moments and fails if their loudness
changes when nobody meant it to. Asked "Should I build the listening page and the loudness check before touching any
sound again?", the owner:

> "Build them first"

## What it settles

- **The loudness check comes before any further sound change.** It is built
  ([[Changing a Sound]]): the game's own sound code plays the key moments offline, their loudness is written down,
  and CI fails when the sound changes and they are not measured again.
- **The owner hears each sound change before it ships**, before and after on a listening page, and picks.
- **One change at a time**, to the sounds the owner names.

## Claude's calls

| Call | Why |
|---|---|
| The moments: the opening film's score and its title loop, the title, a walk in the wreck, a fight in the hunt with the Crimson and its reload, and each effect alone | What the owner's notes were about: the opening, footsteps, guns and reloads |
| Played at the fresh settings' volume | What a new player hears |
| Each measured by its peak, its loudness, its loudness each second, and an effect by its loudest 50 ms | The loudest 50 ms is how a hit is levelled already ([[Picking Sounds on Freesound]]) |
| CI also fails when anything reaches full scale, or an effect is silent | A clip or a lost sound is never meant |

Links: [[Changing a Sound]], [[The Owner Sets the Game's Sounds by Ear on a Sound Board]],
[[Every Sound Is Levelled by One Rule and Held Under One Ceiling, as No Shores']],
[[We Make Stargrim's Sound Ourselves, Back on the Original Theme]]
