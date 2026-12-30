---
type: decision
date: 2026-12-17
status: in force
---
# ChatGPT Builds, and Claude Integrates Its Pull Requests

> "So. What in going to do is build within ChatGPT. And send their PRs over. You'll integrate, organize, settle the
> server infastructure, update documentation, rules and checks, look for any issues or bugs, etc
>
> This will be our workflow from now on"

As the first pull requests were readied:

> "So I want to make sure you keep all the work coming over intact. Dont make any design changes yourself as a lot is
> already established"

Told that the first handoff is about 30 to 40 pull requests of rebuilding, and offered ways to take it faster:

> "I trust however you want to take this as long as everything comes out the same as what is built"

Once the first stage was merged:

> "So I want you to do everything and come back when everything is finished 100%. No need to keep checking in with
> me"

## What it settles

- The owner builds in ChatGPT, and ChatGPT's pull requests come to this repository.
- Claude integrates each one: organises it, settles the server infrastructure it needs, updates the documentation,
  the rules and the checks, and looks for issues and bugs.
- This is the workflow from now on.
- All the work that comes over is kept intact, and Claude makes no design changes to it: much of it is already
  established.
- How the handoff comes in is Claude's to choose, so long as everything comes out the same as ChatGPT built it.
- Claude brings in the whole handoff without checking in, and comes back once all of it is finished.

## Claude's calls

| Call | Where |
|---|---|
| A ChatGPT pull request is merged into the session's own branch, and integrated there in one pull request of its own; ChatGPT's branch is never pushed to | [[Integrating a ChatGPT Pull Request]] |
| The handoff comes in in the handoff's order, the first stage merged on its own; the rest gathers in one pull request, merged on the owner's one yes once all of it is finished, as no merge goes without the owner's yes; the owner's architecture stays: WebGPU only, the room decides | [[Hand-off]] |
| The HUD and the pause menu come in with the mission, the second stage, not the first: the mission composes its own HUD from them, and both show the health, the enemies and the weapons that come with it | [[Hand-off]] |
| The opening plays on the page, as ChatGPT's player was built, and a browser that cannot play its film starts the game without it rather than stopping | [[The Opening]] |
| A stage is done when it comes out the same as ChatGPT's build: its tables' values and timings held by tests in Rust, and its screens checked side by side against the reference build on a desktop and a phone | [[Checking the Stargrim Builds]] |
| The art, film and sound the live game plays load from Stargrim's own Cloudflare R2 bucket, filled by the deploy from the pinned downloads, which stay in the GitHub release, outside git: the server's infrastructure, on Cloudflare as the owner asked of the forge's renders ([[The Forge's Renders Are Published and Fetched as No Shores Does]]), and Stargrim's own, as No Shores' bucket stays No Shores' | [[Checking the Stargrim Builds]] |
| Stages 3 and 4 come into the game where it already plays them, which The Hollow Orbit does: its crew, weapons, vessel, Keel Yard and creatures match the newest packages, and the Lattice Bulwark's brood comes into its boss fight, as the builds say; the packages' other kits (the Panther and its driving, Raum's Sol Court, Conquest, the vessel's stations, the civilians, soldiers seen walking and firing, the deaths) come in as ChatGPT builds each in Stargrim's client, since playable builds now start there | [[Playable ChatGPT Builds Target SG3 Directly]] |

Operations' world is Claude's to build ([[Larger Cities and a Detailed Pass Come Before Operations' Gameplay]]).

Links: [[Integrating a ChatGPT Pull Request]], [[The Current Rendering Pipeline Goes Away]], [[Recording a Decision]],
[[Sessions May Share ChatGPT's Work Once They Tell Each Other]]
