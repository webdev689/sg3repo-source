---
type: procedure
---
# Integrating a ChatGPT Pull Request

The owner builds in ChatGPT, and Claude integrates what its pull requests bring
([[ChatGPT Builds, and Claude Integrates Its Pull Requests]]).

[[Playable ChatGPT Builds Target SG3 Directly]]. Follow [[Checking the Stargrim Builds]] to distinguish
the SG3 code to integrate, the fixtures to connect to the room and the reference art to compare against.

1. **Find it.** A session's start lists the open pull requests (`bash tools/claude-toolkit/pr-state.sh`); ChatGPT's
   are those on a branch not named `claude/`. The owner may also name one. Look at the running sessions too: where
   one is integrating ChatGPT's work, agree with it who takes which before you start, and leave it any that changes
   the same code as its own ([[Sessions May Share ChatGPT's Work Once They Tell Each Other]]).
2. **Read it whole** before changing anything: its diff, its CI on its head, and where it meets the
   [[Architecture]] and the rules (`01-Rules`).
3. **Bring it into the session's branch**: `git fetch origin pull/<number>/head`, then `git merge FETCH_HEAD`, so its
   commits stay ChatGPT's. Its own branch is never pushed to. Once the integration merges, GitHub marks it merged as
   its commits reach main, or else Claude closes it with a link to the integration. Where several are ready, all of
   them come into the one branch, each by a merge of its own; one that is not ready is left out
   ([[Pull Requests That Are Ready Go In Together]]).
4. **Integrate it**, all in the same branch, keeping everything it brings intact: nothing of it is dropped, and none of
   its design is changed, as much of it is already established
   ([[ChatGPT Builds, and Claude Integrates Its Pull Requests]]).
   - **Organise**: each file has one job, where the vault's layout and the code's layers put it; what it brings is
     moved and split, never cut.
   - **The server**: the messages, the room, the accounts and the deploy follow what it adds ([[Messages]],
     [[The Server]], [[Accounts]], [[Deploying]]).
   - **The bible**: each note says what the code does once it merges ([[Writing Notes]]), and the [[Hand-off]] says
     where the work then stands. The game design it carries stands as it came; where two parts of it disagree, Claude
     settles which holds and records the call ([[Claude Settles Where ChatGPT's Work Disagrees With Itself]]).
   - **The rules and checks**: the repo checks learn any new kind of file it brings ([[Running the Checks]]), and a
     picture loses the C2PA stamp the commit guard refuses.
   - **Every screen**: the game opened in a headless browser as a phone held sideways, a tablet, a desktop and a
     wide screen fills each without scrolling or errors ([[Every Screen Size and Mobile From the Start]]).
   - **Carry-over**: a system it adds or changes carries over to every mission; where it asks for the intro's steps,
     the intro's own case moves into the intro's script, and the system takes a setting
     ([[The Intro Stays Contained, and Its Systems Carry Over]]).
   - **Issues and bugs**: a review of the whole change, and tests of what it adds. A bug is fixed where the fix changes
     no design; where it would, Claude asks the owner.
5. **One pull request** from the session's branch, for all it brought in, done once `cargo xtask check` passes in CI
   on its head with the latest `main` in it, and merged then, without asking
   ([[Claude Merges and Deploys Without Asking]]). ChatGPT's head is fetched again just before, for a commit added
   since the first read. GitHub marks ChatGPT's as merged with it, and the launcher and Discord show that one's patch
   notes, so ours lists only what Claude added for players, never the same notes again ([[Patch Notes]]).
