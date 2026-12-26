#!/bin/bash
# check.sh [gun ...] : builds the guns named, or all of them, then runs every check on all. It ends with what failed, if
# anything. The checks of the play area need page/range/, which holds the game's art and is not in git.
cd "$(dirname "$0")" && mkdir -p out && rm -f out/bad out/log-* && node kit/straight.test.cjs && node build.cjs "$@" || exit 1
run() {
  local name=$1
  shift
  "$@" >"out/log-$name" 2>&1 || echo "$name" >>out/bad
  tail -1 "out/log-$name" | cut -c1-140 | sed "s/^/$name: /"
}
# The hand's arithmetic and the pictures.
(
  run icons node check/icons.cjs
  run touch node check/touch.cjs
  for gun in guns/*/; do run "steady-$(basename "$gun")" node check/steady.cjs "$(basename "$gun")"; done
) &
run holes node check/holes.cjs &
run frozen node check/frozen.cjs &
wait
run fire node check/fire.cjs
run laser node check/laser.cjs
# The page, and every slider of it on each gun, by the order of the page's own list.
run page node check/page.cjs &
run sliders-m16 node check/adjust.cjs 0 &
wait
run sliders-test node check/adjust.cjs 1 &
run sliders-barrage node check/adjust.cjs 2 &
run sliders-longwatch node check/adjust.cjs 3 &
wait
run arm node check/arm.cjs
if [ -e page/range/range.js ]; then
  run play node check/play.cjs
  run recoil-play node check/rigid.cjs
  run recoil python3 check/rigid.py
else
  echo "play, recoil: not run, as page/range/ is not here"
fi
if [ -e out/bad ]; then
  echo "FAILED: $(tr '\n' ' ' <out/bad)"
  exit 1
fi
echo "every check passed"
