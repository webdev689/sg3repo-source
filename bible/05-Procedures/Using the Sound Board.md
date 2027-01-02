---
type: procedure
code:
  - client/src/platform/sounds.json
  - client/src/platform/soundSheet.ts
  - tools/sound/board/board.ts
  - tools/sound/board/build.ts
  - tools/sound/board/choices.ts
  - tools/sound/board/options.json
  - tools/sound/board/scenes.ts
  - tools/sound/board/stage.ts
  - tools/sound/board/take.ts
  - tools/sound/openBench.ts
  - tools/sound/tell.ts
---
# Using the Sound Board

The owner sets the game's sounds by ear on a private page on claude.ai
([[The Owner Sets the Game's Sounds by Ear on a Sound Board]]), and Claude puts what was saved in the game.

## The sheet

`client/src/platform/sounds.json` has one line for each sound, each sound inside a recorder's line, each piece of music
and each room. The game plays from it and the board reads it, so a setting is in one place. A sound's line:

| Field | What it says |
|---|---|
| `use` | What the player hears it for; the board's name for it |
| `recording` | The take it plays |
| `takes` | Where it has several, how much over `level` each plays, dB: the recording's own, then `<recording>.2` and on. Each plays once in a new order, then round again |
| `level` | Louder or quieter than the levelling rule puts it, dB |
| `sfx` | It plays its one take in SFX 01 ([[The Score and the Sounds]]), at this level in place of `level`. `recording`, `takes`, `level` and `rate` are then for the recording it falls back to |
| `rate`, `stray` | Its speed, and how far each play may stray from it |
| `gap` | The least time between two of it, seconds |
| `rank`, `lifts`, `ducks`, `far` | Which sound gives way in a crowd, and what it does to the music |
| `stoppedBy` | The sounds that cut it off |
| `heard`, `hits`, `lasts` | How loud the ear hears it, and the most seconds it may take to hit and may last ([[Changing a Sound]]) |
| `waits` | It misses those today and waits for the owner's pick |

Only the tools read `use`, `heard`, `hits`, `lasts` and `waits`, so the game is built without them
(`vite.config.ts`).

## The page

Its first tab is **New choices**, each sound that has something to pick, while there is any. Then eight scenes, each a
moment of `tools/sound/moments.ts` with its marks and its sounds (`scenes.ts`), and **Every sound**, the whole sheet
by group. A scene plays through the game's own score on the page's speakers (`stage.ts`), told what happens as the
bench tells it (`tell.ts`). Each row plays its sound alone, every take of it in turn, offers other recordings where
there are any (`options.json`), and sets its volume. A row can also ask for others, with a note. **Save** writes each
changed row to the page's database, in `picks`.

## Building it

`STARGRIM_REFERENCE=<staged builds> node tools/sound/board/build.ts <downloads> <page folder>`, where the downloads are
the `freesound` workflow's ([[Picking Sounds on Freesound]]) with each option's preview in them. It cuts each option by
the workflow's own `cut`, finds the level at which the ear hears it as loud as the sheet asks, writes that in
`options.json`, and makes the folder to send to claude.ai. Commit `options.json` as the build wrote it, with the page:
`take.ts` takes a pick's level and takes from it, and refuses one with none. claude.ai serves a page no FLAC and no
pack, so those go as text. The page declares `db`. Republish it after any change to the sheet or the options, with
only the files that changed.

An option with `others` has several takes, each a cut of its own, of the same recording or another by the same voice.
The board fits each to one loudness. One whose cut has a `loop` runs on, as the repair tool's does until it stops.

To offer others: add cues for the search to `cues.json` on the branch, run the workflow with `only`, choose from its
report, add each to `options.json` with its cut and plain words, and take the search's cues out again before the merge.

## Taking the saves in

1. List `picks` from the page's database and write the documents' data, as one JSON list, to a file.
2. `node tools/sound/board/take.ts <file>` writes each pick on the sheet as the board played it, puts its recording in
   `cues.json`, drops the offer, and says what it did and what the owner asks for. A save made of a sound that has
   changed since is left out, so an old save never undoes a newer one.
3. Run the `freesound` workflow on the branch with the `only` it prints, and take `art.ts` and `picks.json` from its
   download.
4. Stage the new recordings, measure ([[Changing a Sound]]) and open the pull request.
5. Once it is in, build the page again and republish it. The saves it took in no longer show as changes.

Notes in the saves are the owner's words to Claude: they stay out of the repository, which is public.
