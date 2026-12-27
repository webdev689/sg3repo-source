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
  - tools/install-flatc.sh
---
# Messages

Every message between a browser and its room, made from one definition both sides read, so they cannot drift apart.
A page built on another version is told at once, and reloads.

## How it works

- Two FlatBuffers schemas in `crates/protocol`, each with its own root and file identifier. `to_room.fbs` holds
  `ToRoom`: a `Hello` with the page's protocol, the one-time ticket the accounts gave the page to join that room (empty
  alone) and the run's settings (assist, story, steady, as bits); or `Inputs`: at most 8 inputs, the newest last, each
  its number, the page's run's fingerprint after it, and what is held (the move and turn, the tilt, the look's bearing
  and tilt, and sprint, aim, fire, interact, brake, mend and whether a look was given, as bits), and for any of them
  the acts it carries (the commands and the forms' entries), as JSON text of at most 256 bytes that must read as the
  mission's input; or, in a place players share, a `Walk`: when, where and which way the page has its commander,
  whether they walk, their look and the title they chose; or, with a Company at its pads, a `Say` (JSON) or its
  commander's newest `Turns` ([[The Shared Mission]]). The room's host redeems the ticket ([[The Server]]).
  `from_room.fbs` holds `FromRoom`: a `Welcome` with the room's protocol, the player's number, its tick rate, the file
  the run resumes (JSON, or none) and the seed; `Stepped`, the newest input the room's run was stepped with and its
  fingerprint after it ([[The Room]]); or `People`, everyone in a shared place, each with their player's number,
  callsign, username, Foundry, level, title and last `Walk` ([[The Shared City]]), and aboard a vessel its name,
  livery, Foundry, modules, planet, hangar and the coat inside it ([[The Shared Vessel]]); or, of a Company's mission,
  a `Rally` (JSON), its `Ground` or the `Frames` the room took.
- Numbers cross as the page's run reads them: one absent as 0, a zero below zero as zero.
- The handshake comes first in each union, and its protocol field first in its table, so a page of any version can
  still read it. Tests hold them there with no code flatc made: the room reads a hello kept as bytes, and a welcome's
  protocol is found by walking its tables by hand.
- `cargo xtask schema` makes the code with flatc into `generated/messages/rust` and `generated/messages/ts`, beside
  `version.rs` and `version.ts`, and for the page the rules' tick rate (`rules.ts`) ([[The Rules]]). Git does not hold
  them ([[Generated Files Stay Out of Git]]). The folder is made whole under another name and swapped in by rename, with
  a copy of each schema the Rust was made from and the digest of what the mission was built from (`mission.digest`).
  Without it, or when a schema no longer matches its copy or the mission's files their digest, the protocol crate's
  build stops and says to run the command.
- flatc's TypeScript is rewritten into what Node runs and the type check passes: each `enum` becomes the object
  TypeScript would make of it, with a type of its numbers, and each file starts `// @ts-nocheck`, as flatc's code
  leaves names unused. Its types still reach the code that imports it.
- flatc is pinned to one version, with its download's SHA-256, in `tools/install-flatc.sh`, and installed into
  `target/flatc/<version>/` on its first use. The flatbuffers crate and the page's npm package are pinned to the same
  version, and the command refuses a mismatch.
- **The protocol's version** is the first four bytes, big-endian, of a SHA-256 over the schemas as flatc compiles them,
  followed by the mission's agreement fingerprint (`crates/mission/agreed.txt`) and a digest of what the mission is
  built from: the Rust in `crates/mission/src`, `crates/roots/src`, `crates/rules/src` and `crates/company/src` but the
  tests' own files (`tests.rs`, `*_tests.rs`), `agreed.txt`, and `tools/stargrim/bulwark-poses.tsv` and
  `tools/stargrim/dorset-impact.tsv`, which the mission includes. So a Company's `Turns` and `Frames`, bytes to the
  schemas, are in it as `crates/company` writes them, and its `Say` and `Rally` as `shared/rooms/rally.ts` has them.
  The ground is in it by `client/src/mission/operations/ground-marks.tsv`, the marks of a place of each terrain and
  each landform, which a test holds the ground to: the room and the page each make the ground, so a page opened before
  it changed loads anew.
  The compiled form holds no comment and no layout, so a comment in a schema or a schema laid out afresh leaves the
  version as it was. Any other change to the compiled schemas moves it, a field renamed too, though the bytes that
  cross stay the same; so does any change to what the mission is built from, a comment too, as the agreement's one
  scripted flight does not reach all the mission does. A test holds that every file the mission's Rust includes is
  among them. The limits on what a message may hold (`MESSAGE_MOST`, the verifier's, and 8 inputs) are not in it: after
  a change to them, an older page whose message no longer fits is closed as sending too much or what the room cannot
  read, not as built on another version.
- **Reading a browser's message.** A message over `MESSAGE_MOST` (4 KiB) is refused before anything reads it: the host
  has already taken in every byte it was handed, and an honest message is at most 2,989 bytes: it may hold 8 inputs
  with 256 bytes of acts each, though the page sends one input each tick. The identifier is checked by hand; then the
  verifier holds the message to ten tables, three deep, and to the size of an honest message, so a ninth input is
  refused before a field is read.
- Sol Court's room is TypeScript, and reads a `Walk` with flatc's code, which has no verifier: it holds the message to
  512 bytes first, takes whatever throws as no message, and holds each number to its range. A mission's room reads a
  `Say` the same way, of 8,448 bytes at most, and holds what it says to its shape (`sayOf`).
- `browser.rs` is the page's side in Rust, so tests speak to a room as a page does; the page's own is
  `client/src/net/wire.ts` ([[The Connection]]).

## Limits

- The flatc installer is for Linux x86-64 only.
- The version's SHA-256 is taken by coreutils' `sha256sum`.
