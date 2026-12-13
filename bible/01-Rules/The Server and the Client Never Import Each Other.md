---
type: rule
status: in force
---
# The Server and the Client Never Import Each Other

No script in `server/` imports one in `client/`, and none in `client/` imports one in `server/`: not code, not a type,
and not from a test. Code both need goes in `shared/`, beside them ([[Shared Code Imports Neither Side]]).

## Why

Each side runs in its own place: the client in the browser, the server in Cloudflare's Workers. An import across would
bundle one side's code into the other, where its globals do not exist, and a change to one could break the other
unseen, as No Shores' accounts, which import the page's code, can be. The core's engineering calls are Claude's
([[Claude Builds the Core Architecture From No Shores, Better Than It Was]]).

## How it is checked

The layers check ([[Running the Checks]]), on every way a script names a module.
