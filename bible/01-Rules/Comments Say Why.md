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

The comments check ([[Running the Checks]]), in the code, its shaders and SQL among it, and in the files beside it
that take comments: the schemas, the shell's scripts, TOML, YAML and the JSON config that allows them. History is a
date (a month and year too), `previously`, a pull request's or an issue's number, or a ticket tag. A pointer into
the bible is a wiki link, a note's file, a note named as one (`the Sailing note`), or the vault's own names: a note's
title or a folder's name of several words or with a hyphen (`The Room`, `02-Architecture`), and any of them before a
`/`. Like the other checks, it reads spellings: a guard against drift, not against disguise.
