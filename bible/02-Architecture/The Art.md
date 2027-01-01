---
type: system
status: live
code:
  - client/src/platform/art.ts#ART
  - client/src/platform/art.ts#artAt
  - client/src/platform/fetchArt.ts#fetchArt
  - server/art/wrangler.jsonc
  - server/art/worker.ts
  - server/art/serve.ts#serve
  - tools/stargrim/art.py
  - tools/stargrim/derive_items.py
  - tools/stargrim/items.cjs.in
  - tools/stargrim/derive_drill.py
  - tools/stargrim/derive_hands.py
  - tools/stargrim/derive_understory.py
  - tools/stargrim/derive_trees.py
  - client/src/mission/arms/hands.ts#drawHands
  - client/src/platform/loot.ts#lootIcon
  - client/src/mission/itemArt.ts#drawItem
  - vite.config.ts
---
# The Art

The game's art, film and sound come from ChatGPT's builds ([[Checking the Stargrim Builds]]), and none of it is in
git: about 3 GB, too much for git and for the page's own site. The game plays some 450 MB of it, which Stargrim's own
Cloudflare R2 bucket holds, and a Worker of its own serves it
([[ChatGPT Builds, and Claude Integrates Its Pull Requests]]).

Choose each part's representation by [[How the World Is Drawn]] before preparing its art.

## How it works

- **The table** (`client/src/platform/art.ts`) names each file the game plays, once: the file of the staged builds
  it comes from, the SHA-256 of its bytes and its size. The game asks for a file by its name there (`artAt`). The
  guns' 363 recordings are in a table beside it (`gunArt.ts`), which it takes in.
- **Named by its bytes.** Each file is served as its hash and its ending, so a name is never reused: a file once
  fetched is kept for good, and art that changes is a new name in the table.
- **Fetched one way** (`client/src/platform/fetchArt.ts`). A file is whole in hand before anything reads it. One that
  fails is asked for once more, two seconds later, as the rules' own module is; one that fails again refuses the start
  with the line that says to check the connection ([[The Game Thread]]). A slow link is never given up while it moves:
  it has stalled only once no file under way has received a byte for 30 seconds, since some fifty share it as the game
  starts and one may rightly wait for long. The film and the page's own fonts come as the browser fetches them, and a
  soldier's own gun as its part of one file (`mission/crew/actorBank.ts`).
- **The art's Worker** (`server/art/`) serves `/<hash>.<ending>` out of the bucket `stargrim-art`: whole, or the part
  a `Range` asks, as a video seeks by ranges, or not again where the page holds it already. Any page may read it, as
  a video or a texture from another origin must be allowed to be read to be drawn. It only reads; `/health` names
  the deploy's commit.
- **Filled by the deploy.** `tools/stargrim/art.py` stages missing assets from the pinned packs and
  checks each file against the table before upload.
  The UI uses the original bare Pause v2 glyphs from the brand kit. The 16 framed panoramas come from
  `tools/stargrim/pause.cjs.in`. A banner update alone can run without the v15 archive.
  The four faction marks and the body strips in the service card use the verified v15 roster source.
  The field portrait and ID both draw from the shared live portrait rig, in blocks of two by two
  ([[Guns Wear Their Rarity's Border, and Portraits Have Bigger Pixels]]). The deploy checks
  the Worker again after each upload batch and stops if any file is missing ([[Deploying]]).
- **Its address is reached early.** The art's Worker is another origin than the page's, so the built page names it at
  the top of its head (`connection` in `vite.config.ts`), and the browser connects as it reads the page, not once the
  page's code first asks for a file.
- **Played on this machine.** `npm run dev` serves the art at the page's own `/art` from the staged builds,
  `../sg3-reference` beside the checkout unless `STARGRIM_REFERENCE` names another, as the Worker serves it.
  `python3 -B tools/stargrim/art.py --stage <staged builds>` checks the table against them.
- **The items' pictures** are drawn in code ([[Every Inventory Item Is Drawn in Code, and the Team Tags Are Gone]]):
  `tools/stargrim/items.cjs.in` and `cargo_items.cjs.in` model each on the ordnance weapons' renderer ([[Ordnance]]),
  and `derive_items.py` bakes one sheet of them: 20 pictures of pickups and supplies, a cell for each item and grade,
  then 21 of loose goods. Each pixel is stored four wide and four high, so it stays even at any size. A page shows one
  with `lootIcon`, a canvas with `drawItem`. A loose attachment shows its grade in ticks, and the workshop keeps the
  part made for the gun where its model is known. The pack, storage and inspection show a gun in the same fitted
  profile and finish as the workshop, through `page/fittedArt.ts`.
- **The Repair Tool in the hand** is drawn by the guns' kit, `tools/guns/`, from a model that is not in the repository
  ([[The Repair Tool Is Drawn in Code, and Held in One Hand]]).
  `tools/stargrim/drill_sheets.txt` holds what it drew, packed, and `derive_drill.py` unpacks it into two sheets: the
  drill, a cell for each step of its spin, grade and push, and the hand, a cell for each push and skin tone.
- **The hands with no gun in them**, which throw a grenade or a beacon, climb, take a low ledge and wear the wrist map,
  are drawn by the same kit ([[The Throws Are Drawn in Code, With the Hands That Make Them]],
  [[The Climb, the Ledge and the Wrist Map Take the New Hands, and the Throws Are Choppier]]).
  `tools/stargrim/hand_sheets.txt` holds the pictures, a sheet in skin and one in steel, and `hand_cels.json` when each
  shows and where: `derive_hands.py` unpacks both. `arms/hands.ts` draws them, and gives the skin its tone. What flies
  and lands is built of flat faces in `arms/frag.ts`, `arms/grenades.ts` and `arms/beacon.ts`, to look the same.
- **The Honorblade in the hand** is drawn by the kit too ([[The Honorblade Has a New Model, and Its Attacks Open Up]]):
  `blade_sheets.txt` and `blade_cels.json` hold it, and `blade_art.py` packs it with the soldiers' R5 blade.
- **The low plants** are ChatGPT's: `tools/stargrim/understory_sheets.txt` holds the 32, packed as the drill is, and
  `derive_understory.py` unpacks them into one sheet ([[Operations]]).
- **The trees** are ChatGPT's: `tools/stargrim/tree_sheets.txt` holds four of each kind (green, dead and Axis) for the
  missions and four copper ones with lamps for Sol Court, and `derive_trees.py` unpacks them into two sheets. The
  herbarium still holds the other nine plants, and Sol Court's own sheet all else in it.
- **The opening's film and score** ship together in `opening-pixel`. The film is silent VP9 at 384 × 216 and 25 fps,
  with "PRESS START" drawn into the title ([[The Opening Film Always Plays]]). Take 2 is a separate Vorbis file.
  The deploy can stage either file alone. The original `opening` pack still supplies the two fonts and their licences.
- **Freesound's picks** are files of the table too, `freesound/<cue>`, which the `freesound` workflow puts into the
  bucket itself ([[Picking Sounds on Freesound]]).
- **Kept though nothing shows them**, until the owner says otherwise: two fonts and the seals of the pause menu, and the
  crew's first atlas (`pause/display`, `pause/signal`, `pause/seals`, `mission/crew/native`). So are the takes a
  Freesound pick replaces ([[The Score and the Sounds]]).
- **Licences.** The fonts' licences are served beside them, as files of the art.

The stage command and asset boundaries are in [[Checking the Stargrim Builds]].
