---
type: pick
status: ported
area: interface
from:
  - content/gear/triumphs.json
  - crates/gear/src/triumphs.rs
  - crates/gear/src/triumphs_tests.rs
  - client/src/plus/titles.ts
  - client/src/plus/sealShield.ts
  - client/src/plus/sealShield.test.ts
  - client/src/ui/titleBand.ts
  - client/src/ui/titleBand.test.ts
  - client/src/game/compendium/titlesTab.ts
  - client/src/game/gains.ts
commit: 2340a9c554595db03ebe50bafe4c38b51cdfcaba
---
# Titles and Their Seals

No Shores' titles, asked for by the owner ([[Titles Are Earned by Tasks, Not by Level]]). How it works here: [[Titles]].

## What comes over

- A title is a seal of tasks, earned for good as the last one is done, and one is worn at a time.
- One table holds every title and task. A task counts a named moment whose fields match, or each different one once,
  and never past its target.
- What a commander had already is kept as the record begins.
- The shield of each title, with a sign of its own, gold once earned and gray before, and the glint that crosses it.
  Here it is pixel art, in the gold and steel of the banners' glyphs.
- The seals listed beside the page of the one picked, with each task's bar, and the mark on what is new.
- A line as each task is done and each title is earned.
- The band in the title's own letter case, the same wherever a name shows.

## What is better

- **The room only reports.** It says what a commander did, and one place counts it, in the write that keeps the
  mission's pay. No count is carried between rooms or merged.
- **No wire of its own.** The titles go with the commander's file and the crew's answer, which the page reads already.
- **One card.** The pause menu and the Commander ID open the same one.

## What stays behind

- The rest of the Compendium, its emblems, its books and its record of finds.
- No Shores' own titles, triumphs and art, and its painted scene behind each title.
