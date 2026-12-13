---
type: index
---
# Hand-off

Where the work stands. One screen at most: each open pull request is one line, and its detail stays in the pull
request.

## Open pull requests

- #4 The core architecture: the game thread, GPU drawing, the server, prediction and accounts

## Next

- The core waits on the owner's answers in [[Open Questions]]: how the probe is moved, which rooms a player can join,
  how long a player can be away, players who share a connection, and the accounts' questions.
- Nothing is deployed. A deploy needs the owner's yes, the Cloudflare account's D1 database and the pages' origins
  set ([[The Server]], [[Accounts]]); before the rooms go live, a test deploy measures what one very large message
  costs a room ([[The Server]]).
- The plain text and dialogue checks come with the words editor, a pick of its own ([[The Repo Checks]]).
