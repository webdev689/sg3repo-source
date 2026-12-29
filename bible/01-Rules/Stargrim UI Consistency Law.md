---
type: rule
status: in force
code:
  - client/src/page
  - client/src/platform/fonts.ts
  - client/src/platform/uiMotion.ts
  - client/src/page/pageMotion.ts
  - client/src/game/conquestMotion.ts
  - client/src/mission/hudMotion.ts
  - crates/xtask/src/checks/faces.rs
  - shared/crew/starfarer.ts
  - client/src/game/commanderPlates.ts
  - client/src/game/courtHud.ts
  - client/src/platform/missionAccess.ts
  - client/src/mission/arms/hud.ts
  - client/src/mission/arms/orbitalWrist.ts
  - client/src/mission/scene/hud.ts
  - client/src/mission/scene/draw.ts
  - client/src/mission/scene/compass.ts
  - client/src/mission/scene/compassPin.ts
  - client/src/mission/scene/prompt.ts
  - client/src/mission/scene/watchInk.ts
  - client/src/mission/scene/quickOrbitals.ts
  - client/src/mission/scene/pickups.ts
  - client/src/mission/scene/supportHud.ts
  - client/src/mission/scene/contactHud.ts
  - client/src/mission/scene/lockHud.ts
  - client/src/mission/scene/touch.ts
  - client/src/mission/scene/chart.ts
  - client/src/mission/scene/gear.ts
  - client/src/mission/scene/worldLoot.ts
  - client/src/mission/wrist.ts
---
# Stargrim UI Consistency Law

**The same information and action must look, read and behave consistently wherever they appear.**
This applies to every new or revised game screen, overlay, prompt, preview and port.
Starfarer UI 05 R5, its ID card and Weapon Details are the approved references for menus and inspection.

## Why

Players should recognise a control, a warning or an unlock without learning a new convention on each screen.
Follow [[Stargrim Keeps Its Interface Consistent]] and [[Stargrim Reuse Law]] together.

## What to reuse

| Element | Required treatment |
|---|---|
| Type and art | Use the existing faces from `platform/fonts.ts`. Barlow Condensed sets headings, Space Grotesk sets labels and descriptions, and DM Mono sets counters and numeric readings. Keep the authored wordmark, icons and pixel art. Keep live text sharp at display resolution. |
| Menus | Reuse `page/pauseStyle.ts`, `starfarerStyle.ts` and `starfarerSurface.ts` for panel depth, edges, spacing, icon sizing, focus and motion. Keep the graphite ground, ivory text, amber emphasis and teal actions. Preserve established rarity, faction and warning colours, and frame a gun of known rarity with `rarityFrame.ts`. Give each state a readable cue beyond colour. |
| Inspection | Use the shared action button and title bar in `starfarerCard.ts` and `menuForms.ts`, and the dismissal behaviour in `inspect.ts`. Keep Close reachable, contain input while open and return focus to the opener without losing selection. Honour reduced motion. |
| Stats and progress | Follow `weaponInspection.ts` and `starfarerService.ts`. Pair comparable bars with exact values and units. Show the current level, next threshold and active or locked state when applicable. Summary and detail use the same record, scale and rounding. Keep service progress and weapon XP separate. |
| Field HUD and watch | Keep their approved density, placement and timing. Reuse the field drawing helpers and `mission/scene/watchInk.ts` for their respective surfaces. Draw every field prompt with `mission/scene/prompt.ts`. Preserve the slim compass, uninterrupted pickups and the wrist projection. |

Paths start at `client/src/`. Unqualified menu files are in `page/`. Keep Starfarer mission-only.
Equipment shows Utility and Throw. Back and ordnance stay off that panel. Follow [[Terms]] for all labels and prompts.

## Primary fonts

Use the three existing files registered in `platform/fonts.ts`. The page gets the same families through
`page/panelInk.ts`. The `--small` name remains an alias for the numeric face on older screens.

| Role | Face | Page token | Canvas name |
| --- | --- | --- | --- |
| Screen titles, panel headings and item names | Barlow Condensed Bold Italic | `--title` | `Barlow` |
| Labels, buttons, prompts, descriptions and help | Space Grotesk Bold | `--label` | `Space` |
| Quantities, balances, ammunition, times and numeric readings | DM Mono Regular | `--reading` | `DM` |

Keep quantity badges compact. Use the same count for inspection and the accessible name, with all digits.
The Commander tab shows spendable balances. Field inventory shows what is carried and still at risk.

## Entering and leaving a screen

Use the shared 180 ms entrance and 120 ms exit in `platform/uiMotion.ts` for a group that appears or
leaves. Keep counters and live data updating in place. The page uses `pageMotion.ts` to release input
and focus immediately while the outgoing view finishes. Native controls close instantly on engines
without discrete transitions. The chart clips its existing WebGPU draw spans. The Court, deck and field
HUDs paint from their own clocks. Keep established wrist, film and map camera timing.

Respect reduced motion. Keep aim, hits and urgent warnings immediate. Drop a projected label the
instant its owner disappears or passes behind cover. Check a rapid reversal, a resize, and the first
press after closing a menu on touch, pad and keyboard.

## Pause by location

Use `platform/missionAccess.ts` for the pause snapshot, tab order, shortcuts and detail dialogs. Keep Pause
reachable during play. Opening it must never require a character panel. Resume returns to the same place.

| Location | Opens on | Other tabs |
|---|---|---|
| The Hollow Orbit, including its combat stages | Settings | None |
| Sol Court, including the first visit | Commander | Social, Settings |
| Vessel | Commander | Social, Settings |
| Starfarer deployment | Starfarer | Commander, Social, Settings |

A deployment must identify itself explicitly. Fighting in the intro, owning a recruit or carrying a weapon
does not qualify. Keep hidden tabs out of keyboard and controller navigation, touch targets and restored
dialogs. The Sol Court roster belongs to Social even when pause opens on Commander.

## How it is checked

1. Before editing, identify the closest approved screen, its shared components and the live record behind them.
   Extend the owning component when a new state is missing. A separate visual convention requires the owner's
   explicit approval. Record its scope and reason with the decision.
2. Run the relevant tests in [[Running the Checks]]. The faces check refuses any typeface but the three. The menu
   tests compare the shared panel styles, inspection controls and weapon readings. Test the production view through
   an actual state change. Confirm that summaries and details agree and missing records stay unavailable. Cover
   empty, locked, active and capped states where applicable.
3. Compare the result with the approved reference on phone, tablet, desktop and wide layouts. Verify safe areas,
   text fit, touch, keyboard and controller access, focus return and motion where supported.
   Follow [[Every Screen Size and Mobile From the Start]].
4. Include the reference, reused source, checks and any visible differences in review. Automated tests cover
   shared components and data. Visual comparison is required for layout and appearance. Resolve unexplained
   differences before sign-off.
