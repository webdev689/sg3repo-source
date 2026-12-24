---
type: pick
status: ported
area: tooling
from:
  - tools/words.mjs
  - tools/words/
  - tools/words.test.mjs
commit: 2340a9c554595db03ebe50bafe4c38b51cdfcaba
---
# The Words Editor

No Shores' page where the owner edits every word a player reads, ported at the owner's ask
([[The Owner Edits the Game's Text on a Text Board]]). How to run it: [[Using the Text Board]].

## What comes over

- Every line on one page, by where it shows, with what it is, the laws' warnings as it is typed and its values kept.
- One edit for the same words in several places, lines marked as read, and edits whose words are gone from the game.
- The script that writes the edits in the code, and lists the files that still say the old words.

## What is better

- It reads the lines with the check's own reader and laws ([[The Text Checks]]), so the page and the check agree.
- A place is written only where the code then reads back as asked, and the file's other lines as they were.
- It shows who says a line and in how many seconds, warns of one too long for them, and takes a note to Claude.

## What stays behind

- The Reddit app's words and the content's JSON, which Stargrim has none of.
- Rewriting the tests that quote a line: the script names them, as the same word may be a test's own.
- The Copy edits button: the database holds them.
