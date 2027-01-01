---
type: system
status: live
code:
  - site/index.html
  - site/field.js
  - site/page.js
  - site/gameplay.js
  - site/universe.js
  - site/media.js
  - site/style.css
  - site/files.json
  - site/robots.txt
  - site/sitemap.xml
  - tools/stargrim/atlas.mjs.in
  - tools/stargrim/check_site.py
  - server/site/film.ts
  - server/site/_headers
  - tools/site/pictures.ts
  - tools/site/shrikes.ts
  - eslint.config.js
---
# The Website

`stargrim.com` is ChatGPT's website ([[ChatGPT Designs Stargrim's Website]]): one page that shows the game, its
gameplay, its universe, its factions and its media, and says where its development stands, with the game itself at
`/play/` ([[Stargrim's Website Is at stargrim.com, and the Game Is Played There]]).

- **Its code is in `site/`**, plain HTML, CSS and scripts with no build step. Its five scripts load in order and share
  what each declares at its top, so the lint reads them without types, as ChatGPT wrote them.
- **Its media** come from four verified packs kept outside git ([[Checking the Stargrim Builds]]). The deploy stages
  `website-v2`, overlays `signal-r2`, `field-films-r1` and `beyond-sol-r4`, then overlays the tracked page code
  ([[Deploying]]).
  The second pack contains Hold the Signal, English captions, key art, stills and a replacement press kit. Intake joins
  four parts from a pinned revision of `assets/hold-the-signal-r2` and verifies the complete ZIP against volume 17.
  [[The Launcher]] reads the same film from `/film/`. Bring Them Home remains in the archive.
- **Beyond Sol** is the featured film on both pages. The website’s first watch button, the first marquee tile and
  the full-width card in Films & art open the same Devlog 01. The tile and card use the still without lettering
  so the title stays legible. Hold the Signal and the four earlier films each keep a card below it. The poster,
  wide still and English captions are static files. The site streams `/film/beyond-sol-r4.mp4` from the
  `stargrim-art` R2 bucket through the `DOWNLOADS` binding. The Worker joins two equal objects on demand.
  It checks the size and ETag of each requested part before sending any data. A seek can cross the join.
- **The films** share `field.js` with [[The Launcher]]. The third pack contains From Ship to Field, Cold Harbor,
  Search Four and The Ice House, their English captions and thirteen stills. The game tour supplies the five muted
  mission excerpts and the four carbine jumps. The Ice House is marked as an earlier build with spoilers. Links of the
  form `#watch/beyond-sol/60` or `#watch/ship/109` cue a known film at a time in whole seconds. The displayed runtime
  is rounded to the nearest second. Links are checked against the exact duration and open with playback paused.
- **The Last Shift** shows just the opening log from each Expedition site. The site test compares all three
  names and lines with the game. The rolls and recordings stay in the game. The four mission types under the
  atlas give examples of how a mission can change the next one in the region.
- **Latest updates** reads the first three entries of the launcher's deployed feed, including merged patch notes.
  Each opens its own entry and, when paired, its field guide. The same response supplies the guide introductions
  and first tips under Your first drop. The links and short local instructions work if that request fails. The
  website leaves the launcher's unread count alone.
- **The Lattice field guide** adds the three Shrikes to the website pack during staging. The picture step calls
  the game's own `paintShrike` and `latticeLook`. The guide shows one sample of each strain. It uses a target
  ten metres away for the attack. The other sheets stay in the original pack.
- **The atlas** uses the game’s overhead projection, territory boundaries, names and landing data. Each deploy
  builds `film/planets.json` with `atlas.mjs.in`. It takes climate from the landing province. The game owns the front.
- **The press library** lists downloads and their sizes in `files.json`. The deploy checks the staged files, previews,
  captions and the contents of the press kit before publishing.
- **The Archive's five clips and some of its stills** show early builds and their words. Recording them again from the
  present game takes a new pack.
- **The deploy gives each picture of the press library a small thumbnail** (`tools/site/pictures.ts`). The staged list
  alone names them, so the page in `site/` works with the packs as they are, and what a visitor saves is a pack's own
  file.
- **A browser keeps its media, and the launcher's, for a day** (`_headers`), and asks for the pages, the scripts and the
  styles again on each visit. A new pack that must show at once brings new file names. The sprites and the atlas's
  `planets.json` are asked for again too, as the page reads them by code that must match them.
- **Its words** say what the game is, its goal, how it is built and what plays now, from the owner's
  [[Game Design]] and the [[Hand-off]]; the design's author appendix stays off it.
- **Join Discord** is the third button under the logo, and in the foot
  ([[Discord Stands Front and Center on the Website and the Launcher]]).
- **Its foot links the Discord bot's panel** at `/panel/`, a page of its own ([[The Discord Bot]]).
- **Its Download part, in the nav, offers the desktop app** for each platform at `/download/` ([[The Desktop App]]).
- **Over HTTPS alone** (`server/site/https.ts`, `_headers`): an address asked for over HTTP is sent to the same one over
  HTTPS, and a browser told so asks over HTTPS for a year. A browser gives a page sent over HTTP no WebGPU, which the
  game draws with. Each page's request reaches the Worker before its assets, or the asset would answer first.
- **From No Shores**: `robots.txt`, the sitemap, and a policy that lets the page reach nothing but its own files
  ([[What No Shores Already Has Comes Over Whole, Without Asking]]) and Cloudflare's analytics
  ([[Stargrim Counts Its Visits With Cloudflare Web Analytics]]).
