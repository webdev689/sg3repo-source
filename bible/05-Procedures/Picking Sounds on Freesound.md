---
type: procedure
code:
  - .github/workflows/freesound.yml
  - tools/freesound/cues.json
  - tools/freesound/candidates.ts
  - tools/freesound/pages.ts
  - tools/freesound/picks.json
  - tools/stargrim/freesound.py
  - tools/stargrim/court_market.py
---
# Picking Sounds on Freesound

How the owner picks the game's sounds from Freesound
([[We Make Stargrim's Sound Ourselves, Back on the Original Theme]]), ported from No Shores
([[The Freesound Workflow]]). The music is not searched.

## The list

`tools/freesound/cues.json` names each sound the game plays: the 63 effects and rooms of the v3 mix, the wreck's 17
hull contacts, the synthesised sounds a pick is to replace, in the dialogue, the rescue, the falls and the armory, and
what is silent now ([[Every Synthesised Sound but the Music Gives Way to a Freesound Pick]]). Each cue has the words
searched, how long a recording may run, and, where the v3 take came from Freesound, that sound offered first.
`licences` says what may come in: CC0 only, so the game owes no credit.

## Searching

The `freesound` workflow runs on each push to main that changes the list or its tools, or by hand from the Actions
tab, with `only` naming the cues to search again (`hull.` for the wreck's); every pick it leaves out must be in the
art's table already. It needs no key. Its download, `freesound`,
holds `report.json`, each cue's candidates with their makers, licences and previews, and the previews themselves.

## The picking page

Claude makes a page on claude.ai from the report: each cue, where the game plays it, and its candidates, each played
from Freesound's own preview. The owner picks one, or keeps the game's own: the game plays one pick a sound. A sound the
player hears already is offered on [[Using the Sound Board|the sound board]] instead, in the game's own scenes.

## Taking the picks in

1. Write each pick into the list: `picked` (a number), `keep`, `skip` for sounds heard and passed over, `cut` as
   `[start, seconds]`, `mono`, `gain`, `fade`, `pace`, `highpass` and `loop`. A cut starts just before the pick sounds
   and ends once it falls 35 dB under its loudest. `gain` sets it to the loudness of the take it replaces, before the
   mix's own gain: the loudest 50 ms of a hit, the whole of a loop. A limiter holds what that turns up 1 dB under full
   scale. In the game a one-shot is levelled again by the rule every effect is
   ([[Every Sound Is Levelled by One Rule and Held Under One Ceiling, as No Shores']]); a loop plays at this gain.
   `fade` is a longer fade at the end, in seconds, for a tail that would cover what follows. `pace` plays the cut at
   that many times its own speed, lower as it is slower. `highpass` takes out what lies under that many Hz, for a
   recording whose rumble nobody hears but the levelling counts. `loop` crossfades a loop's end into its start over
   that many seconds; a loop comes in as a 24 kHz WAV.
2. Merge it. The workflow reads each pick from its own page, cuts it, and stages it by its hash; its publish sends
   the staged files to the art's bucket with the repository's Cloudflare keys.
   Sol Court's crowd is mixed into its music, so the same run makes the court's music and the landing's with it in
   the old murmur's place (`tools/stargrim/court_market.py`), once, while the art's table still has First Lights' own.
   To try a change before it is merged, run the workflow by hand on its branch, with `only`: what it sends is played
   only once the table names it.
3. Take `art.ts` and `picks.json` from the download into a pull request, with the game playing each pick in place of
   its cue. The deploy then finds each pick served.

To search on this machine instead, `ONLY=click node tools/freesound/candidates.ts <folder>`; Freesound has refused
cloud machines before.
