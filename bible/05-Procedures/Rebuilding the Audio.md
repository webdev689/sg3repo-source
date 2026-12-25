---
type: procedure
code:
  - tools/stargrim/studio/render.py
  - tools/stargrim/studio/approved.sha256
  - tools/stargrim/studio/mixes.tsv
---
# Rebuilding the Audio

ChatGPT's audio studio for [[The Original Audio v15 Mix]], kept as it came. The game plays its outdoor loop for the
flight over Raum ([[The Flight Over Raum and a Landing Take ChatGPT's Change, the Rest Stays]]) and fifteen of its
seventeen hull contacts. The owner's Freesound picks play for the other two
([[We Make Stargrim's Sound Ourselves, Back on the Original Theme]]).

The offline instruments generate 217 WAV masters from code. The six speech takes use
the game’s own `client/src/speech/blurbVoice.ts` and `client/src/platform/blurbPlan.ts`. The build reads
no recordings and needs no release download. It leaves the game and its asset stage
untouched. The approved kit still supplies the encoded runtime assets and audition edits.

## Rebuild

Run from the checkout root with a new output directory. The reference build uses
Linux x86-64, Python 3.12, NumPy 2.3.5, SciPy 1.17.0, Node 24 and g++ 14.2 with C++17.
Compiler, CPU and library differences can change floating point results.

```sh
python3 tools/stargrim/studio/render.py ../stargrim-studio-v15
python3 tools/stargrim/studio/render.py ../stargrim-studio-v15 --verify-only
```

The full render runs the instrument checks and compares every file in `masters/`
against `approved.sha256`. The second command repeats only the comparison.
Review measurements in `qa/` and score details in `compose/`.

## Edit and audition

```sh
python3 tools/stargrim/studio/render.py ../new-footsteps --only movement15
```

Use `--only` for experiments. This keeps the instrument checks and skips the
full-set comparison. The cinema pass includes its four input families.

| Family       | Where to edit in `source/`                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------------- |
| `movement15` | Footsteps, cloth, boost and get-up timing in `movement15.py`                                                  |
| `foley`      | Choreography in `foley.py` and impacts in `weapon_materials.py`                                               |
| `creatures`  | Lattice, Bulwark and damage events in `creatures.py`, resonators in `anatomy.py`, speech lines in `titles.py` |
| `hull`       | Room and city beds, flybys and convoy in `hull.py`                                                            |
| `wreck15`    | Pressure hull, vehicle and transit events in `wreck15.py`                                                     |
| `signals15`  | Wrist, radio, ship and court cues in `signals15.py`                                                           |
| `compose`    | Cue arrangements in `compose.py`, orchestration in `score_instruments.py`, oscillators in `score_voices.cpp`  |
| `cinema`     | Opening, transfer, arrival and court mixes in `cinema.py`                                                     |

## Approved print list

`mixes.tsv` ties each reviewed ID to its encoded asset and the Cinema and
Focus MP3 checksums. The eight scene edits are listening examples and have
a dash in the encoded column. The remaining 217 IDs have matching WAV files
in `approved.sha256`. The game uses the Cinema balance. Focus was reviewed
separately for phone listening.
