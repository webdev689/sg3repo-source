---
type: rule
status: in force
---
# Client Code Never Reaches Node

No script in `client/src/` imports one of Node's modules, by its name (`fs`) or with `node:`. Only tests may.

## Why

The client runs in a browser, where Node's modules do not exist: a build fills them with stand-ins, or the page
breaks where it runs. The client's TypeScript projects hold no Node types for the same reason
([[Building and Testing]]).

## How it is checked

The layers check ([[Running the Checks]]), against Node's whole list of its modules. ESLint refuses a
`/// <reference>`, by which a file could bring Node's types into a project that holds none.
