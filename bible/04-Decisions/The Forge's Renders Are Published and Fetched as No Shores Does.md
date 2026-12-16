---
type: decision
date: 2026-12-14
status: replaced
---
# The Forge's Renders Are Published and Fetched as No Shores Does

Replaced by [[The Current Rendering Pipeline Goes Away]].

Asked about the testground's moves not playing at once:

> "For the testground, one of the issues we are running into is that animations dont play instantly. There's a lot of
> attacking and not instantly playing, switching weapons, movement, etc
> No shores solved this for the most part"

> "Shouldnt the images be on cloudflare?"

> "Again, no shores workflow already had the entire pipeline solved"

> "Can we not just literally copy and paste all the archetecture from no shore"

## What it settles

- The forge's renders are published to Cloudflare's R2 and fetched by the page as No Shores publishes and fetches its
  own, copied from No Shores ([[Publishing and Fetching the Renders]]).

Links: [[Testground]], [[Rendering the Forge]], [[The Testground Goes Live Beside the Testspace]]

## Claude's calls

Each is the owner's to change.

| Call | Where |
|---|---|
| No Shores' loading chain comes over (packs, R2, the browser's store, fetching ahead); its composing of cards in a worker stays behind while the page stacks the strips on the GPU | [[Publishing and Fetching the Renders]] |
| The renders go to No Shores' bucket, `overlook-forge`, each named by the hash of its bytes | [[Rendering the Forge]] |
| Only a push to main publishes; a pull request's build carries its strips as files, as before | [[Testground]] |
