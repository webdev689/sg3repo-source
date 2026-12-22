---
type: rule
status: in force
---
# Plain Text

Text is easily explained. A player reads a line once and knows what it means. Nothing reads as AI text: no stock
phrases, no flourish, no words that sound weighty and say little. Nothing is bloat: a line that adds nothing goes.

Every line a player reads, wherever it is written, keeps the law:

1. One word per thing, as [[Terms]] lists it.
2. Anything that runs the game uses the word players bring from other games: reset, matchmaking, solo, respawn,
   leaderboard, cooldown.
3. Made-up words are names only (a place, a foe, a mode), never a verb or a button.
4. Every made-up name has a glossary line.
5. A button or label is 3 words at most, a heading 6, a message one sentence of 12 or fewer, a hover line 25, any
   other line 40, with no sentence over 25.
6. No how-to text where a highlight can show it.
7. A refusal says what is blocking and what to do, with no "sorry", "please" or "!".
8. A button says where it goes.
9. A simple reading level: seven to nine years of school.
10. No line in all capitals; a label of one or two words may be.
11. The law covers every line a player reads: content, the client's code and the server's.

[[Dialogue]] and [[Patch Notes]] hold to more.

## Why

The owner set it for No Shores and brought it over ([[No Shores' Laws on Text Come Over to Stargrim]]).

## How it is checked

`tools/words/textLaws.test.ts`, a step of `cargo xtask check` ([[Running the Checks]]), refuses what a machine can read:
rules 1, 5 and 10, a dash or stock padding, and a message that says "sorry", "please" or "!". It takes a line's kind
from the code that shows it, so a label drawn on the canvas counts as any other line. Review holds the rest at each
pull request: whether a line is plain, true and needed.
