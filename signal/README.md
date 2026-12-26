# Stargrim · Hold the Signal

This branch supplies the media for the website and launcher. Keep it separate from the code branch. The game checkout downloads the four parts from this exact revision. It checks the SHA-256 digest and size of the reassembled ZIP before it stages any media.

The ZIP contains the full one-minute web trailer at 1280 × 720, English captions, the score, campaign artwork, seven stills and the updated press kit. The footage includes local game captures with directed cameras and two sequences rendered from game assets. The standalone video here is a smaller review copy.

To restore the original web files from this directory, run the following commands.

```sh
cat Stargrim-Signal-R2.zip.0[1-4] > Stargrim-Signal-R2.zip
sha256sum -c SHA256SUMS
unzip Stargrim-Signal-R2.zip -d site-media
```

The trailer is at `site-media/film/hold-the-signal.mp4`. Its English subtitles are alongside it. For a normal build use `python3 -B tools/stargrim/intake.py ../downloads --fetch --only signal-r2` on the matching code branch.
