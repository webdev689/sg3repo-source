---
type: rule
status: in force
---
# Comments Say Why

A comment says why the code is the way it is, in eight lines or fewer. How a system works goes in its note. History
(dates, pull request numbers, ticket tags, who asked for what) goes in git and the pull request, never in a comment.
A comment does not point into the bible: the note links to the code, not the other way round.

## Why

DFO Online's comments filled with history, and sweeping it back out took a tool of its own. The owner brought the rule
over from No Shores ([[No Shores' Laws on Text Come Over to Stargrim]]).

## How it is checked

The comments check ([[Running the Checks]]), in the code and in the files beside it that take comments: the schemas,
the SQL, the shell's scripts, TOML, YAML and the JSON config that allows them.
