# Building Stargrim in ChatGPT

Start from the current SG3 main branch. Read `bible/Hand-off.md`, `bible/02-Architecture/Architecture.md` and the decisions for the files you touch. Check open work before choosing where a feature belongs.

## Playable work

- Build in SG3's TypeScript client. Use the existing game worker, WebGPU device and canvas. Put WGSL and drawing code in `src/gpu` and frame coordination in `src/game`. Follow the client layer checks.
- Keep input and sound on the page. Send messages through `src/platform`. Draw the game's UI on its canvas. Reuse the frame guard, performance budget and device loss handling. Follow `bible/02-Architecture/Performance.md`: copy nothing screen-sized in a frame, and mark a canvas read back with `getImageData` `willReadFrequently` unless it is drawn turned. Check a heavy scene with `?perf`.
- Use the same modules for review and integration. A preview may supply fixture data. Keep fixtures separate from the live path. Avoid a second renderer, game loop or authoritative gameplay implementation.
- Use the Rust rules through the existing WebAssembly interface. Describe any new data, commands and decisions the room needs. Claude handles integration, server authority, accounts, storage and networking.
- Preserve art, timings and design. The reference packages in `tools/stargrim/packs.tsv` remain available for comparison. Keep bakes, builds and media outside Git. An art export or visual study can stand on its own.

## Before handing off

Run the relevant tests and `cargo xtask repo` before pushing. Check shaders with `cargo xtask shaders`. Review phone landscape, tablet, desktop and wide screens; the game plays in landscape only. Distinguish offline, browser and connected results. Report unavailable checks.

Use a separate pull request for Claude. Name the client entry, asset inputs, tests, fixture boundaries and any missing room work. Record each confirmed branch update in the owner's external push log. Check `cargo xtask check` on the PR head. The owner approves merges separately.

See `bible/05-Procedures/Checking the Stargrim Builds.md` for the build and verification procedure.
