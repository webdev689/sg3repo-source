---
type: system
status: live
code:
  - server/accounts/orbit.ts#orbit
  - client/src/net/orbitLink.ts#OrbitLink
  - client/src/game/orbitShips.ts#OrbitShips
  - client/src/mission/keel/neighbours.ts#Neighbours
  - client/src/mission/keel/hullPictures.ts#HullPictures
  - client/src/mission/render/overhead.ts#overhead
  - client/src/game/orbitFlight.ts
---
# The Shared Orbit

Up to 50 players see each other's vessels around one planet
([[Up to 50 Players See Each Other in a Planet's Orbit]]). They only see each other: no one flies, and nothing passes
between two vessels. Each walks their own deck, or their Company's ([[The Shared Vessel]]).

## What the player sees

- The other vessels hang in the bridge's windows, each with its own name, colours and Foundry's mark. Over each stands
  its commander's name and level, with the vessel's name above it; a Company aboard one vessel is one ship, its
  leader's, under as many of their names as fit, the leader's first.
- Each is the commander's own ship: the name, the paint, its pattern, the mark they registered and the modules they
  upgraded ([[The Vessel's Stations]]). A vessel from before they were painted is bare steel, as its commander sees it.
- One who arrives flies in from afar, and one who leaves flies off the same way, five seconds each. In the steady view
  a vessel is there or gone at once, and none drifts.
- **On a mission** they hang in the sky all round, below the squad's own, which is the largest and high up where its
  strikes come from ([[Everyone's Vessel Shows in the Sky Over a Mission]], [[Ordnance]]). The ground, walls and
  towers hide them, and cloud and storm only thin them. The one the player looks at has its name over it, where
  nothing on the ground is in the way.
- On the way to another planet no other vessel is seen ([[A Vessel Warps to a Planet Before It Can Be Used]]).
- On the way to Sol Court and back the windows keep the vessels they had.
- Social in the pause menu lists everyone around the planet, each under their vessel's name, to add as a friend or
  invite to a Company ([[Friends and Companies]]).
- Alone around a planet, or with the accounts out of reach, no other player's vessel is seen, and nothing is said of
  it. A First Fleet on station hangs there all the same, once the accounts have told of the war ([[Faction Fleets]]).

## How it works

- **There is no room.** Nothing in orbit moves by a player's hand, so a page only asks the accounts who is there: as
  its commander comes on deck, every half minute while they stay or are on a mission below, and at once when the
  commander or the vessel they are aboard changes, or that vessel has warped to another planet (`POST /v1/orbit`,
  [[Accounts]]).
- **A place each.** One statement gives a vessel the lowest free place, 0 to 49, in the first copy of the planet's orbit
  with room, and it keeps that place for as long as anyone aboard says so. A fifty-first player opens another copy, and
  one who leaves a Company stays in the copy they were in. A Company is never parted, so its members may take a copy
  past fifty players, though never past fifty vessels. A player's word lasts 100 seconds.
- **Nothing a page says is shown to others.** It names only the commander on deck. The planet, the callsign and the
  vessel are read from the saved files, by the checks the city and the shared vessel make. While a Company's leader has
  no vessel yet, each member is seen in their own.
- **Where each vessel hangs** (`formation`) comes of how many places it is after the player's own: the nearest to the
  right and left, and each after it farther, spread so few hide another. So of two players each sees the other as far
  off, on the other side.
- **Drawing them.** Each vessel is drawn once, as the hull is anywhere else, into a picture of its own, and the deck's
  pass hangs the pictures in its sky ([[GPU Drawing]]). A picture belongs to where the vessel hangs, so one that comes
  to hang elsewhere is drawn anew, from its other side. So fifty cost little more than one ([[Performance]]).
- **Over a mission** (`overhead`) the same pictures hang where `ahead` places them for the whole squad alike. They are
  drawn right after the sky, through its own clouds and at the farthest depth, so any ground hides them. A picture
  costs about 35 ms of this machine's processor, so on a mission the page rests ten times as long as one took before
  the next, and the nearest come first.
- **Names** show only over a vessel the windows show some of, which the graphics card counts, and keep clear of the
  location, the compass and the way to Sol Court. Where two would run into each other the nearer vessel has its name,
  and the farthest few have none.

## Limits

- Friends are not brought to one copy of an orbit. It matters once more than 50 play around one planet.
- One who arrives is seen within half a minute. One who leaves the deck, for Sol Court or for good, is there until their
  word runs out: up to about two minutes.
- Blocking a player does not hide their vessel.
- Where many are around a planet, the vessels behind the bridge and beyond its windows' frames are not seen, only
  listed.
- A full orbit of fifty has the database read about 13,000 rows each hour for a player alone, and about 28,000 for one
  of a Company of four.
- Tried with two real pages, and one among scripted players, on one machine: not between two homes.
