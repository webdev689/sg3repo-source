---
type: system
status: live
code:
  - crates/room/src/lib.rs
  - crates/room/src/players.rs
  - crates/room/src/inputs.rs
  - crates/room/src/snapshots.rs
  - crates/room/src/dresses.rs
  - crates/room-wasm/src/lib.rs
  - crates/walker/src/course.rs
  - crates/combat/src/lib.rs
  - crates/flight/src/lib.rs
---
# The Room

The one authority over a shared space: players join a room, send it their inputs, and are sent what it holds after
each tick. It steps every player on foot, their body by [[The Walker]] and their weapons and look by [[Combat]], and
every player in a ship, with its practice drones and its shots, by the [[Flight]], at [[The Rules]]' tick, and trusts
nothing a player sends. One room holds both, as No Shores' room holds players ashore and ships at sea.

## How it works

- `room` is logic alone: no network, no clock, no messages. Its host lets players join and leave, hands it inputs,
  ticks it at the rules' rate and sends each player the snapshot built for them ([[The Server]]).
- A player's number starts at 1 and is never given twice while the room lives. A room holds at most `PLAYERS_MOST`
  players, a placeholder until the owner sets it.
- **Fighters.** Each player holds a fighter: a walker's body, standing at the start of the testground's course
  (`walker::course`) when they join, and its arms, empty-handed. Each input steps it with `combat::step` on that
  course. A step whose next body would not be finite leaves the body as it was, and the input is taken all the same:
  the controls come from a player's machine. Where the room steps a player is where it will ask who their blow or shot
  reaches; until the owner answers [[What a Blow or a Shot Can Hit]], it reaches no one.
- **Ships.** A player whose page's hello says they fly joins in a ship (`Room::join_flying`): a whole flight world, the
  craft parked where `flight::start` parks it before its own practice drones. Each input steps that world with
  `flight::step`, which moves the craft, flies its bolts and missiles and judges what they and the phaser strike among
  that player's drones, as a ship hits only its own ([[What a Blow or a Shot Can Hit]]). A step whose next world would
  not be all finite leaves it as it was. Controls for what a player does not ride are refused (`Refused::NotTheirs`);
  a stalled ship is stepped holding nothing, as a stalled fighter is.
- **Inputs** are numbered for each player and taken in order. One the room already has is passed over, so a page may
  send its recent inputs again on a lossy link; one that skips a number is refused. The numbers wrap past the largest.
- **Fair play.** Each tick steps a player's waiting inputs: at most `CATCH_UP` (3), and never more than the ticks
  since they joined plus `SLACK_TICKS` (6), so no one runs more than 6 ticks ahead of the clock. At most
  `WAITING_LIMIT` (30) wait; past that the oldest are let go and counted as taken. Inputs that stand waiting past the
  slack for `STANDING_TICKS` (two seconds) are let go down to it the same way, so a page whose clock runs fast, or
  whose inputs a host's stall left standing, never lags the room by more than that for good.
- **A host that falls behind** runs a few ticks at once and tells the room the rest it lets go (`let_go`): the clock
  moves on without stepping anyone, so the inputs pages made meanwhile are caught up, not left waiting. Those inputs
  often come only after the host's late timer has run its ticks, so until a player's next input comes, the ticks let
  go count toward no stall of theirs and are not taken as spent. Whichever comes first, the late ticks or the inputs,
  a page that played on through the stall is stepped without control for none of it and has no input left standing.
- **Time away is not banked.** Ticks a player leaves unspent while no input comes are theirs to catch up with only
  while inputs wait: once none is left waiting, those ticks count as spent. A burst right after a pause is caught up,
  as many as the ticks left unspent and the slack; once the player has played on until none waited, a burst is taken
  as from one who never stopped. A player `STALL_TICKS` (24) behind with no input to take is stepped each tick with
  no control held, so nothing they were doing outlasts its time. When their inputs come again, `resumed` gives back
  at most twice the slack, room for the 18 a page plays at once after a stall, and no more.
- **Right after a stall** a body moves up to `CATCH_UP` (3) times as far in a tick as one input moves it, for a moment,
  as the inputs its page made meanwhile are taken 3 a tick: after its page's stall of up to `STALL_TICKS`, until the
  stall's inputs are taken; after a longer one, until at most 18 more than one a tick are; after the host's stall,
  until as many more than one a tick are as the ticks it let go and the slack. A page that played on through the
  host's stall has at most `WAITING_LIMIT` (30) waiting; one that held inputs back may send the rest later. It never
  runs more than `SLACK_TICKS` ahead of the clock.
- **Dress** (`dresses.rs`). Each player's page sends what they wear as text it writes itself, and the room passes it
  on to everyone else as written, reading none of it, so new pieces of dress need no new room. It refuses a dress
  that is empty, past `DRESS_MOST` (256) bytes or not of printable ASCII. A dress is shown at the next tick, then at
  most once every `DRESS_EVERY` (60) ticks, a second; a change sooner waits its turn, and the last sent is the one
  shown.
- **Snapshots.** The room keeps the last two seconds of ticks and builds each player's snapshot on the newest their
  page holds, named by the input: the fighters that changed since then, each number's bits compared up to what they
  read as, their own always; the others' crafts that changed since, every number's bits compared, each only its
  numbers that changed; the players gone since; everyone else's dress shown since; and, for a player who flies, their
  own world but for its hits, every snapshot, as the page checks its prediction against all of it: whole, or only its
  numbers that changed since the world kept with that tick. Worlds are kept only with the ticks a snapshot goes out
  on, as only those can be a page's.
  When that tick is not kept, the snapshot holds every fighter and every dress, so a player who joins hears every dress
  in their first snapshot, and the welcome carries none. Snapshots go out every `SNAPSHOT_EVERY` (2) ticks, 30 a
  second, while the rules step 60.
- Who sees whom is decided in one place, `view`; for now everyone sees everyone.
- A tick runs in a fixed order, listed on `Room::tick`, and each content system takes its own place in that list.

## Through WebAssembly

`room-wasm` holds one room for each instance and imports nothing. It exports `reserve`, `release`, `room_open`,
`room_join` (1 to join in a ship, else on foot; 0 back when full), `room_leave`, `room_input`, `room_received` (the
number of a player's last input received, which moves only as one the room had not had comes), `room_tick` (1 when
snapshots are due), `room_let_go`, `room_snapshot_for`, `room_welcome` and `room_layout` (the protocol, the most bytes a
message may have, and how many times a second the host ticks it).
`room_input` answers with a number:

| Number | Answer |
|---|---|
| 0 | Taken |
| 1 | Not a message to a room, more than 8 inputs, controls for what the player does not ride, or a dress the room refuses |
| 2 | Out of order: an input skipped one |
| 3 | No such player, or no room open |
| 4 | Too big: over the most bytes a message may have |
| 5 | Refused: a hello in another protocol |

Its tests drive two players through the door and check that each page's prediction equals its fighter in the room's
snapshots, to the bit, and a pilot's that its world does, striking its drones. A page's test drives combat's agreement
through the door, as the page's own messages, from the course's start, and holds each snapshot to the page's combat
stepping the same controls ([[Combat]]); another flies a ship and a wing beside it through every weapon, each
snapshot built on the one before, and holds the world and the wing's craft, laid over those held, to the page's
flight stepping the same controls, to the bit ([[Flight]]).

## Limits

- No lag compensation: the room does not wind time back to judge what a player saw, and keeps nothing for it. Holding
  a player's inputs is not built either. Each is built when a system needs it.
- `PLAYERS_MOST` is a placeholder.
- Every room steps fighters on the one course, the testground's.
