# Stargrim first-person weapon pack R8

Keep this asset branch separate from main. The SG3 intake tool downloads these 18 parts by commit, verifies the complete archive and stages the three gun files. The source branch contains the artist tools and client changes.

Run the following from the SG3 source checkout with the R8 pin.

    python3 -B tools/stargrim/intake.py ../sg3-packs --fetch --only coded-guns --stage ../sg3-reference

For offline assembly, concatenate parts 01 through 18 in order into `Stargrim-Coded-Guns-R8.zip` outside the source checkout. Verify the full archive before extraction.

| Bytes | SHA-256 |
| --- | --- |
| 56950176 | `6f4f48c0a2c18f0ca005da84a399700af3a3df6473f82c07640b07f2d38747d5` |

The pack contains only `firearms.json`, `fits.json` and `actors.bin`. The ready and firing tiles are in `firearms.json`. The inventory and soldier data retain their R7 bytes.
