---
type: question
status: open
---
# Where the Sprites Are Kept

**Where does the live game load its art, film and sound from?**

The originals are the five downloads of the GitHub release `sg3-handoff-1`, each pinned by size and SHA-256 in
`tools/stargrim/` ([[Checking the Stargrim Builds]]). What the game plays from them is about 1.3 GiB in some 10,000
files, and several are over 25 MiB, the opening's film among them: more than the page's own site on Cloudflare Pages
takes, which is 25 MiB a file and 20,000 files a deploy. Git keeps pictures only as the bible's own, each under 1 MB
([[Generated Files Stay Out of Git]]), and the commit guard refuses a PNG with a C2PA stamp, which 51 of them carry
([[Using the Toolkit]]).
