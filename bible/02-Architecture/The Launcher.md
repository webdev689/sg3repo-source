---
type: system
status: live
code:
  - site/field.js
  - site/launcher/index.html
  - site/launcher/launcher.js
  - site/launcher/bulletins.js
  - site/launcher/connection.js
  - site/launcher/player.js
  - site/launcher/settings.js
  - site/launcher/icons.js
  - site/launcher/shell.css
  - site/launcher/panels.css
  - site/launcher/dispatch.json
  - tools/stargrim/launcher.py
  - tools/patch-notes/launcherNotes.ts
  - tools/patch-notes/patchNotes.ts
  - server/site/_headers
  - server/site/wrangler.jsonc
---
# The Launcher

ChatGPT's launcher at `stargrim.com/launcher/` ([[ChatGPT Builds, and Claude Integrates Its Pull Requests]]) opens
on Beyond Sol. Four more stories rotate through the carousel. The launcher includes searchable field guides and
update notes, the soundtrack, six films and the pregame settings. Play opens the game at `/play/`.

- **Its code is in `site/launcher/`**, plain HTML, CSS and scripts with no build step, linted as the website's are
  ([[The Website]]).
- **Its feed** `dispatch.json` holds the guides, four featured stories, an optional `leadFeature` and
  ChatGPT's own update notes. Every change gets a revision. On opening and every few minutes, the launcher checks
  for updates and saves the last good feed as received. The kit and older launchers still read four entries in
  `features`. The carousel puts the lead film first when it is in the shared catalogue. Older saved feeds use
  the startup copy's lead. A guide or note link absent from that copy waits for the first update check.
  A refresh keeps an open guide on its article. A retired note returns the reader to the archive without
  marking its replacement read.
- **Its update notes fill themselves** from each merged pull request's patch notes, which Claude writes
  ([[Claude Fills In the Update Notes From the Patch Notes, as No Shores Writes Them]], [[Patch Notes]]). Each deploy
  writes the newest 12 into its own copy of the feed, before ChatGPT's notes and newest first by day, with a revision
  that sorts after every one before it (`launcherNotes.ts`), and puts their file, `patch-notes.json`, beside the feed
  for the Discord bot. A pull request supplies its title, lead and list of changes. Where `coverage` in the feed
  pairs its ID with a short headline and guide, the website and launcher show that headline, and the launcher
  uses the picture from the guide. The pairing adds no note of its own. The patch notes check applies the
  feed's 80-character limit to the published title, including a pull request title used as a fallback.
- **Guides** searches titles, introductions and sections from the same feed. A guide opens the latest related
  release when available, then falls back to its archived note. The Last Shift opens its guide first. Its film
  button warns about spoilers in an earlier version of The Ice House. Direct links use `#guides`, `#guide/ice`,
  `#archive` or `#note/preview`. An expired link opens the appropriate list without marking another update read.
- **Its media come from ChatGPT's kit** `launcher-v1` ([[Checking the Stargrim Builds]]), about 32 MB kept out of git.
  The deploy stages the kit with `launcher.py`, which puts `site/launcher/` over the kit's own code and has the kit's
  checker check the feed, patch notes and all, and write its startup copy, and serves it under `/launcher/`
  ([[Deploying]]). The six chapters in Hold the Signal share a video, captions and art with [[The Website]] via
  the `signal-r2` pack at `/film/`. Four other films use `field-films-r1`. The carousel uses the wide still from
  `beyond-sol-r4`. Watch devlog and Videos both open Beyond Sol, the first film in the website's shared `field.js`
  catalogue. Video and captions load only on request. A feature points to a film and a guide. A note can point to a
  film or one of its named chapters. The music pauses while the film player is open. The server supports byte ranges
  for video and music.
- **Its settings are the game's**: on the same domain, it reads and writes the browser's copy of the game's settings
  (`stargrim.hollow-orbit.3.mix`), the battery saver included ([[Touch Screens Get a Battery Saver]]), and keeps its
  own story timer, soundtrack volume and caption preferences beside them.
- **Controls** includes chat, field searches, the vehicle camera and the Panther turret. Change on-foot keys in the
  game. The launcher reads the saved preset and bindings from the same browser.
- **Join Discord stands beside Play** on every page of it
  ([[Discord Stands Front and Center on the Website and the Launcher]]).
- **It checks for WebGPU** by requesting an adapter and device, then releasing the device before Play. It
  distinguishes missing support, a failed device request, a timeout and a lost connection.
- **A policy** lets it reach nothing but its own files and Cloudflare's analytics, as the website's
  ([[Stargrim Counts Its Visits With Cloudflare Web Analytics]]).
