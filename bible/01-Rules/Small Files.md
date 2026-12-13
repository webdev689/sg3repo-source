---
type: rule
status: in force
---
# Small Files

A source file holds at most 600 lines; a test file at most 800. A file that needs more is two modules. Code that
wires modules together wires; it does not implement.

## Why

DFO Online's files grew until they had to be split by force. The owner brought the rule over from No Shores
([[No Shores' Toolkit and Checks Come Over to Stargrim]]).

## How it is checked

The size check ([[Running the Checks]]), on the scripts, Rust, Python, the pages, the shaders (`.wgsl`) and the SQL. A
file is a test by its name, never by its folder's: a script's `.test.` or an aid's `ForTests`, Rust's `_tests.rs`, a
crate's `tests/`, and Python's `test_*.py` or `*_test.py`.
