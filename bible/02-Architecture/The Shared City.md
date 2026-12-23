---
type: system
status: live
code:
  - server/rooms/court.ts#openCourtDoor
  - server/rooms/front.ts#joinCopy
  - shared/rooms/roomNames.ts#COURT_PLACES
  - client/src/net/courtLink.ts#CourtLink
  - client/src/net/glide.ts#Glide
  - client/src/game/homecoming.ts#CourtPresence
---
# The Shared City

Up to 16 players walk one Sol Court and see each other there
([[The Intro Is Solo, Sol Court Holds 16, and Missions and a Vessel Hold Four]]). Each still plays their own run in a
room of their own ([[The Server]]): the city is a second room, joined on landing and left on boarding.

## How it works

- **The room** (`server/rooms/court.ts`) is hosted by the same code as every other ([[The Server]]) behind the same
  door, in TypeScript, as it steps no run. Ten times a second it sends everyone in the city the same `People`: who is
  there and where their page last said they walk ([[Messages]]). It keeps no file.
- **Who someone is** comes from their commander's file, loaded as they join: the callsign and the Foundry pledged to.
  A callsign strangers should not read, by the checks usernames pass ([[Accounts]]), is shown as Commander.
- **Where they walk and what they wear** are their page's word (`Walk`), held to what an honest page sends: a place
  near the city, a look of seven parts. A page that lies about either changes only how it is drawn, as nothing in the
  city is won or lost by standing somewhere.
- **Copies.** The Worker sends a join of the city to its first copy with a place, `court-1` then `court-2`, so players
  meet rather than spread out. A copy with 16 sockets answers that it is full before the join is taken. There are at
  most 32 copies; past them a page is told the city is full, and walks it alone meanwhile.
- **The page** (`net/courtLink.ts`) joins as its commander lands, over a connection like the run's
  ([[The Connection]]), and says where they are ten times a second. Behind a menu they stand where they were. A hidden
  tab says nothing, so the room lets it go as away, and it joins again once shown. The page leaves on boarding, on
  going to the title and when its own room is lost.
- **With no room to reach** the city is walked alone and nothing is said of it: the player's own room says what a
  player needs to read.
- **Drawing the others** (`net/glide.ts`). Each word of a walker carries their page's own time, and they are drawn
  along that, a word and a tenth of a second behind the newest, so they walk smoothly though the words come early, late
  or out of step with the room. They wear their own look, walk and stand, and carry their name and level
  ([[The Hollow Orbit's Parts]]), nearest first within 60 metres. Players walk through each other, and one who leaves
  is gone at once.
- The pause menu's Social list names everyone in the city, near or far.

## Limits

- Nothing earns a level or a title yet, so every commander shows level 1.
- Players on one network hold at most 4 places in a copy ([[Players Who Share a Connection]]).
- A full city sends each player some 13 KB a second.
- Friends cannot yet choose to meet in the same copy: that comes with squads and invites.
