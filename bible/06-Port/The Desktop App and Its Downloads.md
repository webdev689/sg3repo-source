---
type: pick
status: ported
area: architecture
from:
  - desktop/
  - client/src/desktop.ts
  - client/src/game/desktopSettings.ts
  - client/src/gpu.ts
  - client/src/thread/pageHost.ts
  - site/worker.ts
  - .github/workflows/desktop.yml
  - .github/deploy-ready.sh
commit: 2340a9c554595db03ebe50bafe4c38b51cdfcaba
---
# The Desktop App and Its Downloads

No Shores' desktop app, ported at the owner's ask: "Do it all and better. Come back when its all 100%"
([[What No Shores Already Has Comes Over Whole, Without Asking]]). How it works here: [[The Desktop App]].

## What comes over

- The Electron shell whole, with its tests: the sandboxed windows and their preload bridge, the fences on where a
  window may go, the graphics API chosen for each platform and the watch that fails a launch and tries the next, the
  crash and hang notices, one copy at a time, and the updater with its feeds.
- The game's side: the GPU's report as WebGPU answers, a device lost, the word that the game has drawn, and Settings'
  App part, with the graphics API, what the game draws with, the version and the update.
- The downloads, answered by the site's Worker from R2 under `stargrim.com/download/`, with their names that never
  move, and the release workflow, its version the commit's time.

## What is better

- **The Mac is released too**, signed ad hoc while there is no certificate, so an Apple-silicon Mac starts it; a Mac
  build that fails leaves the Mac on the version it had and releases the rest.
- **One workflow, one gate**: the deploy calls the release after stargrim.com answers, so a release never names
  downloads the site cannot serve, and there is no second gate script.
- **The launcher first**: the app opens ChatGPT's launcher ([[The Launcher]]), and its Play opens the game. The
  launcher's preload proves the launch's graphics before Play, where No Shores' launcher gave the game the first ask.
- **No hard-coded account**: the release reads the account and its key from the repository's secrets.
- **Smaller**: the icon is the website's own mark, fetched and pinned by its hash, not drawn again from the pixel kit;
  the app's types and tests run in the repo's own check; Electron's download is left out of every install but the
  pack's.

## What stays behind

- The Discord sign-in that a window passed through to, since brought over
  ([[Discord Sign-In and the Account's Own Acts]]).
- No Shores' self-hosted runners, its deployment gate script and its launcher page's Play and pointer-lock asks:
  Stargrim's launcher is a page of the site, and its pointer lock takes itself back.
