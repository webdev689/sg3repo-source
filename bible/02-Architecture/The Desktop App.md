---
type: system
status: live
code:
  - desktop/src/main.ts
  - desktop/src/gameWindow.ts
  - desktop/src/fences.ts
  - desktop/src/gameAddress.ts#LIVE_GAME
  - desktop/src/preload.cts
  - desktop/src/bridge.ts
  - desktop/src/graphics.ts
  - desktop/src/graphicsWatch.ts
  - desktop/src/updates.ts
  - desktop/src/updater.ts
  - desktop/release/publish.ts
  - desktop/release/version.ts
  - desktop/release/icon.ts
  - desktop/package.json
  - client/src/platform/desktop.ts
  - client/src/gpu/start.ts#requestDevice
  - client/src/page/main.ts
  - client/src/page/menuDesktop.ts
  - server/site/downloads.ts
  - .github/workflows/desktop.yml
---
# The Desktop App

Stargrim for Windows, the Mac and Linux: Electron around the game `stargrim.com` serves, in a window of its own,
which keeps itself up to date ([[The Desktop App and Its Downloads]]). The game is not installed: the app plays the
same build a browser plays, so it is never a version behind the rooms.

## How it works

- **It opens on the launcher.** The app's first window is ChatGPT's launcher at `stargrim.com/launcher/`
  ([[The Launcher]]), fixed in size. Its Play opens the game at `stargrim.com/play/` in the game's own window, which
  closes the launcher once it shows. `STARGRIM_GAME_URL` points the app at another game on this machine, a dev server
  or a local build, and goes straight to it (`npm run desktop`).
- **Its windows stay on Stargrim's pages.** Each is sandboxed; a link elsewhere opens in the player's browser. A
  sign-in with Discord alone goes and comes back in the window ([[Accounts]]). The
  preload puts the bridge, `stargrimDesktop`, on the game's own pages alone, and the shell hears asks only from the
  game's top page, checking each again; from the launcher's, only its proof of the graphics.
- **A page it cannot show is said in a box**, with Try again or Quit, as the window has no reload of its own: the
  game's address did not answer, or answered with an error. A Discord sign-in the accounts refuse is said the same way,
  and its Try again goes back to the game.
- **It chooses how to draw.** Each platform has its order of graphics APIs: Direct3D 12 then 11 on Windows, Metal on
  the Mac, Vulkan three ways on Linux. The game's thread tells the shell, through the page, that it is asking WebGPU,
  what it got and any device lost (`requestDevice`); the page's entry passes it on from the thread's start, while the
  opening plays. A launch that gives no adapter, a software one, another API, or nothing within a minute fails; the
  failure is kept for that card, driver and Chromium, and the app starts again on the next way. Where a way may draw
  a blank window, the player is asked once the game has drawn whether they see it. The launcher, which draws nothing
  with WebGPU, is proved first: its preload asks WebGPU as the game does, releases the device and tells the shell, so
  a way that cannot draw fails before Play. The game's own first answer is judged after it, and a page loaded again
  later is not. A device lost fails the launch within a minute of the last ask for one, however long the launcher
  stood.
- **Settings has an App part** in the app alone: the graphics API to choose on Windows, what the game draws with, the
  version, and an update downloading, ready to install as the app closes, or to download by hand. A download counts up
  in its own line, and the rest stands, its focus and an open list kept; the keys' and the pad's Left and Right step
  the graphics API's choice.
- **It updates itself** from `stargrim.com/download/`: the Windows installer, an AppImage and a Debian package
  download in the background and install as the app closes. A Mac app signed by no developer cannot replace itself,
  so the player is told and downloads the new one.
- **Its downloads** are answered by the site's Worker from the art's bucket under `desktop/` (`downloads.ts`):
  `/download/windows`, `mac-arm64`, `mac-x64`, `linux-appimage` and `linux-deb` send the newest installer of each
  kind, and each release file is sent whole or in the parts asked for. The website's Download part links to them
  ([[The Website]]).

## Releases

The deploy calls `desktop.yml` once `stargrim.com` answers ([[Deploying]]). It releases only when what
the installers are built from changed since the commit of the last release, which each release records as a
deployment to the `desktop` environment. The version is the commit's time, `year.monthday.hourminute`, and must be
after the one published. Windows, the Mac and Linux are packed each on its own runner with no Cloudflare key; once
Windows and Linux are whole, every installer goes up before the feeds, and `latest.json` names the newest installer
of each kind. The release fails unless `stargrim.com/download/` then answers its feeds, each platform's name and the
installer each names.

A Mac build that fails leaves the Mac on the version it had, with a warning. Each deploy after it builds the Mac alone
again, at the version the others have, until it catches up.

The installers are not signed yet: Windows and the Mac warn before the first start, and the Mac is signed ad hoc so
that an Apple-silicon Mac starts it at all. The repository's `WIN_CSC_*`, `MAC_CSC_*` and `APPLE_*` secrets sign and
notarize them once they are set.

A pull request that changes the app packs it for Linux and starts the packed app on the game's own build, drawing on
SwiftShader, until its log says the game's adapter came up.

## Limits

- It has been tried on Linux over SwiftShader alone: not on Windows, a Mac or a real graphics card.
- Going to Discord and back is tested offline only, and so is the rule by which a deploy builds the Mac app alone after
  a build of it failed.
- Old releases stay in the bucket on purpose.
