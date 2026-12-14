"""Publishes the figure's renders to R2: packs them (pack.py), uploads the packs, their index and the figure's indexes,
each named by the SHA-256 of its bytes (r2.py), and writes the manifest that names them, which the site carries.

    python3 -I tools/forge/publish.py --forge forge-out

Writes <forge>/renders.json: {"base": <R2's public address>, "index": <the pack index's key>,
"tables": {"looks": <the figure's index's key>, "fp": <first person's>}}."""
import argparse
import json
import os
import sys

# Run with -I, the script's own folder is not on the path: the packer and R2's door sit beside it.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import FIRST_PERSON, pack  # noqa: E402
from r2 import PUBLIC, put, served  # noqa: E402

MANIFEST = 'renders.json'


def publish(forge):
    """The figure packed and uploaded, and its manifest written; gives the manifest."""
    index = pack(forge)
    keys = []
    for name in index['packs']:
        with open(os.path.join(forge, name), 'rb') as file:
            keys.append(put(file.read(), 'packs', 'webp', 'image/webp'))
    index['packs'] = keys
    listing = json.dumps(index, separators=(',', ':')).encode()
    manifest = {'base': PUBLIC, 'index': put(listing, 'index', 'json', 'application/json'), 'tables': {}}
    for name, path in (('looks', 'looks.json'), (FIRST_PERSON, os.path.join(FIRST_PERSON, 'looks.json'))):
        if os.path.exists(os.path.join(forge, path)):
            with open(os.path.join(forge, path), 'rb') as file:
                manifest['tables'][name] = put(file.read(), 'tables', 'json', 'application/json')
    for key in [manifest['index'], *manifest['tables'].values(), *keys]:
        status = served(key)
        if status != 200:
            sys.exit(f'{key} was uploaded but R2 does not serve it ({status})')
    with open(os.path.join(forge, MANIFEST), 'w') as file:
        json.dump(manifest, file, indent=2)
        file.write('\n')
    print(f'{len(index["pictures"])} pictures in {len(keys)} packs; manifest written to {forge}/{MANIFEST}')
    return manifest


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--forge', default='forge-out')
    publish(ap.parse_args().forge)


if __name__ == '__main__':
    main()
