"""Recreate the mission's moving hurt boxes from the approved Deaths v2 rig."""

import argparse
import csv
import hashlib
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

HERE = Path(__file__).parent
TABLE = HERE / "dorset-impact.tsv"

# The same clock as Source/expand.cjs. Frame one is the hit, with no locomotion tick yet.
SAMPLE = """
const {createRange} = require('./Source/combat.cjs');
const data = require('./Source/load.cjs').load();
const {appearance, clips} = require('./Expansion/Dorset/manifest.json');
const write = row => process.stdout.write(row.join('\\t') + '\\n');
write(['reaction','direction','frame','head','chest','gut','elbowL','palmL','elbowR','palmR','kneeL','footL','kneeR','footR']);
for (const reaction of ['reach','crawl','clutch','sky']) {
  const {side,seed,commands,states} = clips[reaction];
  for (let d = 0; d < 8; d++) {
    const actor = createRange(data,{...appearance,d,seed,side,gore:true});
    const end = states[d].find(s => s.state === 'dead').f;
    actor.hit(commands[0]);
    let targets;
    for (let frame = 1; frame <= 113; frame++) {
      if (frame > 1 && frame < end) actor.step();
      if (frame % 4 !== 1) continue;
      // Hold the final target centres for interpolation at the last moving cell.
      if (frame < end) targets = actor.draw(false).targets;
      const site = (a,b = a) => ['x','y'].map(k => Math.round((targets[a][k]+targets[b][k])/2)).join(',');
      write([reaction,d,frame,site(0),site(2,3),site(4,5),...[8,9,12,13,16,17,20,21].map(i => site(i))]);
    }
  }
}
"""


def sample(archive):
    with (HERE / 'packs.tsv').open() as source:
        manifest = csv.DictReader(source, delimiter='\t')
        expected = next(row['sha256'] for row in manifest if row['key'] == 'aftermath')
    with archive.open('rb') as source:
        if hashlib.file_digest(source, 'sha256').hexdigest() != expected:
            raise ValueError('Expected the approved Deaths v2 package')
    with TemporaryDirectory() as temp, ZipFile(archive) as kit:
        kit.extractall(temp)
        return subprocess.check_output(['node', '-e', SAMPLE], cwd=Path(temp) / 'Deaths')


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    result = sample(args.archive)
    if args.write:
        TABLE.write_bytes(result)
    elif TABLE.read_bytes() != result:
        raise SystemExit('Dorset hurt boxes differ from the supplied rig')
