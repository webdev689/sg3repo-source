---
type: pick
status: ported
area: tooling
from:
  - site/patchNotes.ts
  - site/patchNotes.test.ts
  - site/steNotes.ts
  - site/steNotes.test.ts
  - client/src/game/launcher/patchNoteFile.ts
  - server/bot/modules/patchNotes.ts
  - server/bot/modules/patchNotes.test.ts
  - server/bot/law/gameShape.ts
  - .github/workflows/patch-notes.yml
  - .github/workflows/site.yml
  - .github/pull_request_template.md
  - bible/00-Rules/Patch Notes.md
commit: 2340a9c554595db03ebe50bafe4c38b51cdfcaba
---
# The Patch Notes

No Shores' patch notes: each pull request's "Patch notes" section, checked as written in Simplified Technical
English, gathered at each deploy for the launcher, and posted by the Discord bot
([[Claude Fills In the Update Notes From the Patch Notes, as No Shores Writes Them]]).

## What comes over

- The notes read from each merged pull request as GitHub shows its description, and the file of the newest 12 written
  at each deploy, with their tests, in `tools/patch-notes/`; the file's shape, which the bot shares, in
  `shared/patchNoteFile.ts`.
- The STE check on each pull request's notes and title, its workflow and its tests, and the pull request template that
  says how the notes are written.
- The bot's patch notes module, its setting in the panel, its place in the layout, and its tests.
- The rule's words, [[Patch Notes]].

## What is better

- **ChatGPT's launcher shows them**: each deploy writes them into its feed before ChatGPT's own notes, and the kit's
  checker checks the feed with them in ([[The Launcher]]).
- **Stricter types** than No Shores held them to: no index read unchecked.

## What stays behind

- No Shores' own launcher in its desktop app, and the Reddit app's posts.
