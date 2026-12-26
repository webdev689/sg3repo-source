# Stargrim ordnance previews

[Download all 18 clips](./Stargrim-Ordnance-Films-R2.zip) · [SHA-256 checksums](./SHA256SUMS)

This folder holds the media for [PR #310](https://github.com/webdev689/sg3repo-source/pull/310). Keep the assets branch available. The game reads the verified ZIP at its pinned commit. Merge the source PR only.

Each preview runs for five seconds at 15 frames per second. The silent VP9 WebMs are 448 by 252 pixels. The files below match the ZIP members byte for byte.

## Stage the pack

Run this from the source checkout containing the delivery change. Use an empty stage directory.

```sh
python3 -B tools/stargrim/intake.py ../sg3-packs --fetch --only ordnance-film --stage ../sg3-ordnance
```

For an offline install, place the ZIP in the pack cache and omit `--fetch`. Intake checks the volume against the pack table. The stage contains `ordnance-film/<id>.webm`.

## Individual clips

| Ordnance | File |
| --- | --- |
| Gatling | [gatling.webm](./clips/gatling.webm) |
| Boost pack | [boost.webm](./clips/boost.webm) |
| Flamethrower | [flamethrower.webm](./clips/flamethrower.webm) |
| Lobber | [lobber.webm](./clips/lobber.webm) |
| Ordnance Pack | [pack.webm](./clips/pack.webm) |
| Panther | [panther.webm](./clips/panther.webm) |
| Panther Supply | [pantherSupply.webm](./clips/pantherSupply.webm) |
| Meerkat Autocannon | [meerkatAuto.webm](./clips/meerkatAuto.webm) |
| Meerkat Cannon | [meerkatCannon.webm](./clips/meerkatCannon.webm) |
| Meerkat Launcher | [meerkatLauncher.webm](./clips/meerkatLauncher.webm) |
| Mastiff | [mastiff.webm](./clips/mastiff.webm) |
| Field supplies | [supply.webm](./clips/supply.webm) |
| Artillery Strike | [artillery.webm](./clips/artillery.webm) |
| Strafing Run | [strafe.webm](./clips/strafe.webm) |
| Tactical Beam | [beam.webm](./clips/beam.webm) |
| Orbital Barrage | [barrage.webm](./clips/barrage.webm) |
| Walking Barrage | [walking.webm](./clips/walking.webm) |
| Railcannon | [railcannon.webm](./clips/railcannon.webm) |
