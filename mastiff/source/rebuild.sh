set -eu
export OPENBLAS_NUM_THREADS=1
python3 sound.py
cmp cues.bin ../Stargrim-Mastiff-R4.bin
mkdir -p audio
for script in sequence score; do
  ../../node_modules/.bin/esbuild "$script.mjs" --bundle --platform=node --format=esm --outfile="local-$script.mjs"
  node "local-$script.mjs"
done
bash film.sh
