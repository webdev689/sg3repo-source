---
type: system
status: live
code:
  - server/rooms/wrangler.jsonc
  - server/rooms/worker.ts
  - server/rooms/front.ts#front
  - server/rooms/roomObject.ts#RoomObject
  - server/rooms/wasm.d.ts
  - shared/rooms/roomHost.ts#RoomHost
  - shared/rooms/roomDoor.ts#openRoomDoor
  - shared/rooms/closes.ts#CLOSES
  - shared/rooms/hello.ts#readHello
  - shared/rooms/tokenBucket.ts#TokenBucket
  - shared/rooms/clock.ts#realClock
  - shared/rooms/portSocket.ts#portSocket
  - shared/rooms/roomNames.ts#runRoom
  - server/rooms/court.ts#openCourtDoor
  - shared/rooms/clockForTests.ts#HandClock
  - shared/rooms/pageForTests.ts
  - shared/rooms/hostForTests.ts
  - shared/rooms/missionForTests.ts
  - shared/rooms/roomWasmForTests.ts
  - shared/nodeWebAssembly.d.ts
  - client/src/room/roomWorker.ts
  - client/src/room/soloRoom.ts#hostAlone
---
# The Server

The rooms online. A Cloudflare Worker turns away each join no room would take, and a Durable Object for each room
hosts [[The Room]] for whoever joins it. The room a player plays alone is hosted by the same code on a thread of its
own, and speaks the same bytes. Ported from No Shores ([[The Rooms Server]]).

## How it works

- **The Worker** (`server/rooms/worker.ts`, `front.ts`) answers `/health` with `{ ok, commit, build, protocol }`
  (the build is what a deploy knows its rooms by, [[Deploying]]), and decides each join of
  `/room/<name>?v=<protocol>` before any room's object is made:

| A join | Its answer |
|---|---|
| Not a WebSocket | 426 |
| From a page not allowed | 403: only the origins in `PAGES`, apart by spaces, or with none, the loopback address's, as the accounts allow ([[Accounts]]) |
| Built on another protocol | Taken and closed: the game was updated |
| To a room that does not exist | Taken and closed: no such room |
| Past 20 a minute from one address (an IPv6 address by its /64), counted by Cloudflare's rate limit binding `JOINS`, or then past 60 from one network (an IPv6 address by its /48), counted by `NETWORK_JOINS`; joins of the city, a vessel and a Company's mission are counted together, apart from joins of a player's own rooms | Taken and closed: too many joins from the network |
| Any other | Sent to the room's object, one for each name |

- A page never reads a refused upgrade's status, so a refusal the page acts on is taken and closed with its reason.
- **Which rooms exist** (`shared/rooms/roomNames.ts`), as the owner set them
  ([[The Intro Is Solo, Sol Court Holds 16, and Missions and a Vessel Hold Four]]):
  - `run-<account>`: a player's own, where they play their run alone. The accounts name it in the ticket they give for
    `run`, and give no ticket to another account's, so any number of players play at once.
  - `court`: Sol Court, which up to 16 share. The Worker sends the join to its first copy with a place
    ([[The Shared City]]).
  - `vessel-<Company>`: the leader's vessel, which up to four of a Company share. The accounts name it in the ticket
    they give a member for `vessel` ([[The Shared Vessel]]).
  - `mission-<Company>`: the pads and the mission of a Company, its own four at most, by a ticket for `mission` given
    the same way ([[The Shared Mission]]).
  - `solo-<account>`: the same for a player in no Company, whose ticket for `mission` names it.
- **A room's object** (`roomObject.ts`) is a Durable Object on SQLite, declared by `exports` in `wrangler.jsonc`. It
  holds the room in its memory alone and keeps nothing in storage. Its WebAssembly is made at the first join. Sockets
  are accepted the standard way, not to hibernate: a room ticks while anyone plays, which keeps it awake, and with no
  one in it there is no socket to keep. The accounts read one thing of it, what a player's mission is (`radioMission`),
  for the questions in their Company's chat ([[Friends and Companies]]). Nothing outside Cloudflare reaches that.
- **The host** (`shared/rooms/roomHost.ts`) is the same online and alone. It is handed each socket (to send to and to
  close), a clock, and how a ticket signs in:
  - A socket says hello first, within 5 seconds: the page's protocol, a one-time ticket and the run's settings
    ([[Messages]]). The host redeems the ticket through the accounts' `ForRooms.redeem` for the account
    and its commander's slot ([[Accounts]]), waits for the account's pending keeps, and loads that commander's newest
    file through `ForRooms.loadSave(account, savedGame(slot))` (one that fails closes as sign-in not answering,
    logged); only then does the player join the room with it and the hello's settings, and get the welcome. The 5
    seconds cover the sign-in and the load.
  - Each file the room's run saves is kept with `ForRooms.keepSave`, one account's keeps one at a time and never in
    the tick, each at least 3 seconds after the last, as a page can have its run save on every tick; as its player
    leaves or joins again, the newest is kept at once. One that fails is logged and tried again, after waits of 1, 2
    and then 4 seconds, for some two minutes, also once the player has left; a newer file of that commander takes its
    place, and a join waits for it. One the accounts refuse is logged and let go. Play goes on throughout.
  - One account plays once in a room: a join from another tab closes the older socket.
  - One network (an IPv6 address by its /48) plays in at most 4 places in a room, a placeholder, so no one network
    fills a room's places ([[Players Who Share a Connection]]). The city's next copy is asked before a join gets that
    far ([[The Shared City]]). The places are judged once a player is signed in, on
    the network's players then: a player who already plays in the room, from another tab or over a link that dropped
    unseen, takes their own place back and holds no more, and their older socket goes only once the newer may play.
  - One network also holds at most 8 sockets in a room that do not play yet, waiting to say hello or being signed in:
    twice its places, as each page joins on one socket at a time, so every player on it can join at once, and the
    accounts are asked few sign-ins at once by one network. They are counted in a map as they come, play and go, so
    an open scans no other socket.
  - A room holds at most 64 sockets, however many networks open them, as every answer goes to every socket that plays.
  - Every message is held to the room's most bytes before anything reads it (4 KiB for a run, 512 bytes for the city or
    a vessel, 8,448 for the pads and the mission, whose word names a commander's crew), and to a token bucket for each
    socket: 120 a second, 120 at once, so no second takes more than 240. A page sends 60. The runtime holds a whole
    message before the room reads its size (locally up to 32 MiB, past which it closes the socket itself); what a very
    large one costs a room on Cloudflare is not yet measured live.
  - While anyone plays, the room ticks at its rules' rate. A late timer catches up whole, up to 6 ticks a fire, a tenth
    of a second; past that the time is let go, so a long stall is not run in one burst that makes the next fire late
    too. The room's clock moves on over the time let go unstepped (`room_let_go`), so the inputs pages made meanwhile
    are caught up rather than left waiting; a mission of one, which steps only for its commander's turns, is given that
    time to take them in. Answers go out once after a fire's ticks, when due. With no one playing it stops ticking.
  - An input the room does not take closes its socket with the reason.
  - Online, a player is let go as away once they fall 30 seconds behind in new inputs, a placeholder
    ([[How Long a Player Can Be Away]]), or ten minutes in the room of a mission of their own
    ([[The Shared Mission]]): each input the room had not had buys them two ticks, up to that long ahead,
    and a player who just joined starts with all of it. A page sends a new input each tick it plays, at any frame
    rate, so one that keeps up with half of them, losing frames or bunched by its link, is kept. A page that stopped
    (a hidden tab, a closed lid) is let go that long after its last input, and a socket kept open without playing
    (the same inputs again, empty ones, hellos, or a new one now and then) about that long after it last played, so
    neither keeps a place. It is checked as answers go out, from the number of the player's last input the room
    received (`room_received`). Alone no place is shared, and the player is never let go.
  - A call into the room that throws, a WebAssembly trap, is logged once, closes every socket as failed and tells
    whoever hosts it to start over: online the object resets itself (`ctx.abort`); alone the worker closes. The host
    calls into it no more, so a join under way when it failed stops there.
- **The room's door** (`shared/rooms/roomDoor.ts`) checks the module's exports, names and kinds, against the room's
  as it loads, and reads the protocol, the most bytes and the tick rate from `room_layout`. It lends the room bytes
  through `reserve` and gives them back in `finally`, and reads the memory afresh for each call, as it may grow. The
  room's answers are numbered once there, and a test holds each to the room's own.
- **The closes** are one table, `CLOSES` in `shared/rooms/closes.ts`; each reason is what the player reads
  ([[Plain Text]]):

| Code | When | The player reads |
|---|---|---|
| 1000 | They left | You left the room. |
| 1008 | A message that is not one | The room could not read the game: reload the page. |
| 1008 | Inputs out of order, or a message while signing in | The game’s moves came out of order: reload the page. |
| 1008 | Over its token bucket | The game sent too much too fast: reload the page. |
| 1009 | A message over the most bytes | The game sent too much at once: reload the page. |
| 1011 | The room failed | The room stopped working: join again. |
| 1013 | The room is full | The room is full: try again soon. |
| 1013 | Its network plays in 4 places in the room already, or holds 8 sockets in it that do not play yet, or 20 joined from its address in a minute, or 60 from its network | Too many joins from your network: try again soon. |
| 1013 | The accounts did not answer, or not within the 5 seconds to say hello; logged | Sign-in is not answering: try again soon. |
| 4001 | The account joined from another tab | You joined from another tab: reload this page to play here. |
| 4002 | Built on another protocol | The game was updated: reload the page. |
| 4003 | No hello in 5 seconds, or a ticket that signs in no one | The room could not check your sign-in: join again. |
| 4004 | No such room | There is no such room: reload the page. |
| 4005 | Online, a player fell 30 seconds behind in new inputs, one every two ticks, or ten minutes in a mission of their own | You were away too long: play to join again. |
| 4006 | Alone, the room's thread or its WebAssembly did not load | The game failed to load: check your connection, then reload. |
| 4007 | The room's run came out otherwise than the page's ([[Prediction]]) | Your game fell out of step with the room: joining again. |

- **Alone** (`client/src/room/`): the game's thread starts `roomWorker.ts` for each join and hands it one end of a
  channel ([[The Connection]]). The
  worker hosts one room over it through the same host, with no sign-in, and ticks itself, off the game's frames. Bytes
  on the channel are a socket's messages; a `{ code, reason }` is a close. The worker is handed the file the game's
  store keeps for the commander chosen ([[The Commander Slots]]), and posts each file the room keeps back as `{ kept }`.
- **The shared code** sits in `shared/`, which both sides import and which imports neither
  ([[Shared Code Imports Neither Side]]).
- **Tests** run the real `room.wasm` on a clock moved by hand: joins with files, inputs and answers, saves kept, the
  catch-up, a disagreement, a slow keep before a rejoin, load and keep failures, each refusal and a trap; the Worker's
  decisions; joins with the accounts' real tickets; and the room alone over a channel.
- `npm run rooms` serves the rooms on `http://127.0.0.1:8787`, beside `npm run accounts`, whose tickets they redeem
  ([[Building and Testing]]).

## Limits

- An orbit needs no room ([[The Shared Orbit]]).
- A room keeps nothing: a deploy or a reset empties it, and its players join again.
- Cloudflare counts joins in each of its locations apart, so the 20 and the 60 a minute are near, not exact; the 4
  places and 8 sockets a network holds in each room hold whatever the location.
- Players who share one connection, as at a home, a school or an office, share its 4 places in a room
  ([[Players Who Share a Connection]]).
- **Cloudflare charges a room's object for each second it is awake**, and the bot's Gateway object is awake all day. The
  owner has said the account is on the paid plan; the free one would pay for about 9 hours of play a day, all players'
  added up.
- Each push to main that changes what the rooms are built of deploys them, with `PAGES` set to the game's pages; any
  other leaves them up ([[Deploying]]).
- What one very large message costs a live room before it is refused is not measured.
