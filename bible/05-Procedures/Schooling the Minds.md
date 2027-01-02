---
type: procedure
---
# Schooling the Minds

What every commander is born with is the instinct, `crates/mind/src/instinct.txt`: numbers that practice missions taught
([[The Minds]]). It is made offline, looked at in a pull request and never changed by the game itself. Make it again
when the rules of a fight change a lot, and keep the new one only if it passes the exam.

Everything here runs on one machine, touches nothing live and takes a few hours. Keep what it makes out of git, but for
the instinct.

## 1. Record the missions

`node tools/minds/grounds.ts <folder> <levels> <region…>` saves every kind of mission there as a room opens it, with one
player's seat and three of the game's own commanders out of two days of a war fought on this machine alone. Record one
folder to practice on and another, in other regions, for the exam. Never study the exam's missions.

## 2. Write down what everything would come to

`school_dreams` flies them in the real rules. At a share of everybody's moments it tries out everything they could do
from that same moment, and writes down what the next 16 seconds of each came to:

```bash
ACADEMY=<practice> TO=<dreams> DREAMS=0.07 ROUNDS=3 cargo test --release -p mission school_dreams -- --ignored --nocapture
```

Nothing is tried in earnest, so the flights go as they would have. `MIND=<file>` flies them with what a mind knows, to
go on from there.

## 3. Learn from it

`school_study` gives every moment to a mind, and says what its choices would have been worth on missions it did not
learn from:

```bash
DREAMS=<dreams> TO=<file> cargo test --release -p mission school_study -- --ignored --nocapture
```

## 4. Sit the exam

`academy_baseline` flies the exam's missions, each with four kinds of player beside the commanders: one who follows, one
who wanders, one who rushes and one who stands still. Fly them with no mind (`MIND` unset), with the instinct there is
and with the new one, and compare the scores:

```bash
ACADEMY=<exam> SEEDS=4 MIND=<file> cargo test --release -p mission academy_baseline -- --ignored --nocapture
```

`school_lives` flies the same squad over and over, with a night between missions: a mind that goes on learning must not
get worse at it.

## 5. Keep it or not

A new instinct is kept only if it beats both. Then put it in `crates/mind/src/instinct.txt`, bless the mind's agreement
test (`BLESS=1 cargo test -p mind-wasm`), and run `cargo xtask schema` and `cargo xtask wasm`: the rules have changed,
and with them the protocol's version ([[The Rules Agree to the Bit]]).
