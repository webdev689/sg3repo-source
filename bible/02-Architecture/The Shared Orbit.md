---
type: system
status: live
code:
  - server/accounts/orbit.ts#orbit
  - client/src/net/orbitLink.ts#OrbitLink
  - client/src/game/orbitShips.ts#OrbitShips
  - client/src/mission/keel/neighbours.ts#Neighbours
---
# The Shared Orbit

Up to 50 players see each other's vessels around one planet
([[Up to 50 Players See Each Other in a Planet's Orbit]]). They only see each other: no one flies, and nothing passes
between two vessels. Each walks their own deck, or their Company's ([[The Shared Vessel]]).

## What the player sees

- The other vessels hang in the bridge's windows, each with its own name, colours and Foundry's mark. Over each stands
  its commander's name, with the vessel's name above it; a Company aboard one vessel is one ship under all their names.
- One who arrives flies in from afar, and one who leaves flies off the same way, five seconds each. In the steady view
  a vessel is there or gone at once, and none drifts.
- Social in the pause menu lists everyone around the planet, each under their vessel's name, to add as a friend or
  invite to a Company ([[Friends and Companies]]).
- Alone around a planet, or with the accounts out of reach, the sky is as it was, and nothing is said of it.

## How it works

- **There is no room.** Nothing in orbit moves by a player's hand, so a page only asks the accounts who is there: as
  its commander comes on deck, every half minute while they stay, and at once when the commander or the vessel they
  are aboard changes (`POST /v1/orbit`, [[Accounts]]).
- **A place each.** One statement gives a vessel the lowest free place, 0 to 49, in the first copy of the planet's orbit
  with room, and it keeps that place for as long as anyone aboard says so. A fifty-first player opens another copy. A
  player's word lasts 100 seconds, so one who closes the game is gone within two minutes.
- **Nothing a page says is shown to others.** It names only the commander on deck. The planet, the callsign and the
  vessel are read from the saved files, by the checks the city and the shared vessel make.
- **Where each vessel hangs** (`formation`) comes of how many places it is after the player's own: the nearest to the
  right and left, and each after it farther, spread so few hide another. So of two players each sees the other as far
  off, on the other side.
- **Drawing them.** Each vessel is drawn once, as the hull is anywhere else, into a picture of its own, and the deck's
  pass hangs the pictures in its sky ([[GPU Drawing]]). So fifty cost little more than one ([[Performance]]).
- **Names** show only over a vessel the windows show some of, which the graphics card counts, and keep clear of the
  location, the compass and the way to Sol Court.

## Limits

- Friends are not brought to one copy of an orbit. It matters once more than 50 play around one planet.
- One who arrives or leaves is seen within half a minute, and one who closed the game within about two and a half.
- Blocking a player does not hide their vessel.
- Where many are around a planet, the vessels behind the bridge and beyond its windows' frames are not seen, only
  listed.
- Tried with one real page among scripted players on one machine, not between two homes.
