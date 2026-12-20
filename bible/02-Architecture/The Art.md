---
type: system
status: live
code:
  - client/src/platform/art.ts#ART
  - client/src/platform/art.ts#artAt
  - server/art/wrangler.jsonc
  - server/art/worker.ts
  - server/art/serve.ts#serve
  - tools/stargrim/art.py
  - vite.config.ts
---
# The Art

The game's art, film and sound come from ChatGPT's builds ([[Checking the Stargrim Builds]]), and none of it is in
git: about 1.3 GiB, too much for git and for the page's own site. Stargrim's own Cloudflare R2 bucket holds what the
game plays, and a Worker of its own serves it
([[ChatGPT Builds, and Claude Integrates Its Pull Requests]]).

Choose each part's representation by [[How the World Is Drawn]] before preparing its art.

## How it works

- **The table** (`client/src/platform/art.ts`) names each file the game plays, once: the file of the staged builds
  it comes from, the SHA-256 of its bytes and its size. The game asks for a file by its name there (`artAt`).
- **Named by its bytes.** Each file is served as its hash and its ending, so a name is never reused: a file once
  fetched is kept for good, and art that changes is a new name in the table.
- **The art's Worker** (`server/art/`) serves `/<hash>.<ending>` out of the bucket `stargrim-art`: whole, or the part
  a `Range` asks, as a video seeks by ranges, or not again where the page holds it already. Any page may read it, as
  a video or a texture from another origin must be allowed to be read to be drawn. It only reads; `/health` names
  the deploy's commit.
- **Filled by the deploy.** `tools/stargrim/art.py` asks the Worker for each file of the table, and puts each it
  lacks into the bucket, from the verified external v15 kit, checked against the table's hash and size first; the
  four v21 dialogue recordings it renders instead (`dialogue_takes.py`), so they alone never fetch the kit; then it
  asks again for each it put, and stops the deploy if the Worker still lacks one ([[Deploying]]).
- **Played on this machine.** `npm run dev` serves the art at the page's own `/art` from the staged builds,
  `../sg3-reference` beside the checkout unless `STARGRIM_REFERENCE` names another, as the Worker serves it.
  `python3 -B tools/stargrim/art.py --stage <staged builds>` checks the table against them.
- **Freesound's picks** are files of the table too, `freesound/<cue>`, which the `freesound` workflow puts into the
  bucket itself ([[Picking Sounds on Freesound]]).
- **Licences.** The fonts' licences are served beside them, as files of the art.

The v15 stage has 272 references to 271 distinct files. The stage command and asset boundaries are in
[[Checking the Stargrim Builds]].
