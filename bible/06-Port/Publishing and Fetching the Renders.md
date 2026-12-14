---
type: pick
status: ported
area: tooling
from:
  - tools/r2.py
  - tools/forge_publish.py
  - tools/forge/tools/forgeViewer/pack.py
  - client/src/contentCache.ts
  - client/src/forge/store.ts
  - client/src/forge/stripCache.ts
  - client/src/player/stripFetcher.ts
commit: 22d1dc55bfac06a3a84378ba83d5f8e4fb7b4dcd
---
# Publishing and Fetching the Renders

No Shores' road from the forge to the page: the renders packed as lossless WebP, published to R2 under the hash of
their bytes, and fetched by the page out of the packs a block at a time, kept by the browser, every move of a dress
fetched ahead of need ([[The Forge's Renders Are Published and Fetched as No Shores Does]]). How it works now:
[[Rendering the Forge]] for publishing, [[Testground]] for fetching.

## What comes over

- The packer, R2's door and the publisher, writing the manifest the site carries (`renders.json`).
- The browser's store of R2's files (Cache Storage, retried fetches, trimmed at a gibibyte), the pack index read a
  256 KiB block at a time, a strip and its depth fetched as one range, and fetching ahead six strips at a time.
- Their tests: the content store's, the strip cache's, the fetcher's, and the store's for ranges, blocks and joins.

## What is better

- Without a manifest (the dev server, a pull request's build) each strip is its own file, read whole: the same page
  runs on both.

## What stays behind

- Composing cards in a worker (`cards.ts`, `composer.ts`) and the decoded sheets kept for it: the page stacks the
  strips on the GPU ([[Sprite Forge]]), so a strip's texture is what is kept.
- The manifest held in git and its pull requests (`forge_publish.py add`, `pull`, `layin.py`), staging, and every
  table but the figure's index and first person's.
