# Stargrim weapon audio R1

This asset branch holds all 363 approved takes for the 20 standard weapons and three ordnance weapons. Keep this branch separate from main. The source pull request registers the download with the SG3 intake tool.

Run these commands from the SG3 checkout with the source changes present. Use a new staging directory.

```sh
python3 -B tools/stargrim/intake.py ../sg3-packs --fetch --only weapon-audio-r1 --stage ../sg3-audio
python3 -B ../sg3-audio/weapon-audio-r1/verify.py
```

For offline assembly, concatenate parts 01 through 10 in numeric order, then verify the ZIP before extracting it outside the checkout.

| Archive | Bytes | SHA-256 |
| --- | ---: | --- |
| Stargrim-Weapon-Audio-R1.zip | 33252161 | `71e09471544c7cae4f9b233eeabdf74dcb31bf641240c9db5041764d24e79031` |

Read README.md and INTEGRATION.md in the extracted directory. They cover the approved firing and reload selections, the 60 standard fits, the 25 ordnance cues and the vehicle sounds to preserve. The archive includes the three approved ordnance mixes and the Barrage burst reload video.

| Part | Bytes | SHA-256 |
| --- | ---: | --- |
| Stargrim-Weapon-Audio-R1.zip.01 | 3325216 | `e83cd9603c418735155d7c802b5d80b76a6d48535eb06f91d8b3d90e822f38cd` |
| Stargrim-Weapon-Audio-R1.zip.02 | 3325216 | `c27886431b8f2024f3c2ed9818611e81ed5f10c4d3ba2cd9b2e0899a2c0e4c97` |
| Stargrim-Weapon-Audio-R1.zip.03 | 3325216 | `7506816c5e2db02bdd9fbeecc2696e8861b0a05779c6bb9eb83dd97b11d47441` |
| Stargrim-Weapon-Audio-R1.zip.04 | 3325216 | `bbe5ede155e434d12e0d8e24161db670f3f377db48cab7d826730a2cb491a19f` |
| Stargrim-Weapon-Audio-R1.zip.05 | 3325216 | `3de847597f3c7e6ca4e180c7600cbd21eec9e557cdab122443f7b3ea84527ed6` |
| Stargrim-Weapon-Audio-R1.zip.06 | 3325216 | `fa22df066bdc5e02cdb6994d82f44ba451a0f50dae9c7a3d813b3302ad480d1c` |
| Stargrim-Weapon-Audio-R1.zip.07 | 3325216 | `a380422fe5efff0936657d54a74b65e24441a5f2648828c9ef56a94d50377407` |
| Stargrim-Weapon-Audio-R1.zip.08 | 3325216 | `75b81600981e74c5b23a71ac977844411ede07588b2bd444355ccad4968ac2e2` |
| Stargrim-Weapon-Audio-R1.zip.09 | 3325216 | `7aec2cf4de91a265ed4ed45b330689c6ea1431ab6155083bfb0513f23ee4ca73` |
| Stargrim-Weapon-Audio-R1.zip.10 | 3325217 | `9b0004d80fc043f51a3358d1ac684676d0cd3b6b37be3a51c4c31d125e814155` |
