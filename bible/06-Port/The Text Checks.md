---
type: pick
status: ported
area: tooling
from:
  - crates/xtask/src/checks/plain_text.rs
  - crates/xtask/src/checks/dialogue.rs
  - tools/words.mjs
  - tools/words/
  - tools/wordsLaw.test.mjs
commit: 2340a9c554595db03ebe50bafe4c38b51cdfcaba
---
# The Text Checks

No Shores' checks that hold every line a player reads or hears to its laws ([[The Laws on Text]],
[[Every Line in the Game Keeps the Laws on Text]]).

## What comes over

- A reader of the game's lines, from the scripts by the compiler's own parse and from the rules' Rust, with each line's
  kind.
- The laws a machine can read: each kind's most words, a sentence's, a message's one sentence and what it never says,
  the [[Terms]] table, capitals, dashes, an ellipsis in speech, and padding.
- Their test cases.

## What is better

- One reader and one check in `tools/words/`, run as a test: No Shores reads the words in Node, writes them out, and
  checks them in Rust twice.
- It reads the words inside markup, where most of Stargrim's menus are. No Shores' reader skips any string with a tag.
- It reads the website, the launcher, the Discord bot and its panel too, each paragraph and list point as its own line.

## What stays behind

- The words editor, the owner's page for editing every line in place: a pick of its own ([[The Words Editor]]).
- The checks on No Shores' talk files: a turn's two lines and a scene's eight. Stargrim's lines are timed in code, so
  review holds those.
