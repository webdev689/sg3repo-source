---
type: system
status: live
code:
  - crates/protocol/to_room.fbs
  - crates/protocol/from_room.fbs
  - crates/protocol/build.rs
  - crates/protocol/src/lib.rs
  - crates/protocol/src/to_room.rs
  - crates/protocol/src/from_room.rs
  - crates/protocol/src/browser.rs
  - crates/xtask/src/schema.rs
  - crates/xtask/src/flatc.rs
  - crates/xtask/src/protocol_version.rs
  - crates/xtask/src/walker_ts.rs
  - tools/install-flatc.sh
---
# Messages

Every message between a browser and its room, made from one definition both sides read, so they cannot drift apart.
A page built on another version is told at once, and reloads.

## How it works

- Two FlatBuffers schemas in `crates/protocol`, each with its own root and file identifier. `to_room.fbs` holds
  `ToRoom`: a `Hello` with the page's protocol and the one-time ticket the accounts gave the page to join that room
  (empty alone), and whether the player joins in a ship; or `Inputs`, at most 8, the newest last, each holding the
  walker's controls (forward, sideways and the look's bearing, and whether the run, the crouch and the jump are held)
  and combat's: the look's tilt, what is asked of the weapons, and the swing, fire, aim and reload buttons as bits; or,
  in their own vector, a ship's (`ShipInput`): its six axes and the boost, gear and each weapon's trigger as bits,
  the vector a page does not use left out; or a `Dress`, what the player wears as
  their page writes it, sent once welcomed and whenever it changes. The room's host redeems the ticket
  ([[The Server]]). `from_room.fbs` holds `FromRoom`: a `Welcome` with the room's protocol, the player's number and
  its rates, or a `Snapshot`, which carries everyone else's dress shown since its base as `Dressed`, each as their
  page wrote it, the others' crafts as `Flying`, and a pilot's own world ([[The Room]]).
- A ship crosses as the flight holds it, exact: another's craft as its 31 numbers, and the player's own world as its
  numbers up to its hits, what each step draws anew. Built on a snapshot that held it, a craft or a world sends only
  the numbers that changed since, with a bit set for each in `changed` (`world_changed`), the first number's the
  lowest bit of the first byte, as No Shores packs a `Seen`. A craft or a world of another length, bits that are not
  as many as its numbers or reach past its end, or a number that is not finite, makes the snapshot one a browser does
  not read; the flight refuses the rest of what no step makes as the page steps it ([[Flight]]).
- A snapshot's fighter is the walker's body and combat's arms, exact: where the body stands, its speed, the way it
  faces, its mode, whether it is crouched, the ticks it has settled and its way over a lip; the look's bearing and
  tilt, the hands, the swing, the rifle and the aim. What a fighter reads as (its pose, progress, speed along the
  ground and eye, and what its tick did) is never sent: the page's combat works it out ([[The Walker]], [[Combat]]).
  A body in no mode the walker has, or with a number that is not finite, makes the snapshot one a browser does not
  read; arms that are none combat can hold are refused as the page fills them.
- The handshake comes first in each union, and its protocol field first in its table, so a page of any version can
  still read it. Tests hold them there with no code flatc made: the room reads a hello kept as bytes, and a welcome's
  protocol is found by walking its tables by hand.
- `cargo xtask schema` makes the code with flatc into `generated/messages/rust` and `generated/messages/ts`, beside
  `version.rs` and `version.ts`, and for the page the rules' tick rate (`rules.ts`), the walker's and the flight's
  layouts and agreements, and the course the room steps walkers on (`walkerCourse.ts`), every number written to read
  back to its bits ([[The Rules]], [[The Walker]], [[Flight]]). Git does not hold them
  ([[Generated Files Stay Out of Git]]). The folder is made whole under another name and swapped in by rename, with a
  copy of each schema the Rust was made from, of the walker's `agreed.txt` and of its course. Without it, or when one
  of them no longer matches its copy, the protocol crate's build stops and says to run the command.
- flatc's TypeScript is rewritten into what Node runs and the type check passes: each `enum` becomes the object
  TypeScript would make of it, with a type of its numbers, and each file starts `// @ts-nocheck`, as flatc's code
  leaves names unused. Its types still reach the code that imports it.
- flatc is pinned to one version, with its download's SHA-256, in `tools/install-flatc.sh`, and installed into
  `target/flatc/<version>/` on its first use. The flatbuffers crate and the page's npm package are pinned to the same
  version, and the command refuses a mismatch.
- **The protocol's version** is the first four bytes, big-endian, of a SHA-256 over the schemas as flatc compiles them,
  followed by the walker's, combat's and the flight's agreement fingerprints and a fingerprint of the course and its
  start. The compiled form holds no comment and no layout, so a comment or a schema laid out afresh leaves the version
  as it was. Any other change to the compiled schemas moves it, a field renamed too, though the bytes that cross stay
  the same; so does a change to what the walker, combat or the flight does that its agreement meets, and any change to
  the course. The limits on what a message may hold (`MESSAGE_MOST`, the verifier's, and the 8 inputs a page sends at
  most) are not in it: after a change to them, an older page whose message no longer fits is closed as sending too much
  or what the room cannot read, not as built on another version.
- **Reading a browser's message.** A message over `MESSAGE_MOST` (1 KiB) is refused before anything reads it: the host
  has already taken in every byte it was handed, and an honest message is at most 624, 8 of a ship's inputs (8 of a
  walker's take 496). The identifier is checked by hand; then the verifier holds the message to two tables, two deep,
  and to the size of an honest message of 8 ship inputs, so a ninth is refused before a field is read; a walker's
  are smaller, so their count refuses a ninth of theirs, before any is read. The longest dress the room takes fits
  well within it.
- **A snapshot's size.** A pilot's first snapshot carries their world whole, about 4.2 KB; with 15 others' crafts
  beside it, the most a room holds, about 8.2 KB. Built on one their page holds, it carries what changed: flying
  steadily, about 6 KB a second alone and 26 KB beside 15 others; firing and turning, 23 and 68 KB, at 30 a second.
- `browser.rs` is the page's side in Rust, so tests speak to a room as a page does; the page's own is
  `client/src/net/wire.ts` ([[The Connection]]).

## Limits

- The flatc installer is for Linux x86-64 only.
- The version's SHA-256 is taken by coreutils' `sha256sum`.
