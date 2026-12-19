---
type: decision
date: 2026-12-19
status: in force
---
# Claude Fills In the Update Notes From the Patch Notes, as No Shores Writes Them

Asked whether the launcher's update notes stay written by hand by ChatGPT or fill themselves from each update's patch
notes, with the Discord bot posting them too:

> "I want them filled in by you. We have estavlished guidelines for how theyre written in no shores"

## What it settles

- Claude writes each update's patch notes, in its pull request's "Patch notes" section, by No Shores' guidelines: the
  [[Patch Notes]] rule, and the pull request template's guidance on the section.
- The launcher's update notes fill themselves from them at each deploy ([[The Launcher]]), and the Discord bot posts
  them ([[The Discord Bot]]).
- No Shores' patch notes come over whole to do it ([[The Patch Notes]]).

## Claude's calls

Each is the owner's to change.

| Call | Why |
|---|---|
| A pull request's note shows in the category Release, with the picture `front.jpg`, dated the day it merged. | The launcher's notes need a category and a picture, and the patch notes give neither: both are ChatGPT's, from its note on the website. |
| A note's first line leads it, and its other lines are listed under the heading "Changes". | ChatGPT's notes have a lead and headed lists; the patch notes are a title and a list. |
| The newest 12 pull requests' notes come first, and ChatGPT's own notes stay after them. | No Shores' launcher shows 12; ChatGPT's notes tell of the updates before. |
| The bot posts each update's notes the minute after the deploy, in #patch-notes, one card each in the website's ice, the Patch notes role mentioned once. | As No Shores' bot does, with the channel, the role and the colour the layout gives patch notes. |

Links: [[Deploying]], [[What No Shores Already Has Comes Over Whole, Without Asking]],
[[No Shores' Laws on Text Come Over to Stargrim]]
