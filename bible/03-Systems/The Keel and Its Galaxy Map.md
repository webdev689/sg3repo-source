---
type: system
status: live
code:
  - client/src/mission/keel/keel.ts
  - client/src/mission/keel/renderer.ts
  - crates/mission/src/deck.rs
  - client/src/game/galaxyRoute.ts
  - client/src/game/galaxyTable.ts
  - client/src/game/conquest.ts
  - client/src/gpu/conquestPass.ts
  - tools/stargrim/derive_keel.py
  - tools/stargrim/derive_bridge.py
  - tools/stargrim/derive_chart.py
  - tools/stargrim/mission_deck.py
  - tools/stargrim/bake_conquest_bridge.py
  - tools/stargrim/bake_conquest_worlds.py
---
# The Keel and Its Galaxy Map

The commander's vessel as the game draws it, its deck and its round bridge, and the galaxy map on the bridge's table.
What a commander can use aboard is in [[The Vessel's Stations]].

## How it works

- **The Keel** (`mission/keel/`), ChatGPT's Keel Yard whole over WebGPU: the account screen's ship, the crossing's
  close broadside, and the deck at the meeting and in orbit, drawn at the world's size under the 2D layer.
  The hull, passage, Operations and hangar use the original meshes from `tools/stargrim/derive_keel.py`.
  The command bay uses the round bridge from Conquest WebGPU 2.1. Its aft hatch opens into the existing
  passage. The four transmat pads, by which a squad goes down to its mission
  ([[Soldiers Go Down by the Vessel's Transmat Pads]]), sit 4.75 m from the table under the window rafters,
  numbered 01 to 04 from port to starboard at −72°, −36°, +36° and +72° from the bow. The matching emitters sit above
  the scanner clearance. The center window stays open. The table sits at vessel z = −11.8 m. Its glass
  shows the Conquest chart once loaded, with the Keel `screenMap` pane as a fallback.
  The windows follow [[Location Skies]].
  `tools/stargrim/derive_bridge.py` supplies the mesh, Keel Yard atlas and Conquest world atlas through
  [[The Art]]. The deck and bridge share the Keel's depth and lighting targets. The room's `deck.rs`
  and the camera clearance checks follow the circular rail, table and opening. They keep the passage
  and rear furniture from `tools/stargrim/mission_deck.py` and exclude the former command fixtures.
- **The galaxy map**, one of [[The Vessel's Stations]], opens the Conquest WebGPU 2.1 chart in the same worker. The
  mission sets vessel access. The meeting shows the glass, and free movement on the cleared deck
  enables the controls at the long edge facing the passage. Stand within the width of the glass,
  at most 2 m from that edge, facing within 45 degrees of its center. The prompt and all inputs
  use the commander's position and look. E, M, controller A, a tap on
  the glass or the Galaxy Map control moves the lens in over 0.82 seconds.
  The same chart draws onto the four projected glass corners, then expands to the viewport.
  Returning keeps the inspected view on the glass while the lens reverses over 0.70 seconds.
  Escape or B during approach reverses from the current position. Reduced motion switches directly.
  The ship and chart share the world atlas. The chart draws at native resolution, including its
  own touch and controller targets. The mission keeps the player’s step, position, camera and orbit.
  The Bridge control or B on the keyboard returns to the deck. Escape or controller B backs out a level.
  The glass, chart and list of planets share the Starfarer inventory’s colours and typography through
  `platform/kitSurface.ts`. The chart uses the same header art and inspection grid as the kit.
  Amber marks a selection. The control strip stays neutral without a report of [[The War]].
  Closing the list of planets or the map key restores the briefing at its previous scroll position.
  A planet's landing sites are on its globe, each in its own region, and the panel names the one picked
  ([[Landing Sites Are Picked on the Planet, Not From a List]]). Over a planet with ground the action opens
  the planning screen for that site, over the chart. The site then says Chosen, and Locked in once it is, and the
  transmat pads go down to it ([[The Vessel's Stations]]). A planet's globe opens only where the
  vessel is: over another, the action warps there
  ([[A Vessel Warps to a Planet Before It Can Be Used]]). Who holds what, the fronts and the Lattice come from the
  accounts ([[The War]]). The chart contains no local war simulation or fabricated results.

## Limits

- **Two known faults**: a gun's buff tiles show at the chart and in Sol Court but open nothing there, and a key held
  while the chart closes is heard only once it is pressed again.
