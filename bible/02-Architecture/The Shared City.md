---
type: system
status: live
code:
  - server/rooms/court.ts#openCourtDoor
  - server/rooms/front.ts#joinCopy
  - shared/rooms/roomNames.ts#COURT_PLACES
  - client/src/net/courtLink.ts#CourtLink
  - client/src/net/glide.ts#Glide
  - client/src/game/courtActors.ts#peerMotion
  - client/src/mission/crew/benchPose.ts#benchPose
  - shared/rooms/courtGestures.ts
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
- **Who someone is** comes from their commander's file, loaded as they join: the callsign, the Foundry pledged to and
  the level their missions have earned ([[Commander Mastery and Levels Grow With Each Mission]]). A
  callsign strangers should not read, by the checks usernames pass ([[Accounts]]), is shown as Commander.
- **Where they walk and what they wear** are their page's word (`Walk`), held to what an honest page sends: a place
  near the city, a look of seven parts and a title. A title that is not theirs is not shown ([[Titles]]). A page that
  lies about the rest changes only how it is drawn, as nothing in the city is won or lost by standing somewhere.
- **Copies.** The Worker sends a join of the city to its first copy with a place, `court-1` then `court-2`, so players
  meet rather than spread out. A copy with 16 sockets, or with 4 from the player's own network, answers that it is
  full before the join is taken, and one that is down is passed over. There are at most 32 copies; past them a page is
  told the city is full, and walks it alone meanwhile. The ticket may name the copy to ask first, where the player's
  friends or Company are or where they were a moment ago ([[Friends and Companies]]).
- **Each copy says who is in it** to the accounts as players come and go and once a minute (`rooms/attendance.ts`), and
  hears back whom to let go: an account that has landed in another copy since, and players past the 16 places one
  network holds across every copy, so no one connection fills the city.
- **The page** (`net/courtLink.ts`) joins as its commander lands, over a connection like the run's
  ([[The Connection]]), and says where they are ten times a second. Behind a menu they stand where they were. The page
  leaves on boarding, on going to the title and when its own room is lost. A hidden tab says nothing, so both its rooms
  let it go as away after 30 seconds, and once shown the player is back aboard their vessel, as after any lost room.
- **Landing.** Each commander lands on one of 24 spots round the middle of Arrivals, drawn at random, all clear and none
  so near another that two who land together cannot see each other. Alone, a commander lands in the middle.
- **With no room to reach** the city is walked alone and nothing is said of it: the player's own room says what a
  player needs to read.
- **Drawing the others** (`net/glide.ts`). Each word of a walker carries their page's own time, and they are drawn
  along that, a word and a tenth of a second behind the newest, so they walk smoothly though the words come early, late
  or out of step with the room. Their legs move as long as they do, and stand once their words stop, each a little out
  of step with the next. They wear their own look and carry their name, level and title
  ([[Sol Court Market Walk]]), nearest first within 60 metres; one nearer than 0.55 metres is not drawn, as they
  would fill the view. Players walk through each other, and one who leaves is gone at once.
- The pause menu's Social list names everyone in the city, near or far, and follows who comes and goes while it is open.

## Greeting other commanders

The room forwards sprint, gesture and elapsed hundredths of a second with each walk. A moving commander
uses the native sprint or walk clip. A still commander within 18 metres can wave or salute using the
Commander rig's original frames and timings. A delayed packet resumes partway through the gesture. If
a connection stalls or a menu interrupts, the one-shot returns to idle. A seated commander stays seated
through menus. The seated pose uses the same skeleton, garment painter and planted boot shapes.

On a touch screen SALUTE and WAVE stand under the chat button, or beside it on glass too short for both
(`gestureBoxes` in `client/src/game/homeInput.ts`).

A seated commander keeps a clear presence point in front of the bench. The camera and the remote figure
use the same point over the seat slats. The ship and city share the cached native pose renderer.
On the raised decks, `courtHeight` places the feet and nameplate together. The vessel uses its own deck
height. These poses have no effect on the commander's saved file. Another commander's public service
record opens Social, and the Group Finder on the Sol Memorial's terminals finds a Company
([[Friends and Companies]], [[Sol Court Market Walk]]).

## Limits

- A commander's level is read from their file as they come in, so one earned while they are there shows the next time.
- Players on one network hold at most 4 places in a copy; the next one lands in another
  ([[Players Who Share a Connection]]).
- A player sent to a second city can be alone there, as nobody is moved once a place frees. They can join a friend's
  city from the Social tab.
- Filling every copy takes 32 networks of 16 accounts each.
- A full city sends each player some 13 KB a second.
- Tried with real pages and scripted players on one machine. How it goes between two homes, no one has said.
