---
type: rule
status: in force
---
# The Page Builds Its Few Elements in Known Places

The game draws what it shows on its canvas. A page in `client/` is one canvas and one module script, with a style
for itself and its canvas alone; no stylesheet stands in the client; and no script builds, styles or writes into the
page's elements but the page's few bridge files, each listed in the html check with what it must do that the canvas
cannot.

## Why

The page itself only handles keys, mouse, sound and saving
([[Claude Builds the Core Architecture From No Shores, Better Than It Was]]). The game's thread has no page: what it
shows, it draws. Page code spread through the client would split the interface in two, and only half of it could run
on the game's thread. The bridge list keeps every element the page must make in a known place.

## How it is checked

The html check ([[Running the Checks]]) reads every page, every stylesheet's name and every script in `client/`, each
line in its plainest spelling (`document['createElement']` is `document.createElement`). Tests, and the aids only
tests reach, may build what they need. A bridge file listed that is no longer there is refused too.
