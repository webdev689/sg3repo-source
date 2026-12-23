---
type: pick
status: ported
area: architecture
from:
  - client/src/player/glide.ts
  - client/src/player/glide.test.ts
  - shared/rooms/roomNames.ts
commit: 2340a9c554595db03ebe50bafe4c38b51cdfcaba
---
# Other Players in a Shared Place

How No Shores shows players each other in its town
([[The Intro Is Solo, Sol Court Holds 16, and Missions and a Vessel Hold Four]]). How it works here:
[[The Shared City]].

## What comes over

- One room of 16 for the town, and copies of a place when one fills, which No Shores had for its forest blocks only.
- Other players drawn a word and a tick behind the newest, along a clock that keeps the frames' pace and never runs
  past the last word.
- Players who walk through each other, are named from the accounts and not by their page, and are gone at once when
  they leave.

## What is better

- **Each word carries its walker's own time**, not the room's tick, so a page out of step with the room makes no one
  hitch, and one who joins again starts over by themselves.
- **The Worker finds the copy with a place.** No Shores' page tried each copy in turn, a ticket and a join for each.

## What stays behind

- No Shores' town steps every player's walk in the room, by its own game's movement. Sol Court's walk is the page's.
- The town's stalls, chat and groups, which are picks of their own.
