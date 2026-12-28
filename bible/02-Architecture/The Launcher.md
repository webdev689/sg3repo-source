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

`stargrim.com/launcher/` is ChatGPT's launcher ([[ChatGPT Builds, and Claude Integrates Its Pull Requests]]): four
rotating stories, the update notes and their searchable archive, the soundtrack, five films, the pregame
settings, and Play, which opens the game at `/play/`.

- **Its code is in `site/launcher/`**, plain HTML, CSS and scripts with no build step, linted as the website's are
  ([[The Website]]).
- **Its feed is `dispatch.json`**: the stories, the four featured, and ChatGPT's own update notes, written by hand, a
  revision each time it changes. The launcher reads it as it opens and every few minutes, and keeps the last good
  copy; the domain serves it to be asked again each time.
- **Its update notes fill themselves** from each merged pull request's patch notes, which Claude writes
  ([[Claude Fills In the Update Notes From the Patch Notes, as No Shores Writes Them]], [[Patch Notes]]). Each deploy
  writes the newest 12 into its own copy of the feed, before ChatGPT's notes and newest first by day, with a revision
  that sorts after every one before it (`launcherNotes.ts`), and puts their file, `patch-notes.json`, beside the feed
  for the Discord bot. A pull request's note is its title, its first line as the lead and the rest listed under
  "Changes", in the category Release with the picture `front.jpg`.
- **Its media come from ChatGPT's kit** `launcher-v1` ([[Checking the Stargrim Builds]]), about 32 MB kept out of git.
  The deploy stages the kit with `launcher.py`, which puts `site/launcher/` over the kit's own code and has the kit's
  checker check the feed, patch notes and all, and write its startup copy, and serves it under `/launcher/`
  ([[Deploying]]). The six chapters in Hold the Signal share a video, captions and art with [[The Website]] via
  the `signal-r2` pack at `/film/`. The four other films use `field-films-r1` and the same `field.js` as the website.
  A feature points to a film and a guide. A note can point to a film or one of its named chapters. The music
  pauses while the film player is open. The server supports byte ranges for video and music.
- **Its settings are the game's**: on the same domain, it reads and writes the browser's copy of the game's settings
  (`stargrim.hollow-orbit.3.mix`), the battery saver included ([[Touch Screens Get a Battery Saver]]), and keeps its
  own story timer, soundtrack volume and caption preferences beside them.
- **Join Discord stands beside Play** on every page of it
  ([[Discord Stands Front and Center on the Website and the Launcher]]).
- **It checks for WebGPU** by requesting an adapter and device, then releasing the device before Play. It
  distinguishes missing support, a failed device request, a timeout and a lost connection.
- **A policy** lets it reach nothing but its own files and Cloudflare's analytics, as the website's
  ([[Stargrim Counts Its Visits With Cloudflare Web Analytics]]).
