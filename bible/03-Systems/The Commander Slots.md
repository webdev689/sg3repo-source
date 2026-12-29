---
type: system
status: live
code:
  - client/src/game/commanderSelect.ts#CommanderSelect
  - client/src/net/commanders.ts
  - client/src/page/commanderScreen.ts
  - client/src/page/commanderScreenStyle.ts
  - client/src/page/commanderStorage.ts
  - shared/rooms/roomNames.ts#savedGame
  - server/accounts/commanders.ts
---
# The Commander Slots

The title opens a screen of four commanders, and the player chooses who to play
([[Four Separate Commander Slots Are Chosen at the Title]]). Ported from No Shores ([[The Commander Screen]]).

## How it works

- **The screen** (`commanderScreen.ts`) is the pause menu's own frame, profile, plates and banner glyphs, by
  [[Stargrim UI Consistency Law]]. The chosen commander reads as in the pause menu: title over callsign, the hangar
  with them as they are dressed, then the checkpoint, in the pause menu's words, and their level
  ([[Commander Mastery and Levels Grow With Each Mission]]). Down the side each
  slot flies its commander's banner glyph under its number and place; an empty one offers a new commander. The head
  says whose they are: the account's username, a guest, or this device. Play is the teal of Resume, and each button
  names its key. No slot is marked while the four are unread.
- **A commander the story has not met yet** is a silhouette named Commander, as in the pause menu. Once Raum is behind
  them, a slot's place is the ship as the player named it.
- **Choosing** is by the arrows, the pad or a press, and Enter, A, Play or a second press plays. Delete is held for
  two seconds by the button, the Delete key (a Mac's too) or the pad's X, and the foot says what is lost. Escape, B or
  Title goes back, even while the room is being joined. A hold ends as the window loses the keys.
- **What a choice does** is `CommanderSelect`'s, on the game's thread. The commander the room already plays begins at
  once. Any other is set first and the room joined again, and the crossing begins as the room's welcome brings their
  file. The run's own last save is shown over the accounts' list, which may not hold it yet, in the slot the run was
  made of and no other.
- **The screen answers at once.** Delete and Play say they are under way as they are pressed, not when the game's thread
  hears them. A deleted commander's slot is empty as soon as they are gone, and nothing starts until the room, which may
  still hold them, has been joined again. The screen stays up meanwhile with its slots as read, and draws again only
  what changed, so a delete never makes it blink. A delete left before its answer, or never answered, counts as one all
  the same, and the slots are not read again until it is settled.
- **Each slot has its own file.** `savedGame(slot)` names it: the first slot's is the name every commander had before
  the slots, so theirs is there. Online the accounts keep the four and the ticket names the slot ([[Accounts]]); alone
  the browser's store keeps them.
- **Each slot has its own banner glyph and crew** in the browser, though an account's commanders share a callsign:
  `commanderStorage` gives each slot past the first keys of its own. A deleted commander's go with them, and a new one
  starts with none. A commander who plays alone and one online keep theirs apart, even in one slot under one callsign,
  so making or deleting either leaves the other's whole. The title they wear is in their file, and their level is read
  from it ([[Commander Mastery and Levels Grow With Each Mission]]).
- **Each account has its own four.** Signing in to another account joins the room again and opens the screen on that
  account's commanders; the guest's stay the guest's. Signing out, or deleting the account, opens it on a new guest's
  ([[Accounts]]).
- **A new commander** starts at the prologue. On an account with a username the callsign is the username; a guest and a
  player alone are asked for one.
- **Switch commander**, in the pause menu's Settings, saves, goes to the title and opens the screen.

## Returning commanders

The room keeps each commander's permanent foundry in their own profile. A pledge already on file
stands. For an older local campaign, carry forward the pledge from the same slot's crew record.
Two commanders sharing a callsign can serve different foundries.

An older commander who finished the opening without a pledge completes that part of the record
once on return to the bridge. The room accepts the missing faction at Orbit and keeps the existing
background, vessel and loadout. The commander keeps their roster and never repeats the rescue or
the debrief. See [[Foundry Pledges Belong to Commander Creation]] and [[The Hollow Orbit's Parts]].

## Titles and glyphs

The Commander ID offers a title every 15 commander levels. Signal Keeper opens at 15, Pathfinder at 30,
Dust Walker at 45, Iron Commodore at 60, Last One Out at 75 and Warden of Raum at 90. An older commander
already has every title their level earns. Surviving titles keep their save IDs. A retired choice displays
no title until the player picks one. The level and experience are unchanged.

Founder is an account grant shared by all four slots. Migration `0018_founders.sql` includes existing accounts,
including guests, and grants it to each new account. To close the window, add a later accounts migration
containing `DROP TRIGGER grant_founder;`. Keep the founders table. Replacing a commander leaves that grant
alone. The Market never sells it. The player can equip it from View ID. The room checks the glyph against
the grants supplied when the account redeems its ticket.

## Limits

- One account still plays once in a room: a second commander of it closes the first.
- An online commander's banner glyph is the browser's choice, as in the pause menu, so another machine shows the
  first.
- Tried in headless Chromium alone and against the accounts and rooms on one machine; not yet live, with a real pad or
  on a real phone.
