---
type: pick
status: ported
area: tooling
from:
  - .github/workflows/freesound.yml
  - tools/freesound/candidates.mjs
  - tools/freesound/pages.mjs
  - tools/freesound/pages.test.mjs
  - tools/freesound/publish.py
  - tools/freesound/test_publish.py
  - tools/r2.py
  - content/audio/freesound.json
commit: 2340a9c554595db03ebe50bafe4c38b51cdfcaba
---
# The Freesound Workflow

No Shores' search of Freesound with no key, and its publish of the owner's picks, ported at the owner's ask: "No we
need to use the freesound workflow from no shores" ([[We Make Stargrim's Sound Ourselves, Back on the Original Theme]]).
How to run it: [[Picking Sounds on Freesound]].

## What comes over

- The search whole, with its tests: Freesound's public search page for each cue's words and length, each result's own
  page read for its title, author and licence, a page that links two licences refused, four candidates a cue and
  their previews kept, and the pages kept beside them so a changed page can be read.
- The picks: each read from its own page, cut where the list cuts it, refused unless read whole under an allowed
  licence, and a pick already in the art the same way kept, not cut again.
- The workflow's two jobs: the search and the picks with no key, where strangers' audio is decoded, then a publish
  that holds the key and sends only files named by the SHA-256 of their bytes.

## What is better

- **One table**: a pick goes into the art's table as `freesound/<cue>`, served by the art's own Worker from its own
  bucket ([[The Art]]), where No Shores kept a second list of sounds on a public bucket.
- **The list says the licences**: both the search and the publish read them from `tools/freesound/cues.json`.
- **The sound the game plays now is offered first** for each cue that came from Freesound, so the owner hears it
  beside each candidate.
- **Smaller**: no R2 client of its own (the publish is one `curl` per file), and TypeScript like the repo's other
  tools.

## What stays behind

- `tools/freesound/own.py` and the list's `dfo` and `made`: sounds of another game, and No Shores' synthesiser.
- Credits in the game: Stargrim allows CC0 only for now, which asks for none.
