# Stargrim field films

Keep this branch separate from the game. The website and launcher share these four films, English caption tracks and thirteen stills. The main build uses the verified archive under the key `field-films-r1`.

To check the parts and restore the pack from this folder, run

```sh
sha256sum -c SHA256SUMS
cat Stargrim-Field-Films-R1.zip.?? > Stargrim-Field-Films-R1.zip
echo '2a89d73c1664ce35edde243d01c4c898dad96c219782b45c40e067fa894d4bf3  Stargrim-Field-Films-R1.zip' | sha256sum -c -
```
