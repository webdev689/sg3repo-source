---
type: system
status: live
code:
  - crates/room/src/lib.rs
  - crates/room/src/players.rs
  - crates/room/src/inputs.rs
  - crates/room/src/answers.rs
  - crates/room-wasm/src/lib.rs
  - crates/mission/src/run.rs
---
# The Room

The one authority over its players' runs of the mission ([[The Hollow Orbit's Parts]]). Each player plays a run of
their own, which their page steps too with the same inputs; the page tells the room its run's fingerprint after each
input, and where the room's came out otherwise, the room's counts. It steps at [[The Rules]]' tick, and trusts nothing
a player sends.

## How it works

- `room` is logic alone: no network, no clock, no messages. Its host lets players join and leave, hands it inputs,
  ticks it at the rules' rate and sends each player their answer ([[The Server]]).
- A player's number starts at 1 and is never given twice while the room lives. A room holds at most `PLAYERS_MOST`
  players, a placeholder. Online each player's run has a room of its own, as the intro is solo; where players see each
  other is a room of another kind ([[The Shared City]]).
- **Runs.** Each player holds a `mission::Run`, made at the title when they join from the file their account saved
  last (its JSON; text that is no file is none), the settings of their hello, and a seed the room draws for each run
  from its own seed (drawn from `crypto.getRandomValues` when it opens). Each input steps it a tick.
- **Disagreement.** An input whose fingerprint is not the room's run's after it marks the player disagreed, and their
  host lets them go to join again from the file ([[Prediction]]).
- **Saves.** Each file the run saves, practice never, comes out once (`take_kept`) for the host to keep.
- **Inputs** are numbered for each player and taken in order. One the room already has is passed over, and one that
  skips a number is refused. The numbers wrap past the largest.
- **Fair play.** Each tick steps a player's waiting inputs: at most `CATCH_UP` (3), and never more than the ticks
  since they joined plus `SLACK_TICKS` (6), so no one runs more than 6 ticks ahead of the clock. At most
  `WAITING_LIMIT` (120, two seconds) wait; past that the oldest are let go and counted as taken. Inputs that stand
  waiting past the slack for `STANDING_TICKS` (two seconds) are let go down to it the same way, so a page whose clock
  runs fast never lags the room by more than that for good. An input let go costs the player what they played since
  their last save: the room's run never takes it, so it parts from the page's, the room closes the player as
  disagreed, and the page joins again from the file. A page holds back a tick as the room's answers show its inputs
  waiting ([[Prediction]]), so one whose clock runs fast keeps to the room's.
- **A host that falls behind** runs a few ticks at once and tells the room the rest it lets go (`let_go`): the clock
  moves on without stepping anyone, so the inputs pages made meanwhile are caught up, not left waiting. Until a
  player's next input comes, the ticks let go count toward no stall of theirs.
- **A network that holds inputs back** for up to two seconds lets them all through after, 3 a tick, and the runs stay
  together. A player `STALL_TICKS` (120, two seconds) behind with no input to take has a tick of theirs spent each
  tick, without stepping their run, as a step their page never made would part the two; so at most two seconds of
  time away is ever spent as speed, once, in a run that is the player's alone. When their inputs come again after
  that, `resumed` gives back at most twice the slack.
- **Answers.** Every `ANSWER_EVERY` (2) ticks, 30 a second while the rules step 60, each player is told the newest
  input their run was stepped with and its fingerprint after it.
- A tick runs in a fixed order, listed on `Room::tick`, and each content system takes its own place in that list.

## Through WebAssembly

`room-wasm` holds one room for each instance and imports nothing. It exports `reserve`, `release`, `room_open` (with
the room's seed), `room_join` (with the hello's settings and the account's file; the player's number, 0 back when
full), `room_leave`, `room_let_go`, `room_input`, `room_received` (the number of a player's last input received),
`room_tick` (1 when answers are due), `room_stepped_for`, `room_disagreed`, `room_kept`, `room_welcome` and
`room_layout` (the protocol, the most bytes a message may have, and how many times a second the host ticks it).
The same module holds the mission a Company flies, for the room of its pads ([[The Shared Mission]]): `company_open`,
`company_hear`, `company_received`, `company_leave`, `company_tick`, `company_news`, `company_piece`, `company_result`
and `company_ended`. `room_input` answers with a number:

| Number | Answer |
|---|---|
| 0 | Taken |
| 1 | Not a message to a room, or more than 8 inputs |
| 2 | Out of order: an input skipped one |
| 3 | No such player, or no room open |
| 4 | Too big: over the most bytes a message may have |
| 5 | Refused: a hello in another protocol |

Its tests drive two browsers through the door, each playing their own run through the forms and into play, and hold
each answer's fingerprint to the native run's and the kept file to the page's last save. A page's test holds the
page's `mission.wasm` to the room's run over the link's own messages ([[Prediction]]).

## Limits

- No lag compensation, and each run is its player's alone. The places players share are rooms of their own, with no run
  ([[The Shared City]]) or with one run for all ([[The Shared Mission]]).
- `PLAYERS_MOST` is a placeholder.
- A network that holds a page's inputs back for more than two seconds while the page plays on parts the runs, and the
  page joins again from its last save.
