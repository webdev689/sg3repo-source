"""The publisher, offline: R2 stood in for by a dictionary, as No Shores' publisher test does. Every strip the indexes
list comes back from its pack the same texels, beside its depth. Needs Pillow (the forge's Blender has it):
python3 -I -m unittest discover -s tools/forge -p test_publish.py"""
import hashlib
import io
import json
import os
import tempfile
import unittest
from unittest import mock

try:
    from PIL import Image
except ImportError:
    Image = None

import publish


class Stand:
    """R2 for the publisher: `put` keeps bytes under their hash, `served` says each is there."""

    def __init__(self):
        self.objects = {}

    def put(self, data, folder, extension, _kind):
        key = f'{folder}/{hashlib.sha256(data).hexdigest()}.{extension}'
        self.objects[key] = data
        return key

    def served(self, key):
        return 200 if key in self.objects else 404


@unittest.skipIf(Image is None, 'needs Pillow')
class Publish(unittest.TestCase):
    def test_every_strip_comes_back_from_its_pack_as_drawn_beside_its_depth(self):
        with tempfile.TemporaryDirectory() as forge:
            figure = {'moves': {'idle': {}}, 'layers': {'body': ['idle'], 'hair': ['idle']}}
            hands = {'moves': {'swing': {}}, 'layers': {'hand': ['swing']}}
            drawn = {}
            for body, index in (('unisex', figure), ('fp', hands)):
                os.makedirs(os.path.join(forge, body))
                for layer, moves in index['layers'].items():
                    for name in (f'{layer}_{moves[0]}.png', f'{layer}_{moves[0]}_z.png'):
                        texels = os.urandom(6 * 4 * 4)
                        Image.frombytes('RGBA', (6, 4), texels).save(os.path.join(forge, body, name))
                        drawn[f'{body}/{name}'] = texels
            with open(os.path.join(forge, 'looks.json'), 'w') as file:
                json.dump({'bodies': {'unisex': figure}}, file)
            with open(os.path.join(forge, 'fp', 'looks.json'), 'w') as file:
                json.dump(hands, file)
            stand = Stand()
            with mock.patch.object(publish, 'put', stand.put), mock.patch.object(publish, 'served', stand.served):
                manifest = publish.publish(forge)
            with open(os.path.join(forge, publish.MANIFEST)) as file:
                self.assertEqual(json.load(file), manifest)
            self.assertEqual(set(manifest['tables']), {'looks', 'fp'})
            index = json.loads(stand.objects[manifest['index']])
            self.assertEqual(set(index['pictures']), set(drawn))
            for path, (pack, offset, length, kind) in index['pictures'].items():
                self.assertEqual(kind, 'image/webp')
                data = stand.objects[index['packs'][pack]][offset:offset + length]
                self.assertEqual(Image.open(io.BytesIO(data)).convert('RGBA').tobytes(), drawn[path], path)
                if not path.endswith('_z.png'):
                    depth = index['pictures'][path.replace('.png', '_z.png')]
                    self.assertEqual(depth[:2], [pack, offset + length], f'{path} lies before its depth')


if __name__ == '__main__':
    unittest.main()
