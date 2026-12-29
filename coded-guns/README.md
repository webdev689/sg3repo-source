# Stargrim first-person weapon pack R9

This is the asset branch for the 20 primary weapons. Keep it separate from main. The source checkout pins the 18 parts by commit. The new reload lighting in `firearms.json` uses the R8 cameras and sprites. The two files `fits.json` and `actors.bin` are unchanged from R8. The ordnance renderer uses its own indexed sheet.

Run the following from the SG3 checkout containing the R9 pin.

    python3 -B tools/stargrim/intake.py ../sg3-packs --fetch --only coded-guns --stage ../sg3-reference

For offline use, concatenate parts 01 through 18 in order as `Stargrim-Coded-Guns-R9.zip`. Check the complete archive before extraction.

| Bytes | SHA-256 |
| --- | --- |
| 57781457 | `0f2e58cf430bf91403bbcb1e4354ab31e1cb8b52576c83bf2ee53994d193b28d` |
