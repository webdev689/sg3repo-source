# Stargrim score R5

This is the runtime audio for The Long Watch, The Hollow Orbit finale, the Axis impact and seven planet environments.
The game retrieves all six parts from a pinned revision. Keep this branch separate from the game source.

For an offline build, join parts 01 through 06 in order, with no separators. The resulting Stargrim-Score-R5.zip
must be 45,783,401 bytes, with SHA-256
`169897da3a2bf23fc0eb0cf45c4daf1a99f0cdba197e19fa0f89ca620c25c0d7`.

Copy that ZIP into the build cache. Run the game checkout's intake script with `--only score-r5` to stage it.
The art table checks the length and SHA-256 of each WAV before deployment. All 17 files are 24 kHz stereo PCM.
