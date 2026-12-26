# Mastiff art and review files

This folder goes with the Mastiff and ordnance pull request. It is a reference and source deposit. Keep it separate from the game branch and retain this revision for the asset installer. The game code, original model, icon, procedural materials, rig, VFX and rules are in the pull request.

## Review

Download **Stargrim-Mastiff-R4.html** and open it in a WebGPU browser. It contains the reviewed range, the 17 sound cues and a recording. Open Balance for all 18 comparisons and select a rank to pilot the Mastiff. Sound starts after an input. The range uses a flat test site and breakable targets. Its recorded replay is R3. R1 and R2 are earlier movement studies. The HTML is self-contained.

## Audio

**Stargrim-Mastiff-R4.bin** is the game's exact 24 kHz bank. The five original 48 kHz recordings and the build recipe are under source. Run `python3 sound.py` in that directory with NumPy 2.3.5 and SciPy 1.17.0. Compare cues.bin with the supplied bank. The stereo film mix is separate from the in-game spatial mix.

## Rebuild in a local working copy

1. Use the PR checkout and copy this mastiff folder to its root for local work only. Run `npm ci`, `cargo xtask schema` and `cargo xtask wasm` at the game root before building the range. Keep the directory outside the checkout when running repository checks.
2. From mastiff/range run `bash make.sh`. The new page is mastiff/local-preview.html. It loads the current game modules and mission rules. The original reviewed file stays intact. Run `node projections.cjs` and `node buttons.cjs && node buttons.mjs` for balance and input checks. The optional browser scripts use Playwright with Chromium and the supplied R4 HTML.
3. From mastiff/source run `bash rebuild.sh` to rebuild the bank and replay mix with Python and FFmpeg. The original R2 video supplies the picture. New mission commits can change the replay timing.
4. To check the deposit from the mastiff directory, run `sha256sum -c SHA256SUMS`. The game installer verifies the bank separately against the runtime art table.
