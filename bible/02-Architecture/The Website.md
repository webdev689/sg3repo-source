---
type: system
status: live
code:
  - site/index.html
  - site/page.js
  - site/gameplay.js
  - site/universe.js
  - site/media.js
  - site/style.css
  - site/files.json
  - site/robots.txt
  - site/sitemap.xml
  - server/site/_headers
  - tools/site/pictures.ts
  - eslint.config.js
---
# The Website

`stargrim.com` is ChatGPT's website ([[ChatGPT Designs Stargrim's Website]]): one page that shows the game, its
gameplay, its universe, its factions and its media, and says where its development stands, with the game itself at
`/play/` ([[Stargrim's Website Is at stargrim.com, and the Game Is Played There]]).

- **Its code is in `site/`**, plain HTML, CSS and scripts with no build step. Its four scripts load in order and share
  what each declares at its top, so the lint reads them without types, as ChatGPT wrote them.
- **Its media come from ChatGPT's pack** `website-v2` ([[Checking the Stargrim Builds]]): the art, the trailer and
  its captions, the gameplay clips, the soundtrack, the sprites and the press kit, about 68 MB kept out of git. The
  deploy stages the pack, puts its `site/` at the domain's root and `site/`'s code over the pack's own
  ([[Deploying]]).
- **The deploy makes its pictures lighter** (`tools/site/pictures.ts`): it sends the first one as a WebP of the same
  pixels, and a small thumbnail for each picture in the press kit. The staged page and list alone name them, so the
  page in `site/` works with the pack as it is, and what a visitor saves is the pack's own file.
- **A browser keeps its media, and the launcher's, for a day** (`_headers`), and asks for the pages, the scripts and the
  styles again on each visit. A new pack that must show at once brings new file names. The sprites are asked for again
  too, as the page cuts them by a table of their own that must match them.
- **Its words** say what the game is, its goal, how it is built and what plays now, from the owner's
  [[Game Design]] and the [[Hand-off]]; the design's author appendix stays off it.
- **Its foot links the Discord bot's panel** at `/panel/`, a page of its own ([[The Discord Bot]]).
- **Its Download part, in the nav, offers the desktop app** for each platform at `/download/` ([[The Desktop App]]).
- **Over HTTPS alone** (`server/site/https.ts`, `_headers`): an address asked for over HTTP is sent to the same one over
  HTTPS, and a browser told so asks over HTTPS for a year. A browser gives a page sent over HTTP no WebGPU, which the
  game draws with. Each page's request reaches the Worker before its assets, or the asset would answer first.
- **From No Shores**: `robots.txt`, the sitemap, and a policy that lets the page reach nothing but its own files
  ([[What No Shores Already Has Comes Over Whole, Without Asking]]) and Cloudflare's analytics
  ([[Stargrim Counts Its Visits With Cloudflare Web Analytics]]).
