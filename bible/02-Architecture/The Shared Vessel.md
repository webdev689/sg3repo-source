---
type: system
status: live
code:
  - server/accounts/vessels.ts#aboard
  - server/rooms/roomObject.ts#RoomObject
  - shared/rooms/roomNames.ts#vesselRoom
  - client/src/game/deckCompany.ts#DeckCompany
  - client/src/mission/keel/aboard.ts#prepareAboard
---
# The Shared Vessel

A Company of up to four walks its leader's vessel together ([[Only a Company Boards Its Leader's Vessel]]). Each still
plays their own run in a room of their own ([[The Server]]): the deck is a second room, as [[The Shared City]] is, and
the two are never joined at once.

## What the player sees

- Aboard, everyone in the player's Company who is aboard too walks the same deck, with their name and level over them.
- The deck is the leader's: its name on the plate, on the hull's lettering and in the menus, its colours
  outside and in, its modules and its Foundry's mark. A card says whose vessel it is, once each time a member comes
  aboard.
- The vessel is at its leader's planet, in the windows, on the plate and on the galaxy chart. Only the leader warps
  it, and those aboard go along ([[A Vessel Warps to a Planet Before It Can Be Used]]).
- Social in the pause menu lists who is aboard.
- What the player walks into is the same in every vessel. The galaxy chart, the crew console and the large
  screen are each player's own: a member sees and changes their own crew and vessel there, never the leader's
  ([[A Company's Members Use Their Own Things Aboard the Leader's Vessel]]).

## How it works

- **The room** is `vessel-<Company>`, hosted by the city's own code (`server/rooms/court.ts`) for four. The accounts
  give a ticket for it to the Company's members alone and name it in the ticket, so no page asks for one by name.
- **Who may stay** is asked of the accounts as players come and go and once a minute (`rooms/attendance.ts`): one no
  longer in the Company is let go. The page reads its Company again as soon as that happens, and flies the player's
  own vessel once they are out of it.
- **Whose vessel it is** comes back with that answer, from the file of the commander its leader has aboard, else of the
  one they played last. The room says it with everyone's place ([[Messages]]). A name others should not read, by the
  checks usernames pass ([[Accounts]]), is left out, and the vessel is then called Command vessel. One from before
  vessels were painted is bare steel. While the leader has no vessel yet, each member sees their own.
- **The page** (`game/deckCompany.ts`) joins while a commander in a Company stands on the deck, and leaves as they go
  down to the city, to the title or to a mission. It lays the leader's vessel over the player's own file for what is
  drawn and said, and never keeps it.
- **Coming aboard.** Orbit sets every commander down on one spot, and no one is drawn where the player stands. So a
  commander is shown to the others at one of four places on the bridge ahead of it, until they have walked three metres
  from the landing.
- **Drawing the others** (`mission/keel/aboard.ts`): cards of the city's size and art, in the deck's own pass, so its
  walls and table hide them ([[GPU Drawing]]). A name shows across the bridge and through its doorway, not through a
  wall.
- **With no room to reach**, or in no Company, the deck is walked alone, and nothing is said of it.

## Limits

- Those aboard hear of the leader's warp when the room next asks the accounts, which is within a minute.
- A Company made or changed by another player is heard of within half a minute ([[Friends and Companies]]).
- Two members can be shown on the same spot as they come aboard, if others have come and gone since. Either steps out
  of it by walking off.
- Tried with one real page among scripted players on one machine, not between two homes.
