---
type: index
---
# Stargrim

This vault is the bible: what Stargrim is, the rules its code is held to, the owner's decisions, and how each system
works now. Open the `bible/` folder as a vault in Obsidian. History lives in git and the pull requests, never here.

## Start here

- [[Stargrim]]: what the game is, in the owner's words, and the owner's [[Game Design]]. Only the owner writes what
  the game is.
- [[Architecture]]: the core, which comes first before anything else.
- [[Hand-off]]: where the work stands now.

## Sections

| Folder | What it holds |
|---|---|
| `00-Game` | [[Stargrim]] and the [[Game Design]], the owner's words on what the game is |
| `01-Rules` | The rules every change follows, one note each, listed in [[Rules.base]] |
| `02-Architecture` | [[Architecture]]: the core the game is built on: [[The Game Thread]], [[GPU Drawing]], [[Performance]], [[The Rules]], [[Adaptive Navigation]], [[The Room]], [[Messages]], [[Accounts]], [[Friends and Companies]], [[The Server]], [[The Connection]], [[The Shared City]], [[The Shared Vessel]], [[The Shared Mission]], [[The Shared Orbit]], [[Prediction]], [[The Art]], [[The Website]], [[The Launcher]], [[The Discord Bot]], [[The Desktop App]] |
| `03-Systems` | One note per system, how it works now, listed in [[Systems.base]] |
| `04-Decisions` | The owner's decisions, one note each, in the owner's words, listed in [[Decisions.base]] |
| `05-Procedures` | [[Recording a Decision]], [[Writing Notes]], [[Porting from No Shores]], [[Running the Checks]], [[Building and Testing]], [[Using the Toolkit]], [[Deploying]], [[Integrating a ChatGPT Pull Request]], [[Stargrim Release Law]], [[Stargrim Reuse Law]], [[Checking the Stargrim Builds]], [[Changing a Sound]], [[Using the Sound Board]], [[Using the Text Board]], [[Rebuilding the Audio]], [[Picking Sounds on Freesound]] |
| `06-Port` | What comes over from No Shores, one Pick note each, listed in [[Picks.base]] |
| `07-Open` | [[Open Questions]]: what waits on the owner |
| `Templates` | Note templates: Decision, Rule, System, Pick |

## How the vault stays organised

- **Lists make themselves.** The rules, systems, decisions and picks are each listed by an Obsidian Base, drawn from
  the notes' own properties (`type`, `status`). A new core part or procedure is added to the table above, and a new
  question to [[Open Questions]], in the change that brings it.
- **One note, one thing.** A note that grows a second subject is split, and linked.
- **Now, not then.** Notes say how things are; what changed and why is in git and the pull requests.
