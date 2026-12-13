---
type: rule
status: in force
---
# Generated Files Stay Out of Git

Anything a tool makes (renders, bakes, builds) is made from sources in the repository and stored outside git. Git
holds the sources and the tools, never their output. No file in git is over 1 MB, and media sits only in
`bible/Attachments/`, as pictures for the bible's own pages.

## Why

DFO Online kept its renders in git, and its deploy needed size guards. The owner brought the rule over from No Shores
([[No Shores' Toolkit and Checks Come Over to Stargrim]]).

## How it is checked

The assets check, everywhere but the toolkit, which is kept as its author ships it ([[Running the Checks]]).
