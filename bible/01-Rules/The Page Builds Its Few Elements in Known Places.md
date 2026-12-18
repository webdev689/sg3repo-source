---
type: rule
status: in force
---
# The Page Builds Its Few Elements in Known Places

The game draws what it shows on its canvases. A page in `client/` is one canvas and one module script, with a style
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
line in its plainest spelling (`document['createElement']` is `document.createElement`). In a script it refuses the
plain spellings of a write into the page: the methods and properties that build, style or write into an element; an
element's `style`, `classList`, `dataset` or `attributes`, read or taken out of it by destructuring; a title or
`hidden` set; any `aria…` property; a prototype's method called on another object; and, on the page's thread,
`Object.assign` into anything but an object it makes there. It reads spellings, not types: a guard against drift, not
against disguise. Tests, and the aids only tests reach, may build what they need. A bridge file listed that is no
longer there is refused too.
