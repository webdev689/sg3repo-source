---
type: procedure
code:
  - tools/words/board/areas.ts
  - tools/words/board/board.ts
  - tools/words/board/build.ts
  - tools/words/board/edits.ts
  - tools/words/board/lines.ts
  - tools/words/board/story.ts
  - tools/words/board/take.ts
---
# Using the Text Board

The owner edits the words of the game on a private page on claude.ai, "Stargrim text board"
([[The Owner Edits the Game's Text on a Text Board]]), and Claude puts what was saved in the game.

## The page

- **Every line a player reads or hears**, as `gameWords.ts` reads it for [[Running the Checks]], by the part of the game
  it is met in and its section there (`areas.ts`): who says it, in how many seconds, what it is and what fills it in.
  Each part lists the same words once, and a picker goes to one section. Names only the code reads are left out
  (`lines.ts`), and so are the planets' and regions' names, which are made from the war's own codes.
- **What no player can meet is left out too**: the visor's receipts, which nobody hears, and the words of `unmet.ts`,
  which the code keeps for a check, a part's name or something the game does not give yet. Text the game no longer uses
  is deleted from the code instead.
- The Discord bot's messages are edited in its own panel ([[The Discord Bot]]), and words painted into art, films and
  pictures are not text.
- **The mission's dialogue is in the order it plays**, moment by moment (`story.ts`), with what must be so for a
  player to hear a line. A test refuses a new line of the mission with no place there. The rest is in the code's order.
- **A line saves as it is typed**, with what it breaks of [[Plain Text]], [[Dialogue]] and [[Terms]], a value it loses
  and a time it will not fit. None of it stops a save. The same words in several places are one edit.
- **A line the owner has opened counts as read**, and a filter shows only the rest, so a pass can stop and go on later.
- **Its database** holds `edits/<id>`, `{ id, was, to, note }`, and `read/<part>`, the ids read there. An id is made
  from a line's words, so it lasts while they do. An edit whose words the game no longer says stays under Your edits.

## Building it

`node tools/words/board/build.ts <page folder>` makes the folder to send to claude.ai. It names each new file that has
no section yet, which a test refuses too: give it one in `areas.ts` first. The page declares `db`. Republish it once
edits are in, and before the owner's next pass where other changes moved the game's words. For the words of a pull
request that is not in yet, build from a local merge with its branch, which stays unpushed, and take their edits in
once it is.

## Taking the edits in

1. List `edits` from the page's database to a file.
2. `node tools/words/board/take.ts <file>` writes each edit in every place that says its words, where the code then
   reads back as asked. It lists what is left:
   - **BY HAND**: a line it cannot write safely, one the game no longer says, one to take out, and each edit with a
     note.
   - **STILL SAID**: the files that say the old words yet: a test that quotes them, a note, a longer line.
3. Give a spoken line more time where it is longer than its seconds, and move the cues after it. A word the code also
   uses as a name (`Commander`) can change in both: the types and the tests show it.
4. `npm run format`, and for the rules' lines `cargo fmt --all`, `cargo xtask schema` and `cargo xtask wasm`. Then the
   checks, and a pull request that lists each edit.
5. Once it is in, build the page again, republish it, and delete the edits it took in, each at the version listed, so
   one the owner has changed since stays.

Where an edit breaks a law on text, the checks refuse it: ask the owner, and never reword it. A line the owner keeps
all the same goes in `KEPT` in `tools/words/textLaws.ts`. Notes are the owner's words to Claude: they stay out of the
repository, which is public.
