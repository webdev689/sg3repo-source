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
  - client/src/game/conquestActivity.ts
  - client/src/game/conquestFlight.ts
  - client/src/game/conquestSignal.ts
  - client/src/game/conquestSurvey.ts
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
  The lens looks across the real glass. The aperture in its middle projects the chart up over the table, and the
  chart settles inside a margin with the bridge in sight around it (`projectionLayout` in `galaxyTable.ts`). Presses,
  the pad and the shader share that one area. The chart keeps its native pixel coordinates over the bridge, which
  refreshes at 15 Hz while the lens is settled. Only the approach
  and return use an intermediate chart texture. Returning reverses from the current lens position over 0.70 seconds.
  Escape or B during approach reverses from the current position. Reduced motion switches directly.
  The ship and chart share the world atlas. The mission keeps the player's step, position, camera and orbit.
  The Bridge control or B on the keyboard returns to the deck. Escape or controller B backs out a level.
  The glass and chart use Starfarer's colours and typography through `platform/kitSurface.ts`.
  Over a world with landing sites, the projection opens on the local globe. At Raum it opens on Andromeda.
  Amber follows the inspected destination.
  A blue ship marks the vessel's actual position. The command at the lower edge is the only travel order.
  The campaign outlines supply the grid, highlights and selectable territories. Shared edges are drawn once.
  The compass stays outside the territories. In a narrow sector, the selection ring fits the nearest boundary.
  Sector travel turns and enlarges one set of boundaries around the tracked planet. The return starts from
  the frame on screen. Matching orbit arcs and dot counts identify each system and its planets.
  Hatching marks worlds under attack. A bright point on the line of attack shows its reported progress.
  Fleets travel the current jump on the campaign clock. The next jump waits for a report. Changing hands
  briefly lights the world in the new holder's colour. The first report after a gap shows no capture.
  The globe reveals terrain and weather on approach. A landing site's callout names the mission and local
  conditions. Lattice veins respond to occupation and the current fight. The site readout gives the reported
  percentage while the shader groups the pressure into eight levels per region.
  A sector name opens the sector. A world selects a destination, a second press opens its system.
  Drag to turn the chart or globe. Pinch, mouse wheel and zoom keys move toward the selection.
  Changes of scale follow the selected world along a continuous trajectory. A normal flight takes
  0.44 seconds between maps or 0.54 seconds into or out of a globe. Direct jumps add 0.038 seconds
  per skipped level. Turning back can shorten a flight and starts from the last position shown.
  Terrain, borders and landing sites rotate together. Reduced motion settles directly at the destination.
  Zooming out returns through the wider views. Back restores the last visited camera and selection.
  Neither operation changes the berth, orders or authority. Only the live map receives target selections.
  The compass or G returns to the galaxy in one action. The galaxy and sector headings switch between
  fronts, control and Lattice activity. Planet intel (I), Find (M), the map key (?)
  and war report (F) occupy space only when requested. Tools also gives access to the Fleet and Council views.
  Losing the war report dismisses any instrument that requires it. The chart draws no assumed front in its absence.
  H or Hide HUD under Tools clears the instruments. Drag and zoom still work. Tap or press H or Escape to
  restore the controls. The selected planet plays one quiet, panned menu.move cue on a change of focus.
  A commander in a Company can ping the current destination or site with P or Ping squad under Tools. The
  mission room validates the destination. A ping lasts twelve seconds. J or the incoming call inspects it.
  Pings never move the ship or commit a plan. Nearby ships follow the bridge's own orbit contacts.
  The primary action from the galaxy or a sector goes to the local globe or explicitly warps to the selected
  planet. System stays available for comparing nearby planets. Pressing the orbit marker or Space goes straight
  to the vessel's globe. Back from that shortcut restores the previous chart camera and selection.
  The globe shows each landing site in its region. The line above the mission action names the selected site
  ([[Landing Sites Are Picked on the Planet, Not From a List]]). Over a planet with ground the action opens
  the mission and squad plan for that site in the same viewport. The site reads Chosen, then Locked in once
  confirmed. The transmat pads go down to it ([[The Vessel's Stations]]). A planet's globe opens only
  where the vessel is. Over another, the action warps there
  ([[A Vessel Warps to a Planet Before It Can Be Used]]). Who holds what, the fronts and the Lattice come from the
  accounts ([[The War]]). The chart contains no local war simulation or fabricated results.
  On an explicit warp the chart folds into the emitter over 0.78 seconds. The request goes out once the
  bridge is visible and the commander still has control at the original berth. The room's orbit change
  starts the flight. Reduced motion skips the lens movement.
  The same table stands on a Union frigate's deck. Its warp moves the frigate, and a Union panel (U) sets the home port
  and calls a rally ([[Unions Use the Faction Counter and the Vessel's Map]]). Missions are planned on the vessel.
