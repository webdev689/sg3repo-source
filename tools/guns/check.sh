#!/bin/bash
# check.sh [gun ...] : builds the guns named, or all of them, then runs every check on all. It ends with what failed, if
# anything. The checks of the play area need page/range/, which holds the game's art and is not in git. The soldiers'
# needs the Armory R5 pack, whose path is ARMORY.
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
  run portraits node check/model-inventory.cjs
  run attachments node check/attachments.cjs
  run touch node check/touch.cjs
  for gun in guns/*/; do run "steady-$(basename "$gun")" node check/steady.cjs "$(basename "$gun")"; done
) &
run holes node check/holes.cjs &
run frozen node check/frozen.cjs &
wait
run shading node check/shading.cjs
run fire node check/fire.cjs
run projected node check/projected.cjs
run hydraulic node check/hydraulic.cjs
run jovian-glass node check/jovian-glass.cjs
run jovian-grip node check/jovian-grip.cjs
run horizon node check/horizon.cjs
run firmament node check/firmament.cjs
run warden node check/warden.cjs
run oracle node check/oracle.cjs
run undertow node check/undertow.cjs
run saturnian-fire node check/saturnian-fire.cjs
run laser node check/laser.cjs
# The page, and every slider of it on each gun, by the order of the page's own list.
run page node check/page.cjs &
run sliders node check/adjust.cjs
wait
run arm node check/arm.cjs
if [ -n "$ARMORY" ]; then
  run solids node field/build.cjs
  run soldiers python3 -B field/actors.py "$ARMORY" --check
else
  echo "soldiers: not run, as ARMORY does not name the Armory R5 pack"
fi
if [ -e page/range/range.js ]; then
  run saturnian node check/saturnian.cjs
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
