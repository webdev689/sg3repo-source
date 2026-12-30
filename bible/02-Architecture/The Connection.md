---
type: system
status: live
code:
  - client/src/net/address.ts#placeOf
  - client/src/net/address.ts#DEPLOYED
  - client/src/net/accounts.ts#AccountLink
  - client/src/net/channels.ts#dialOnline
  - client/src/net/channels.ts#dialAlone
  - client/src/net/connection.ts#Connection
  - client/src/net/connection.ts#outcomeOf
  - client/src/net/wire.ts
  - client/src/game/gameWorker.ts
  - client/src/page/reload.ts#reloadAllowedFor
---
# The Connection

How the game reaches its room and holds on to it, online or alone alike: one way in, the same bytes, and a line for
the player whenever the room is lost. [[Prediction]] says what the game does with the room once it is in.

## How it works

- **Where the game plays** is chosen by the page's address, read once in the game thread (`net/address.ts`):

| The address | Where the game plays |
|---|---|
| `?rooms=<ws origin>&accounts=<http origin>`, both on the loopback address | Online, on this machine (`npm run rooms`, `npm run accounts`) |
| Neither named | Online in the deployed rooms, named in `DEPLOYED`, which the deploy writes in ([[Deploying]]); alone while that is empty, as in every other build |
| Anything else | Alone, and the console says why |

- So a crafted link cannot send the player's session to anyone else's accounts or rooms.
- **Signing in** (`net/accounts.ts`). The player is made a guest the first time a join needs it. The session's token
  is kept in the game thread's own store, under the accounts' origin, and sent only there, as a bearer token: never to
  the rooms, never in an address. Before each join the game asks the accounts for a one-time ticket to that room
  ([[Accounts]]). A token the store cannot read in its three tries is played without: the visit's guest is held in
  memory, the one kept is left for the next visit, and the commander screen says so ([[The Game Thread]]). Two asks at
  once make one guest, and so do two tabs on a first visit where the browser has Web Locks: one tab at a time reads,
  makes and keeps the token. A token the accounts no longer know is let go and a new guest made, once; one whose
  sign-in lapsed too, and the account screen shows the accounts' words for it, as it shows their refusals. The account
  screen registers the guest under a username and password, or signs a returning player in on any device, its session
  then kept in place of the guest's ([[A Returning Player Signs In on Any Device]]). After a sign-in to another
  account the link leaves the room and joins again at once (`rejoin`), with a ticket for that account, so the room
  loads its file. An ask unanswered after 10 seconds is given up, and the player reads that sign-in is not answering.
  An ask that reaches no one, as when the player's own network is down, reads as a lost room. A refusal for too many
  tries, or for too many new players, is not asked again before the wait it names in `Retry-After`.
- **The two channels** (`net/channels.ts`) carry the same bytes ([[Messages]]):
  - Online, a binary WebSocket to `<rooms>/room/<name>?v=<protocol>`, the name the one the ticket came with
    ([[The Server]]), which says hello with the ticket once open.
  - Alone, each join starts the room's own worker (`room/roomWorker.ts`, started from `game/gameWorker.ts`) and
    hands it one end of a `MessageChannel`, which says hello with no ticket. Each join hands the room's worker the
    file the game's store keeps for the commander chosen, and keeps each file the room posts back there. Online the
    ticket names that commander's slot ([[The Commander Slots]]).
    Leaving ends the worker. A worker whose script or WebAssembly does not load (a cache gone stale, a build no longer
    served) is a room that did not load, which a new worker would not mend; an error uncaught on its thread is a room
    that failed ([[The Server]]). Either is logged, and kept from the game's thread, which would show it as a fault.
- **Holding on** (`net/connection.ts`). No input goes before the room's welcome, and a welcome in another protocol
  sends the page to reload. Each of the rooms' closes ([[The Server]]) has what follows it, in one table:

| The room closed because | The game | The player reads |
|---|---|---|
| The network dropped, the accounts were not reached, the room failed, the sign-in was not checked | Joins again | Lost the room: joining again. |
| The room is full | Joins again | The room is full: joining again soon. |
| The player's network plays in all its places, or joins too often | Joins again | Too many joins from your network: joining again soon. |
| The accounts did not answer, or gave no ticket | Joins again | Sign-in is not answering: joining again soon. |
| The accounts refused too many tries | Joins again, once their wait is over | Too many sign-in tries: joining again when sign-in allows. |
| The accounts made no guest, for too many new players this hour | Joins again, once their wait is over | Too many new players right now: joining again when sign-in allows. |
| The player joined from another tab | Stops | The room's own words, which say to reload this page to play here |
| No such room | Stops | The room's own words |
| Alone, the room's thread or its WebAssembly did not load | Stops | The room's own words, which say to reload |
| The game broke the messages' rules | Stops | The room's own words, which say to reload |
| The game was updated | Reloads the page, once for each new build | The game was updated: reload the page. |
| The player was away too long | Joins again once the player plays | You were away too long: play to join again. |

- A close is read by its code and words, else by its code alone; one the table does not name is a dropped network. A
  join that fails for a reason none of these name is logged to the console, and joined again as a lost room.
- **Away.** A hidden tab plays no ticks, so it sends no new input, and a room online lets it go once it falls behind
  ([[The Server]]). The game joins again at the next tick it plays, when the tab is shown again, not after a wait: a
  hidden tab would spend a ticket and a join each time.
- **Joining again** waits 1, 2, 4 and 8 seconds, then 15 between tries; the waits start over once a join has held a
  minute. Online, a wait that ends in a tab that has played no tick for a quarter of a second, a hidden tab, joins at
  the next tick it plays instead: joining by itself, it would spend a ticket, and take the room from the tab the
  player plays in. A tab that has never played joins when the wait ends, as the game plays no tick before its first
  welcome. Alone, the wait alone decides. The line goes once the room welcomes the player again.
- **By the game's own choice.** Changing commander, signing in to another account and being paid for a mission, which
  is as the transmat home begins, each leave the room and join it again at once. No room was lost, so the player reads
  nothing of it, unless the way back is lost too. A retry time given by the accounts still holds. The scheduled
  join takes the latest settings and file.
- **A quiet room.** A room that says nothing for 5 seconds, when it answers thirty times a second, is let go
  and joined again, as a network gone silent can leave a socket open long after. The 5 seconds start when the socket
  is opened, with the ticket in hand, so a socket that never answers is let go and tried again the same way. Each message
  moves the deadline forward by 5 seconds. If the check runs at least 100 ms late, the game gives queued replies
  one more second to arrive, online or alone. The next timer or frame checks that limit even if it too is late.
- **Stopped.** Where the table says the game stops, the page ends the game's thread and its sound under the line
  (`page/host.ts`), as no room plays that game any more and nothing played on would be kept. A page asked to reload
  for a new build it has already reloaded for stops the same way.
- **Sending.** Past 110 inputs sent with no word from the room, near two seconds' worth, the room is taken as lost and
  joined again: a run that cannot reach its room would part from it ([[Prediction]]). A shorter hiccup is caught up
  and costs the player nothing, as the room takes 120 inputs at once. The hello carries the run's settings:
  those the link was opened with, then each an options act set.
- **Out of step.** Where the room's run came out otherwise than the page's, the room closes the player and the link
  joins again at once (after the growing waits if it happens again soon); the page makes its run anew from the file
  the room loads. A shared mission keeps the warning for three seconds of visible play even if the welcome
  arrives before the next frame. A campaign failure takes priority. After two unsuccessful restarts, the
  transfer explains why play ended.
- **Reloading** for a new build happens once for each build, kept in the tab's session storage, so two builds that
  disagree never reload the page round and round; past that the player reads the line, and the page asks again a
  minute later, as the new page or its rooms may still be on their way. A page of the last build handed out meanwhile
  still finds its files, so it runs and can ask ([[Deploying]], step 8).

## Limits

- Three rooms at most, each over a connection of its own: the player's own; Sol Court while they walk it, or their
  Company's vessel while they are aboard, which says nothing to the player ([[The Shared City]], [[The Shared Vessel]]);
  and the room of the pads and the missions, which one in a Company keeps from the deck and the city too, and one in
  none asks once from the deck ([[The Shared Mission]]).
- A room lost before the first checkpoint puts the player back at the title, what they typed in the account form gone.
