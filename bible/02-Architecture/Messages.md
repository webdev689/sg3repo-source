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
  (empty alone), or `Inputs`, at most 8, the newest last, each holding the walker's controls (forward, sideways and
  the look's bearing, and whether the run, the crouch and the jump are held) and combat's: the look's tilt, what is
  asked of the weapons, and the swing, fire, aim and reload buttons as bits; or a `Dress`, what the player wears as
  their page writes it, sent once welcomed and whenever it changes. The room's host redeems the ticket
  ([[The Server]]). `from_room.fbs` holds `FromRoom`: a `Welcome` with the room's protocol, the player's number and
  its rates, or a `Snapshot`, which carries everyone else's dress shown since its base as `Dressed`, each as their
  page wrote it ([[The Room]]).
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
- **The protocol's version** is the first four bytes, big-endian, of a SHA-256 over the schemas as flatc compiles
  them, followed by the walker's agreement fingerprint and a fingerprint of the course and its start. The compiled
  form holds no comment and no layout, so a comment or a schema laid out afresh leaves the version as it was. Any
  other change to the compiled schemas moves it, a field renamed too, though the bytes that cross stay the same; so
  does a change to what the walker does that its agreement meets, and any change to the course. The limits on what a
  message may hold (`MESSAGE_MOST`, the verifier's, and the 8 inputs a page sends at most) are not in it: after a
  change to them, an older page whose message no longer fits is closed as sending too much or what the room cannot
  read, not as built on another version.
- **Reading a browser's message.** A message over `MESSAGE_MOST` (1 KiB) is refused before anything reads it: the host
  has already taken in every byte it was handed, and an honest message is about 430. The identifier is checked by
  hand; then the verifier holds the message to two tables, two deep, and to the size of an honest message of 8
  inputs, so a ninth input is refused before a field is read. The longest dress the room takes fits well within it.
- `browser.rs` is the page's side in Rust, so tests speak to a room as a page does; the page's own is
  `client/src/net/wire.ts` ([[The Connection]]).

## Limits

- The flatc installer is for Linux x86-64 only.
- The version's SHA-256 is taken by coreutils' `sha256sum`.
